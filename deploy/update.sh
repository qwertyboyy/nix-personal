#!/usr/bin/env bash
# Update an existing Nix installation. Never import laptop data or touch other services.
set -euo pipefail
umask 077
trap 'printf "Nix update stopped at line %s. Keep releases/shared data and send the error. No database restore was attempted.\n" "$LINENO" >&2' ERR
[[ "$(uname -s)" == Linux && "$(id -un)" == hanifsr ]] || { printf 'Run as hanifsr in the Ubuntu SSH terminal.\n' >&2; exit 1; }
nix_root=/opt/nifserver-ai
[[ -L "$nix_root/current" && -f "$nix_root/shared/.env" && -f "$nix_root/shared/data/nix.db" ]] || { printf 'Existing Nix installation/env/database not found.\n' >&2; exit 1; }
nix_previous=$(readlink -f "$nix_root/current")
[[ "$nix_previous" == "$nix_root"/releases/* ]] || { printf 'Current release is outside the expected directory.\n' >&2; exit 1; }
for nix_unit in nix-backend.service nix-dashboard.service; do
  grep -Fxq "WorkingDirectory=$nix_root/current" "$HOME/.config/systemd/user/$nix_unit"
  grep -Fxq "EnvironmentFile=$nix_root/shared/.env" "$HOME/.config/systemd/user/$nix_unit"
done
cd "$HOME"
sha256sum -c nix-source.tar.gz.sha256
nix_release="$nix_root/releases/$(date -u +%Y%m%dT%H%M%SZ)-update-$$"
mkdir -m 750 "$nix_release"
tar -xzf "$HOME/nix-source.tar.gz" -C "$nix_release" --strip-components=1
cd "$nix_release"
node --input-type=module <<'NODE_VERIFY'
import { readFile, lstat, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const root = await realpath('.');
const manifest = JSON.parse(await readFile('RELEASE-MANIFEST.json', 'utf8'));
if (manifest.format !== 1 || !Array.isArray(manifest.files) || !manifest.files.length) throw new Error('Invalid manifest');
for (const item of manifest.files) {
  const file = path.resolve(root, item.file);
  if (!file.startsWith(root + path.sep) || !(await lstat(file)).isFile() || !(await realpath(file)).startsWith(root + path.sep)) throw new Error('Unsafe release path');
  if (createHash('sha256').update(await readFile(file)).digest('hex') !== item.sha256) throw new Error('Checksum mismatch');
}
if (JSON.parse(await readFile('package.json', 'utf8')).name !== 'nix-workspace') throw new Error('Wrong project');
NODE_VERIFY

npm ci --include=dev --no-audit --no-fund
node deploy/run-with-env.mjs "$nix_root/shared/.env" --heap-mb=768 -- npm run build
# Build completes before the short Nix-only migration/restart window.
systemctl --user stop nix-backend.service
node deploy/run-with-env.mjs "$nix_root/shared/.env" -- npm run db:backup
node deploy/run-with-env.mjs "$nix_root/shared/.env" -- npm run db:migrate
nix_next="$nix_root/current.next.$$"
ln -s "$nix_release" "$nix_next"
mv -T -- "$nix_next" "$nix_root/current"
systemctl --user restart nix-backend.service nix-dashboard.service
if ! curl --silent --fail --retry 10 --retry-connrefused --retry-delay 1 --retry-max-time 30 --max-time 3 --output /dev/null --write-out 'Backend HTTP %{http_code}\n' http://127.0.0.1:4200/healthz; then
  printf 'Backend not ready. Inspect Nix service logs locally and keep database backups.\n' >&2; exit 1
fi
if ! curl --silent --fail --retry 10 --retry-connrefused --retry-delay 1 --retry-max-time 30 --max-time 3 --output /dev/null --write-out 'Dashboard HTTP %{http_code}\n' http://127.0.0.1:3200/login; then
  printf 'Dashboard not ready. Inspect Nix service logs locally.\n' >&2; exit 1
fi
systemctl --user is-active --quiet nix-backend.service
systemctl --user is-active --quiet nix-dashboard.service
printf '\nNIX_UPDATE_READY\nPrevious release: %s\nCurrent release: %s\nDatabase/env preserved. Complete automation setup in the shared directory before enabling execution.\n' "$nix_previous" "$nix_release"
