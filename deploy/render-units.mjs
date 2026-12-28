import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function renderUnits(
  nodePath = process.execPath,
  root = "/opt/nifserver-ai",
) {
  if (![nodePath, root].every((value) => /^\/[a-zA-Z0-9/._-]+$/.test(value)))
    throw new Error(
      "Use absolute executable/application paths without systemd specifiers or shell characters.",
    );
  const common = (label, command) =>
    `# Nix application only. Does not manage OpenClaw, Apache or Cloudflare.\n[Unit]\nDescription=Nix ${label}\nAfter=network-online.target\n\n[Service]\nType=exec\nWorkingDirectory=${root}/current\nEnvironment=NODE_ENV=production\nEnvironmentFile=${root}/shared/.env\nExecStart=${nodePath} ${command}\nRestart=on-failure\nRestartSec=5\nTimeoutStopSec=25\nUMask=0077\nNoNewPrivileges=true\n\n[Install]\nWantedBy=default.target\n`;
  return {
    "nix-backend.service": common(
      "backend",
      `${root}/current/dist/backend/server.mjs`,
    ),
    "nix-dashboard.service": common(
      "dashboard",
      `${root}/current/node_modules/next/dist/bin/next start ${root}/current/apps/dashboard --hostname 127.0.0.1 --port \${PORT}`,
    ),
  };
}
if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  try {
    if (process.platform !== "linux")
      throw new Error(
        "Render service files with the actual supported Node executable on Ubuntu.",
      );
    const [major, minor] = process.versions.node.split(".").map(Number);
    if (!((major === 22 && minor >= 13) || major === 24))
      throw new Error(
        "Nix requires Node 22.13+ or Node 24; do not replace the existing Gateway runtime automatically.",
      );
    const destination = path.resolve("deploy/generated");
    await mkdir(destination, { recursive: true });
    for (const [filename, text] of Object.entries(renderUnits()))
      await writeFile(path.join(destination, filename), text, { flag: "wx" });
    console.log(
      "User service templates rendered in deploy/generated. Review them before installation; no services were changed.",
    );
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Service rendering failed.",
    );
    process.exitCode = 1;
  }
}
