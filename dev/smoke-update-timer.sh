#!/usr/bin/env bash
set -euo pipefail

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
if [[ $(ps -p 1 -o comm=) != systemd ]]; then
    echo "The timer smoke test needs a systemd host." >&2
    exit 1
fi

scratch=$(mktemp -d /tmp/axioma-update-timer.XXXXXX)
unit="axioma-update-smoke-${scratch##*.}"
service=$unit.service
timer=$unit.timer
installation="$scratch/${unit,,}"
cleanup() {
    local result=$?
    sudo systemctl disable --now "$timer" >/dev/null 2>&1 || true
    sudo systemctl disable "$service" >/dev/null 2>&1 || true
    sudo systemctl daemon-reload
    rm -rf -- "$scratch"
    exit "$result"
}
trap cleanup EXIT

mkdir "$installation"
cp "$repo_dir/compose.yaml" "$installation/"
cp "$repo_dir/deploy/axioma-update.sh" "$scratch/"
sed -e "s|/opt/axioma|$installation|" \
    -e "s|/etc/axioma/axioma-update.sh|$scratch/axioma-update.sh|" \
    "$repo_dir/deploy/axioma-update.service" > "$scratch/$service"
cp "$repo_dir/deploy/axioma-update.timer" "$scratch/$timer"

systemd-analyze verify "$scratch/$service" "$scratch/$timer"
sudo systemctl link "$scratch/$service"
sudo systemctl enable --now "$scratch/$timer"
sudo systemctl is-enabled --quiet "$timer"
sudo systemctl is-active --quiet "$timer"
sudo systemctl list-timers --all --no-pager "$timer"
sudo systemctl start "$service"
sudo journalctl --unit "$service" --no-pager --output=cat --grep 'Axioma is stopped. Skipping.'
sudo systemctl disable --now "$timer"
if sudo systemctl is-enabled --quiet "$timer" || sudo systemctl is-active --quiet "$timer"; then
    echo "The Axioma timer is still enabled or active." >&2
    exit 1
fi
echo "Axioma systemd timer installation, execution, and disablement passed."
