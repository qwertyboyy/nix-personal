#!/usr/bin/env bash
# Activate only the reviewed Nix user services after a successful build.
set -euo pipefail
umask 077

if [[ ! -f /opt/nifserver-ai/current/apps/dashboard/.next/BUILD_ID ||
      ! -f /opt/nifserver-ai/current/dist/backend/server.mjs ||
      ! -f /opt/nifserver-ai/current/deploy/generated/nix-backend.service ||
      ! -f /opt/nifserver-ai/current/deploy/generated/nix-dashboard.service ]]; then
  printf 'BUILD_BELUM_SIAP: kirim output terakhir installer, termasuk errornya.\n' >&2
  exit 1
fi
[[ "$(uname -s)" == Linux && "$(id -un)" == hanifsr ]] || { printf 'Run as hanifsr in the Ubuntu SSH terminal.\n' >&2; exit 1; }
cd /opt/nifserver-ai/current
nix_unit_dir="$HOME/.config/systemd/user"
mkdir -p "$nix_unit_dir"

# Check both files before installing either one. No overwrite of other units.
for nix_unit in nix-backend.service nix-dashboard.service; do
  if [[ -e "$nix_unit_dir/$nix_unit" || -L "$nix_unit_dir/$nix_unit" ]]; then
    [[ ! -L "$nix_unit_dir/$nix_unit" ]] && cmp -s "deploy/generated/$nix_unit" "$nix_unit_dir/$nix_unit" || { printf 'Unit %s berbeda/symlink; kirim hasil ini untuk ditinjau.\n' "$nix_unit" >&2; exit 1; }
  else
    nix_loaded=$(systemctl --user show "$nix_unit" --property=LoadState --value 2>/dev/null || true)
    [[ "$nix_loaded" == not-found ]] || { printf 'Unit %s sudah dimuat dari lokasi lain/unknown; perlu ditinjau.\n' "$nix_unit" >&2; exit 1; }
  fi
done
for nix_unit in nix-backend.service nix-dashboard.service; do
  if [[ ! -e "$nix_unit_dir/$nix_unit" ]]; then
    (
      set -o noclobber
      cat "deploy/generated/$nix_unit" > "$nix_unit_dir/$nix_unit"
    )
    cmp -s "deploy/generated/$nix_unit" "$nix_unit_dir/$nix_unit"
    chmod 600 "$nix_unit_dir/$nix_unit"
  fi
done
systemctl --user daemon-reload
systemctl --user enable --now nix-backend.service nix-dashboard.service
curl --fail --silent --show-error --retry 10 --retry-connrefused --retry-delay 1 --retry-max-time 25 --max-time 3 --output /dev/null --write-out 'Backend HTTP %{http_code}\n' http://127.0.0.1:4200/healthz
curl --fail --silent --show-error --retry 10 --retry-connrefused --retry-delay 1 --retry-max-time 25 --max-time 3 --output /dev/null --write-out 'Dashboard HTTP %{http_code}\n' http://127.0.0.1:3200/login
systemctl --user is-active nix-backend.service nix-dashboard.service
