import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import SQLite from "better-sqlite3";
import { databasePath } from "../packages/database/src/path.ts";

// An existing empty file also avoids SQLite file-creation failures in the
// Prisma schema engine on Windows. Prisma remains the only schema writer.
const filename = databasePath();
mkdirSync(path.dirname(filename), { recursive: true });
new SQLite(filename).close();
const result = spawnSync(
  process.execPath,
  ["node_modules/prisma/build/index.js", "migrate", "deploy"],
  {
    stdio: "inherit",
    env: process.env,
  },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
