import "dotenv/config";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import Database from "better-sqlite3";
import { databasePath } from "@nix/database";

const source = databasePath();
const destination = path.join(
  path.dirname(source),
  "backups",
  `nix-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomBytes(4).toString("hex")}.db`,
);
await mkdir(path.dirname(destination), { recursive: true });
const database = new Database(source, { readonly: true, fileMustExist: true });
try {
  await database.backup(destination);
  const copy = new Database(destination, { readonly: true });
  try {
    const check = copy.pragma("integrity_check", { simple: true });
    if (check !== "ok") throw new Error("Backup failed integrity check.");
  } finally {
    copy.close();
  }
  console.log(`Backup SQLite dibuat: ${destination}`);
} finally {
  database.close();
}
