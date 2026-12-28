import {
  mkdir,
  readFile,
  copyFile,
  chmod,
  appendFile,
  lstat,
} from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { parseEnv } from "node:util";
import { parse } from "dotenv";
import { readGatewayConfig, type GatewayConfig } from "./config.ts";

export async function saveGatewayEnvironment(
  directory: string,
  config: GatewayConfig,
) {
  const checked = readGatewayConfig({
    OPENCLAW_GATEWAY_URL: config.url,
    OPENCLAW_AGENT_ID: config.agentId,
    OPENCLAW_GATEWAY_TOKEN: config.token,
    OPENCLAW_CHECK_TIMEOUT_MS: String(config.timeoutMs),
  });
  if (!checked.token) throw new Error("Token Gateway wajib diisi.");
  const values = {
    OPENCLAW_GATEWAY_URL: checked.url,
    OPENCLAW_AGENT_ID: checked.agentId,
    OPENCLAW_GATEWAY_TOKEN: checked.token,
    OPENCLAW_CHECK_TIMEOUT_MS: String(checked.timeoutMs),
  };
  const block = Object.entries(values)
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
    .join("\n");
  if (
    !Object.entries(values).every(
      ([key, value]) =>
        parseEnv(block)[key] === value && parse(block)[key] === value,
    )
  )
    throw new Error(
      "Karakter konfigurasi tidak dapat disimpan dengan aman dalam .env.",
    );
  const filename = path.join(directory, ".env");
  let previous: string | null = null;
  try {
    const info = await lstat(filename);
    if (!info.isFile() || info.isSymbolicLink())
      throw new Error(".env harus file biasa, bukan symlink.");
    previous = await readFile(filename, "utf8");
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ))
      throw error;
  }
  let backup: string | null = null;
  if (previous !== null) {
    const backups = path.join(directory, "data", "config-backups");
    await mkdir(backups, { recursive: true, mode: 0o700 });
    backup = path.join(backups, `.env-${Date.now()}-${randomUUID()}.bak`);
    await copyFile(filename, backup, constants.COPYFILE_EXCL);
    await chmod(backup, 0o600);
  }
  // Append overrides instead of rewriting unrelated user-managed variables.
  await appendFile(
    filename,
    `\n# Nix OpenClaw connection (${new Date().toISOString()})\n${block}\n`,
    { mode: 0o600, flag: previous === null ? "wx" : "a" },
  );
  await chmod(filename, 0o600);
  return { filename, backup };
}
