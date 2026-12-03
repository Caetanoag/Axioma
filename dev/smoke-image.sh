#!/usr/bin/env bash
set -euo pipefail

image=${1:?Usage: dev/smoke-image.sh IMAGE}
test_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../src/server/test" && pwd)
scratch=$(mktemp -d)
prefix="latex-smoke-${scratch##*.}"
network="$prefix-net"
postgres="$prefix-db"
app="$prefix-app"

cleanup() {
    local status=$?
    trap - EXIT
    if (( status != 0 )); then
        docker logs "$app" >&2 2>/dev/null || true
        docker logs "$postgres" >&2 2>/dev/null || true
    fi
    docker rm --force --volumes "$app" "$postgres" >/dev/null 2>&1 || true
    docker network rm "$network" >/dev/null 2>&1 || true
    rmdir -- "$scratch"
    exit "$status"
}
trap cleanup EXIT

image_uid=$(docker run --rm --entrypoint id "$image" -u)
if [[ $image_uid = 0 ]]; then
    echo "The application image runs as root." >&2
    exit 1
fi

password=$(openssl rand -hex 24)
docker network create "$network" >/dev/null
docker run --detach --name "$postgres" --network "$network" --network-alias postgres \
    --env POSTGRES_PASSWORD="$password" --env POSTGRES_DB=latex \
    --health-cmd='pg_isready -h 127.0.0.1 -U postgres -d latex' \
    --health-interval=1s --health-timeout=3s --health-retries=30 \
    postgres:16-alpine >/dev/null

for (( attempt=0; attempt<60; attempt++ )); do
    [[ $(docker inspect --format '{{.State.Health.Status}}' "$postgres") = healthy ]] && break
    sleep 1
done
[[ $(docker inspect --format '{{.State.Health.Status}}' "$postgres") = healthy ]]
docker run --rm --entrypoint cat "$image" /app/db/schema.sql |
    docker exec -i "$postgres" psql -v ON_ERROR_STOP=1 -U postgres -d latex >/dev/null

docker run --detach --name "$app" --network "$network" \
    --env POSTGRES_HOST=postgres --env POSTGRES_PORT=5432 \
    --env POSTGRES_USER=postgres --env POSTGRES_PASSWORD="$password" --env POSTGRES_DB=latex \
    --mount "type=bind,source=$test_dir,target=/checks,readonly" "$image" >/dev/null

docker exec "$app" bun -e '
    const root = "http://127.0.0.1:3000";
    let page;
    for (let attempts = 0; attempts < 40; attempts++) {
        page = await fetch(root + "/").catch(() => null);
        if (page?.ok) break;
        await Bun.sleep(500);
    }
    if (!page?.ok || !(await page.text()).includes("js/main.js"))
        throw new Error("Application page does not load the browser bundle.");
    for (const path of [
        "/", "/html/register.html", "/html/dashboard.html",
        "/html/account.html", "/html/editor.html", "/html/invite.html",
    ]) {
        const response = await fetch(root + path);
        if (!response.ok || !(await response.text()).includes("<title>Axioma |"))
            throw new Error(`Axioma page title missing at ${path}.`);
    }
    const script = await fetch(root + "/js/main.js");
    if (!script.ok || !(await script.text()).trim())
        throw new Error("Browser bundle is missing or empty.");
'
docker exec --env BASE_URL=http://127.0.0.1:3000 "$app" bun test /checks/compile.test.ts
