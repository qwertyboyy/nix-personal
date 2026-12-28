import {
  appendFile,
  chmod,
  copyFile,
  lstat,
  mkdir,
  readFile,
} from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { parseEnv } from "node:util";
import { parse } from "dotenv";
import { readThreadsConfig } from "./config.ts";

export async function saveThreadsEnvironment(
  directory: string,
  appId: string,
  appSecret: string,
) {
  const filename = path.join(directory, ".env");
  const info = await lstat(filename);
  if (!info.isFile() || info.isSymbolicLink())
    throw new Error("Threads setup requires a regular existing .env.");
  const previous = await readFile(filename, "utf8");
  const parsed = parseEnv(previous);
  const origin = new URL(parsed.PUBLIC_APP_URL ?? "");
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/"
  )
    throw new Error("Threads setup requires an existing HTTPS PUBLIC_APP_URL.");
  // Keep the existing key: rotating it silently would make stored tokens unreadable.
  const encryptionKey =
    parsed.THREADS_TOKEN_ENCRYPTION_KEY || randomBytes(32).toString("hex");
  const checked = readThreadsConfig({
    THREADS_ENABLED: "1",
    THREADS_APP_ID: appId,
    THREADS_APP_SECRET: appSecret,
    THREADS_TOKEN_ENCRYPTION_KEY: encryptionKey,
  });
  if (parsed.THREADS_APP_ID && parsed.THREADS_APP_ID !== checked.appId)
    throw new Error(
      "Existing Threads app ID differs. Disconnect the old account before changing app credentials.",
    );
  const values = {
    THREADS_ENABLED: "1",
    THREADS_APP_ID: checked.appId,
    THREADS_APP_SECRET: checked.appSecret,
    THREADS_TOKEN_ENCRYPTION_KEY: checked.encryptionKey,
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
    throw new Error("Unable to encode Threads environment safely.");
  const backups = path.join(directory, "data", "config-backups");
  await mkdir(backups, { recursive: true, mode: 0o700 });
  const backup = path.join(
    backups,
    `.env-threads-${Date.now()}-${randomUUID()}.bak`,
  );
  await copyFile(filename, backup, constants.COPYFILE_EXCL);
  await chmod(backup, 0o600);
  await appendFile(
    filename,
    `\n# Nix Threads integration (${new Date().toISOString()})\n${block}\n`,
    { mode: 0o600 },
  );
  await chmod(filename, 0o600);
  return { origin: origin.origin };
}
