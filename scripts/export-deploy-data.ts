import "dotenv/config";
import {
  chmod,
  mkdir,
  rename,
  writeFile,
  readFile,
  rm,
} from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { databasePath } from "@nix/database";

const source = databasePath();
const output = path.resolve(".local", "deploy");
const temporary = path.join(output, `snapshot-${randomUUID()}.db`);
const destination = path.join(output, "nix-data.db");
await mkdir(output, { recursive: true, mode: 0o700 });
const database = new Database(source, { readonly: true, fileMustExist: true });
try {
  await database.backup(temporary);
  const snapshot = new Database(temporary, {
    fileMustExist: true,
  });
  let summary: { owners: number; tasks: number; employees: number };
  try {
    // Only the new snapshot is writable. Make it self-contained for transfer.
    if (snapshot.pragma("journal_mode = DELETE", { simple: true }) !== "delete")
      throw new Error("Snapshot could not be made self-contained.");
    const foreignKeyViolations = snapshot.pragma("foreign_key_check");
    if (
      snapshot.pragma("integrity_check", { simple: true }) !== "ok" ||
      !Array.isArray(foreignKeyViolations) ||
      foreignKeyViolations.length !== 0
    )
      throw new Error("Snapshot integrity check failed.");
    const count = (table: "User" | "Task" | "Agent") =>
      (
        snapshot.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as {
          count: number;
        }
      ).count;
    summary = {
      owners: count("User"),
      tasks: count("Task"),
      employees: count("Agent"),
    };
  } finally {
    snapshot.close();
  }
  await chmod(temporary, 0o600);
  await rename(temporary, destination);
  const sha256 = createHash("sha256")
    .update(await readFile(destination))
    .digest("hex");
  await writeFile(`${destination}.sha256`, `${sha256}  nix-data.db\n`, {
    mode: 0o600,
  });
  console.log(
    JSON.stringify(
      {
        snapshot: destination,
        sha256,
        summary,
        containsPrivateData: true,
        sourceUnchanged: true,
      },
      null,
      2,
    ),
  );
} finally {
  database.close();
  for (const suffix of ["", "-wal", "-shm"])
    await rm(`${temporary}${suffix}`, { force: true });
}
