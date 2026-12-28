import { mkdirSync } from "node:fs";
import path from "node:path";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/client.ts";
import type { Prisma } from "./generated/client.ts";
import { databasePath } from "./path.ts";

export { databasePath } from "./path.ts";

export function createDatabase(url?: string) {
  const filename = databasePath(url);
  mkdirSync(path.dirname(filename), { recursive: true });
  return new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: `file:${filename}` }),
  });
}

export async function initializeDatabase(database: PrismaClient) {
  await database.$queryRawUnsafe("PRAGMA journal_mode = WAL");
  await database.$executeRawUnsafe("PRAGMA foreign_keys = ON");
  await database.$executeRawUnsafe("PRAGMA busy_timeout = 5000");
}

export type Database = PrismaClient;
export type Transaction = Prisma.TransactionClient;
