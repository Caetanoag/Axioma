#!/usr/bin/env bash
set -euo pipefail

channel=${AXIOMA_UPDATE_IMAGE:-ghcr.io/caetanoag/axioma:1.0}
repository=${channel%:*}
compose=(docker compose -f compose.yaml)

if [[ ! -f compose.yaml || ! $channel =~ ^[a-zA-Z0-9][a-zA-Z0-9./:_-]+:1\.0$ ]]; then
    echo "Run from an Axioma installation directory with a valid 1.0 image channel." >&2
    exit 1
fi

exec 9>>.axioma-update.lock
flock -n -E 75 9 || {
    result=$?
    if (( result == 75 )); then
        echo "Another Axioma update is running. Skipping."
        exit 0
    fi
    exit "$result"
}

app=$("${compose[@]}" ps --status running -q app)
if [[ -z $app ]]; then
    echo "Axioma is stopped. Skipping."
    exit 0
fi
if [[ $(docker inspect --format '{{.State.Health.Status}}' "$app") != healthy ]]; then
    echo "Axioma must be healthy before applying an update." >&2
    exit 1
fi

digest_for() {
    local image=$1 digest
    while IFS= read -r digest; do
        if [[ $digest == "$repository"@sha256:* && ${digest##*@} =~ ^sha256:[a-f0-9]{64}$ ]]; then
            printf '%s\n' "$digest"
            return 0
        fi
    done < <(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$image")
    return 1
}

running_image=$(docker inspect --format '{{.Image}}' "$app")
if ! previous=$(digest_for "$running_image"); then
    echo "Axioma's running image has no local digest for $repository. Install from a published image before enabling updates." >&2
    exit 1
fi
if ! docker pull "$channel"; then
    echo "Pull failed for $channel. The running app is still on $previous." >&2
    exit 1
fi
candidate_image=$(docker image inspect --format '{{.Id}}' "$channel")
if [[ $candidate_image == "$running_image" ]]; then
    echo "Axioma is already current at $previous."
    exit 0
fi
if ! candidate=$(digest_for "$candidate_image"); then
    echo "Could not resolve the downloaded candidate digest. The app is still on $previous." >&2
    exit 1
fi

apply_image() {
    AXIOMA_IMAGE=$1 "${compose[@]}" up -d --no-deps --no-build --pull never \
        --wait --wait-timeout 60 app
}

rollback() {
    echo "Update failed. Restoring $previous." >&2
    if apply_image "$previous"; then
        echo "Rollback succeeded. Axioma is healthy on $previous." >&2
    else
        echo "Rollback failed. Restore $previous using the manual recovery procedure." >&2
    fi
    exit 1
}

echo "Updating Axioma from $previous to $candidate."
trap rollback INT TERM
apply_image "$candidate" || rollback
trap - INT TERM
echo "Axioma is healthy on $candidate."
