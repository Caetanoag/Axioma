#!/usr/bin/env bash
set -euo pipefail

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
updater="$repo_dir/deploy/axioma-update.sh"
if [[ ! -f "$updater" ]]; then
    printf 'The updater is missing: %s\n' "$updater" >&2
    exit 1
fi
if (( $# > 2 )); then
    echo 'Usage: dev/smoke-update.sh [CANDIDATE_IMAGE] [PREVIOUS_IMAGE]' >&2
    exit 2
fi

candidate=${1:-${AXIOMA_IMAGE:-}}
if [[ -z $candidate ]]; then
    candidate=$(docker compose -f "$repo_dir/compose.yaml" config --format json |
        python3 -c 'import json, sys; print(json.load(sys.stdin)["services"]["app"]["image"])')
fi
previous=${2:-}

scratch=$(mktemp -d)
suffix=${scratch##*.}
registry="axioma-update-registry-${suffix,,}"
installation="$scratch/install"
export COMPOSE_PROJECT_NAME="axioma-update-smoke-${suffix,,}"
export AXIOMA_BIND_ADDR=127.0.0.1 AXIOMA_PORT=0
images=()

compose() {
    (cd -- "$installation" && docker compose -f compose.yaml "$@")
}

cleanup() {
    local result=$?
    trap - EXIT
    if (( result != 0 )); then
        [[ ! -f "$scratch/update.log" ]] || cat "$scratch/update.log" >&2
        compose logs --tail 45 >&2 || true
    fi
    compose down --volumes >/dev/null 2>&1 || true
    docker rm --force --volumes "$registry" >/dev/null 2>&1 || true
    if (( ${#images[@]} > 0 )); then
        docker image rm "${images[@]}" >/dev/null 2>&1 || true
    fi
    rm -rf -- "$scratch"
    exit "$result"
}
trap cleanup EXIT

mkdir -p "$installation" "$scratch/fixtures"
# Accelerate the app health check so an unhealthy candidate is rejected promptly.
sed -e 's/^      interval: 5s$/      interval: 1s/' -e 's/^      retries: 12$/      retries: 3/' \
    "$repo_dir/compose.yaml" > "$installation/compose.yaml"
if ! docker image inspect "$candidate" >/dev/null 2>&1; then
    docker pull "$candidate"
fi
if [[ -n $previous ]] && ! docker image inspect "$previous" >/dev/null 2>&1; then
    docker pull "$previous"
fi

# Allocate a loopback-only port, then keep it fixed across the registry restart.
docker pull registry:2
registry_port=$(python3 - <<'PY'
import socket

with socket.socket() as listener:
    listener.bind(("127.0.0.1", 0))
    print(listener.getsockname()[1])
PY
)
docker run --detach --name "$registry" --publish "127.0.0.1:$registry_port:5000" registry:2 >/dev/null
repository="127.0.0.1:$registry_port/axioma"
channel="$repository:1.0"
initial="$repository:1.0.0"
updated="$repository:1.0.1"
broken="$repository:1.0.2"
images+=("$initial" "$updated" "$broken" "$channel")

wait_for_registry() {
    python3 - "$registry_port" <<'PY'
import sys
import time
from urllib.error import URLError
from urllib.request import urlopen

url = f"http://127.0.0.1:{sys.argv[1]}/v2/"
for _ in range(40):
    try:
        with urlopen(url, timeout=2) as response:
            assert response.status == 200
        break
    except (URLError, TimeoutError):
        time.sleep(0.5)
else:
    raise RuntimeError("Local registry did not become ready")
PY
}
wait_for_registry

if [[ -n $previous ]]; then
    docker tag "$previous" "$initial"
else
    docker build --build-arg "BASE_IMAGE=$candidate" -t "$initial" -f - "$scratch/fixtures" <<'DOCKERFILE'
ARG BASE_IMAGE
FROM ${BASE_IMAGE}
LABEL axioma.test.update="initial"
DOCKERFILE
fi
docker tag "$candidate" "$updated"
cat > "$scratch/fixtures/start.sh" <<'BROKEN'
#!/bin/sh
exec sleep 120
BROKEN
docker build --build-arg "BASE_IMAGE=$candidate" -t "$broken" -f - "$scratch/fixtures" <<'DOCKERFILE'
ARG BASE_IMAGE
FROM ${BASE_IMAGE}
COPY start.sh /app/docker/start.sh
DOCKERFILE

publish() {
    docker push "$1" >&2
    docker pull "$1" >&2
    local digest
    while IFS= read -r digest; do
        if [[ ${digest%@*} == "$repository" && ${digest##*@} =~ ^sha256:[a-f0-9]{64}$ ]]; then
            printf '%s\n' "$digest"
            return
        fi
    done < <(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$1")
    echo "Could not resolve the registry digest of $1." >&2
    return 1
}

advance_channel() {
    docker tag "$1" "$channel"
    docker push "$channel" >/dev/null
}

export AXIOMA_IMAGE
AXIOMA_IMAGE=$(publish "$initial")
expected_image=$(publish "$updated")
broken_image=$(publish "$broken")
[[ $AXIOMA_IMAGE != "$expected_image" && $expected_image != "$broken_image" ]]
advance_channel "$initial"
compose up -d --no-build --wait --wait-timeout 90
original_app=$(compose ps -q app)

database_state() {
    local service container
    for service in credentials postgres provision; do
        container=$(compose ps --all -q "$service")
        [[ -n $container ]] || return 1
        docker inspect "$container" | python3 -c '
import json
import sys

item = json.load(sys.stdin)[0]
mounts = sorted(item["Mounts"], key=lambda mount: mount["Destination"])
print(item["Id"], item["Image"], item["State"]["StartedAt"], json.dumps(mounts, sort_keys=True))
'
    done
}
original_database=$(database_state)
assert_database_unchanged() {
    local current
    current=$(database_state)
    if [[ $current != "$original_database" ]]; then
        printf 'Expected unchanged database containers and mounts.\nBefore:\n%s\nAfter:\n%s\n'             "$original_database" "$current" >&2
        return 1
    fi
}

app_state() {
    local container
    container=$(compose ps -q app)
    docker inspect --format '{{.Id}} {{.Image}} {{.State.StartedAt}}' "$container"
}
original_app_state=$(app_state)

app_is_healthy_on() {
    local container expected_id actual
    container=$(compose ps -q app)
    expected_id=$(docker image inspect --format '{{.Id}}' "$1")
    actual=$(docker inspect --format '{{.Image}} {{.State.Health.Status}}' "$container")
    if [[ $actual != "$expected_id healthy" ]]; then
        printf 'Expected a healthy app on %s (%s), got %s.\n' "$1" "$expected_id" "$actual" >&2
        return 1
    fi
}

http_check() {
    local mode=$1 endpoint
    endpoint=$(compose port app 3000)
    python3 - "http://$endpoint" "$mode" "$scratch/account.json" <<'PY'
import json
import secrets
import sys
from pathlib import Path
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
    with urlopen(Request(base + path, data, headers, method=method), timeout=40) as response:
        body = response.read()
        if pdf:
            assert response.headers.get_content_type() == "application/pdf", path
            assert body.startswith(b"%PDF-"), "Compilation did not return a PDF"
            return body
        return json.loads(body)


if mode == "create":
    credentials = {"email": "update-smoke@example.test", "password": secrets.token_hex(24)}
    account = request("/auth/register", "POST", {**credentials, "username": "updatesmoke"})
    token = account["session"]["token"]
    workspace = request("/workspaces", "POST", {"name": "Update smoke"}, token)["workspace"]
    project = request(
        "/projects", "POST", {"workspaceId": workspace["id"], "title": "Update smoke"}, token
    )["project"]
    fixture.write_text(json.dumps({"credentials": credentials, "project_id": project["id"]}))
else:
    record = json.loads(fixture.read_text())
    account = request("/auth/login", "POST", record["credentials"])
    token = account["session"]["token"]
    project = request(f"/projects/{record['project_id']}", token=token)["project"]

assert project["title"] == "Update smoke", "The seeded project was not preserved"
files = request(f"/projects/{project['id']}/files", token=token)["files"]
main_file = next(item for item in files if item["is_main"])
request(f"/files/{main_file['id']}/compile", "POST", token=token, pdf=True)
PY
}

run_updater() {
    (cd -- "$installation" && AXIOMA_UPDATE_IMAGE="$channel" bash "$updater") > "$scratch/update.log" 2>&1
}

http_check create
(
    cd -- "$installation"
    flock -n .axioma-update.lock env AXIOMA_UPDATE_IMAGE="$channel" bash "$updater"
) > "$scratch/update.log" 2>&1
grep -F 'Another Axioma update is running. Skipping.' "$scratch/update.log"
[[ $(app_state) == "$original_app_state" ]]

run_updater
grep -F 'Axioma is already current' "$scratch/update.log"
[[ $(app_state) == "$original_app_state" ]]
assert_database_unchanged
echo 'Unchanged channel did not restart the app.'

docker stop "$registry" >/dev/null
if run_updater; then
    echo 'Expected the stopped registry to fail the update.' >&2
    exit 1
fi
grep -F 'Pull failed' "$scratch/update.log"
[[ $(app_state) == "$original_app_state" ]]
assert_database_unchanged
app_is_healthy_on "$AXIOMA_IMAGE"
docker start "$registry" >/dev/null
wait_for_registry
echo 'Registry outage left the original app and database running.'

advance_channel "$updated"
run_updater
upgraded_app=$(compose ps -q app)
[[ $upgraded_app != "$original_app" ]]
app_is_healthy_on "$expected_image"
assert_database_unchanged
http_check verify
echo 'Healthy update changed only the app. Login, project and PDF were verified.'

advance_channel "$broken"
if run_updater; then
    echo 'Expected the unhealthy update to fail after rollback.' >&2
    exit 1
fi
grep -F "Rollback succeeded. Axioma is healthy on $expected_image." "$scratch/update.log"
[[ $(compose ps -q app) != "$upgraded_app" ]]
app_is_healthy_on "$expected_image"
assert_database_unchanged
http_check verify
echo 'Unhealthy update restored the prior registry digest. Login, project and PDF still work.'
