#!/usr/bin/env bash
set -euo pipefail

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
compose_file="$repo_dir/compose.yaml"
if [[ ! -f "$compose_file" ]]; then
    printf 'The standalone Compose file is missing: %s\n' "$compose_file" >&2
    exit 1
fi
if (( $# > 1 )); then
    echo 'Usage: dev/smoke-compose.sh [IMAGE]' >&2
    exit 2
fi

if (( $# == 1 )); then
    export AXIOMA_IMAGE=$1
fi
export AXIOMA_BIND_ADDR=127.0.0.1 AXIOMA_PORT=0

scratch=$(mktemp -d)
suffix=${scratch##*.}
prefix="axioma-smoke-${suffix,,}"
projects=()

standalone() {
    docker compose --env-file /dev/null --project-name "$prefix-clean" \
        --project-directory "$scratch/clean" -f "$scratch/clean/compose.yaml" "$@"
}

migrated() {
    docker compose --env-file /dev/null --project-name "$prefix-migrated" \
        --project-directory "$scratch/migrated" -f "$scratch/migrated/compose.yaml" "$@"
}

source_stack() {
    POSTGRES_USER=postgres POSTGRES_DB=app_db POSTGRES_PASSWORD="$source_password" \
        docker compose --env-file /dev/null --project-name "$prefix-source" \
        --project-directory "$repo_dir" -f "$repo_dir/docker-compose.yaml" \
        -f "$scratch/source.override.yaml" "$@"
}

cleanup() {
    local status=$? stack
    trap - EXIT
    for stack in "${projects[@]}"; do
        if (( status != 0 )); then
            "$stack" logs --tail 45 >&2 || true
        fi
        "$stack" down --volumes >/dev/null || true
    done
    rm -rf -- "$scratch"
    exit "$status"
}
trap cleanup EXIT

mkdir -p "$scratch/clean" "$scratch/migrated"
cp -- "$compose_file" "$scratch/clean/compose.yaml"
cp -- "$compose_file" "$scratch/migrated/compose.yaml"

if [[ -z ${AXIOMA_IMAGE:-} ]]; then
    # Suppress native credential-helper discovery as well as existing config files.
    export DOCKER_CONFIG="$scratch/docker-config"
    mkdir -m 700 "$DOCKER_CONFIG"
    printf '%s\n' '{"auths":{"ghcr.io":{}}}' > "$DOCKER_CONFIG/config.json"
    unset DOCKER_AUTH_CONFIG
    standalone pull
fi

standalone config --format json > "$scratch/standalone.json"
AXIOMA_SMOKE_SOURCE_IMAGE=$(python3 - "$scratch/standalone.json" <<'PY'
import json
import sys

with open(sys.argv[1]) as config:
    services = json.load(config)["services"]
assert all("build" not in service for service in services.values()), "Compose must use prebuilt images"
assert not services["postgres"].get("ports"), "PostgreSQL must not publish host ports"
print(services["app"]["image"])
PY
)
export AXIOMA_SMOKE_SOURCE_IMAGE

cat > "$scratch/source.override.yaml" <<'YAML'
services:
  app:
    image: ${AXIOMA_SMOKE_SOURCE_IMAGE:?}
    ports: !override
      - "127.0.0.1:0:3000"
  postgres:
    ports: !reset []
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres", "-d", "app_db"]
      interval: 1s
      timeout: 3s
      retries: 30
YAML

http_check() {
    local stack=$1 mode=$2 fixture=$3 endpoint
    endpoint=$("$stack" port app 3000)
    python3 - "http://$endpoint" "$mode" "$fixture" <<'PY'
import json
import secrets
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

base, mode, fixture_path = sys.argv[1:]
fixture = Path(fixture_path)


def request(path, method="GET", payload=None, token=None, pdf=False):
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if payload is not None:
        headers["Content-Type"] = "application/json"
    data = json.dumps(payload).encode() if payload is not None else None
    try:
        with urlopen(Request(base + path, data, headers, method=method), timeout=40) as response:
            body = response.read()
            if pdf:
                assert response.headers.get_content_type() == "application/pdf", path
                assert body.startswith(b"%PDF-"), "Compilation did not return a PDF"
            return body, response.status
    except HTTPError as error:
        raise RuntimeError(f"{method} {path}: HTTP {error.code}: {error.read().decode(errors='replace')}") from error


assert b"js/main.js" in request("/")[0], "Application page does not load its browser bundle"
assert request("/js/main.js")[0].strip(), "Browser bundle is missing or empty"

if mode == "create":
    email = "compose-smoke@example.test"
    password = secrets.token_hex(24)
    account, status = request(
        "/auth/register", "POST", {"email": email, "username": "composesmoke", "password": password}
    )
    assert status == 201, status
    token = json.loads(account)["session"]["token"]
    workspace = json.loads(request("/workspaces", "POST", {"name": "Compose smoke"}, token)[0])["workspace"]
    project = json.loads(
        request("/projects", "POST", {"workspaceId": workspace["id"], "title": "Compose smoke"}, token)[0]
    )["project"]
    content = "Persisted through Docker Compose.\n"
    file = json.loads(
        request(
            f"/projects/{project['id']}/files", "POST",
            {"filePath": "/smoke.tex", "fileContent": content}, token,
        )[0]
    )["file"]
    record = {
        "email": email,
        "password": password,
        "project_id": project["id"],
        "file_id": file["id"],
        "content": content,
    }
    fixture.write_text(json.dumps(record))
else:
    record = json.loads(fixture.read_text())
    account, _ = request("/auth/login", "POST", {"email": record["email"], "password": record["password"]})
    token = json.loads(account)["session"]["token"]

project = json.loads(request(f"/projects/{record['project_id']}", token=token)[0])["project"]
assert project["title"] == "Compose smoke", "The project was not preserved"
files = json.loads(request(f"/projects/{project['id']}/files", token=token)[0])["files"]
file = json.loads(request(f"/files/{record['file_id']}", token=token)[0])["file"]
assert file["file_path"] == "/smoke.tex" and file["file_content"] == record["content"], "The file was not preserved"
main_file = next(item for item in files if item["is_main"])
request(f"/files/{main_file['id']}/compile", "POST", token=token, pdf=True)
PY
}

credential_fingerprint() {
    "$1" exec -T postgres sha256sum /run/axioma/postgres-password
}

projects+=(standalone)
standalone up -d --wait --wait-timeout 90 --no-build
credential=$(credential_fingerprint standalone)
http_check standalone create "$scratch/clean.json"
standalone up -d --wait --wait-timeout 90 --no-build --force-recreate
[[ $(credential_fingerprint standalone) == "$credential" ]]
http_check standalone verify "$scratch/clean.json"
echo "Standalone installation and persistence passed."

source_password=$(python3 -c 'import secrets; print(secrets.token_hex(24))')
projects+=(source_stack)
source_stack up -d --wait --wait-timeout 90 --no-build
http_check source_stack create "$scratch/source.json"
source_stack stop app
source_stack exec -T postgres pg_dump -Fc -U postgres -d app_db > "$scratch/source.dump"

projects+=(migrated)
migrated up -d --wait --wait-timeout 90 --no-build postgres
[[ $(migrated exec -T postgres psql -At -U postgres -d axioma \
    -c "SELECT to_regclass('public.users') IS NULL") == t ]]
[[ $(credential_fingerprint migrated) != "$credential" ]]
migrated exec -T postgres pg_restore --no-owner --no-privileges --exit-on-error --single-transaction \
    -U postgres -d axioma < "$scratch/source.dump"
migrated up -d --wait --wait-timeout 90 --no-build
http_check migrated verify "$scratch/source.json"
echo "Source Compose backup and standalone restore passed."
