#!/usr/bin/env bash
# First installation only: private data + Linux dependency/build preparation.
# Does not start services or modify Apache, Cloudflare, Nifhost or OpenClaw.
set -euo pipefail
umask 077
trap 'printf "Nix preparation stopped at line %s. Keep the directory and send the error; do not delete shared data or rerun blindly.\n" "$LINENO" >&2' ERR

[[ "$(uname -s)" == Linux ]] || { printf 'Run in the Ubuntu SSH terminal.\n' >&2; exit 1; }
[[ "$(id -u)" != 0 ]] || { printf 'Run as hanifsr, without sudo bash.\n' >&2; exit 1; }
[[ "$(id -un)" == hanifsr ]] || { printf 'This reviewed installation targets user hanifsr.\n' >&2; exit 1; }
node -e 'const [major,minor] = process.versions.node.split(".").map(Number); if (!((major === 22 && minor >= 13) || major === 24)) process.exit(1);'
command -v npm >/dev/null
command -v sudo >/dev/null

nix_root=/opt/nifserver-ai
[[ ! -e "$nix_root" && ! -L "$nix_root" ]] || { printf '%s already exists; refusing first install.\n' "$nix_root" >&2; exit 1; }
for nix_unit in nix-backend.service nix-dashboard.service; do
  nix_load=$(systemctl --user show "$nix_unit" --property=LoadState --value 2>/dev/null || true)
  [[ "$nix_load" == not-found ]] || { printf '%s is installed or cannot be checked; stop and inspect.\n' "$nix_unit" >&2; exit 1; }
  [[ ! -e "$HOME/.config/systemd/user/$nix_unit" && ! -L "$HOME/.config/systemd/user/$nix_unit" ]] || { printf 'Existing Nix unit must be reviewed first.\n' >&2; exit 1; }
done

# Brief binding checks only; do not terminate any listener.
node --input-type=module <<'NODE'
import { createServer } from 'node:net';
for (const port of [3200, 4200]) {
  await new Promise((resolve, reject) => {
    const listener = createServer();
    listener.once('error', () => reject(new Error(`Port ${port} is occupied or unavailable. No process was stopped.`)));
    listener.listen(port, '127.0.0.1', () => listener.close(resolve));
  });
}
NODE

cd "$HOME"
sha256sum -c nix-source.tar.gz.sha256 nix-data.db.sha256
[[ -f nix-source.tar.gz && ! -L nix-source.tar.gz && -f nix-data.db && ! -L nix-data.db ]] || { printf 'Expected regular uploaded source/snapshot files.\n' >&2; exit 1; }
chmod 600 nix-data.db

# mkdir without -p fails atomically when the destination already exists.
sudo mkdir -m 750 -- "$nix_root"
sudo chown "$(id -u):$(id -g)" -- "$nix_root"
mkdir -m 750 "$nix_root/releases"
mkdir -m 700 "$nix_root/shared" "$nix_root/shared/data"
nix_release="$nix_root/releases/$(date -u +%Y%m%dT%H%M%SZ)-$$"
mkdir -m 750 "$nix_release"
tar -xzf "$HOME/nix-source.tar.gz" -C "$nix_release" --strip-components=1
cd "$nix_release"

# Verify source bytes before executing the uploaded project. No dependency needed.
node --input-type=module <<'NODE_VERIFY'
import { readFile, realpath, lstat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const root = await realpath('.');
const manifest = JSON.parse(await readFile('RELEASE-MANIFEST.json', 'utf8'));
if (manifest.format !== 1 || !Array.isArray(manifest.files) || !manifest.files.length) throw new Error('Invalid release manifest.');
for (const entry of manifest.files) {
  const file = path.resolve(root, entry.file);
  if (!file.startsWith(root + path.sep) || !(await lstat(file)).isFile() || !(await realpath(file)).startsWith(root + path.sep)) throw new Error('Unsafe release path.');
  const digest = createHash('sha256').update(await readFile(file)).digest('hex');
  if (digest !== entry.sha256) throw new Error('Release file checksum mismatch.');
}
if (JSON.parse(await readFile('package.json', 'utf8')).name !== 'nix-workspace') throw new Error('Wrong project.');
NODE_VERIFY

cat > "$nix_root/shared/.env" <<'ENV'
NODE_ENV=production
PUBLIC_APP_URL=https://nix.nifserver.cloud
PORT=3200
BACKEND_HOST=127.0.0.1
BACKEND_PORT=4200
BACKEND_INTERNAL_URL=http://127.0.0.1:4200
DATABASE_URL=file:/opt/nifserver-ai/shared/data/nix.db
OPENCLAW_GATEWAY_URL=ws://127.0.0.1:18789
OPENCLAW_AGENT_ID=main
OPENCLAW_GATEWAY_TOKEN=
OPENCLAW_DEVICE_IDENTITY_PATH=/opt/nifserver-ai/shared/data/openclaw/device-identity.json
OPENCLAW_CHECK_TIMEOUT_MS=15000
NEXT_TELEMETRY_DISABLED=1
ENV
chmod 600 "$nix_root/shared/.env"
install -m 600 "$HOME/nix-data.db" "$nix_root/shared/data/nix.db"
ln -s "$nix_release" "$nix_root/current"

npm ci --include=dev --no-audit --no-fund
node deploy/run-with-env.mjs "$nix_root/shared/.env" -- npm run db:generate
node deploy/run-with-env.mjs "$nix_root/shared/.env" -- npm run db:backup
node deploy/run-with-env.mjs "$nix_root/shared/.env" -- npm run db:migrate
node deploy/run-with-env.mjs "$nix_root/shared/.env" -- npm run db:seed
node deploy/run-with-env.mjs "$nix_root/shared/.env" --heap-mb=768 -- npm run build
node deploy/render-units.mjs
printf '\nNIX_BUILD_READY\nRelease: %s\nReview units: %s/deploy/generated/\nNo services started; no Tunnel/Apache/Nifhost/OpenClaw configuration changed.\n' "$nix_release" "$nix_release"
