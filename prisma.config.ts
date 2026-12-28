import "dotenv/config";
import { defineConfig } from "prisma/config";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { databasePath } from "./packages/database/src/path.ts";

const filename = databasePath();
mkdirSync(path.dirname(filename), { recursive: true });

export default defineConfig({
  schema: "packages/database/prisma/schema.prisma",
  migrations: { path: "packages/database/prisma/migrations" },
  datasource: { url: `file:${filename.replaceAll("\\", "/")}` },
});
