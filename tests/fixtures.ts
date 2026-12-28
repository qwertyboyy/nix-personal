import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { createDatabase, initializeDatabase } from "@nix/database";
import { seedEmployees } from "../packages/database/src/seed.ts";
import { hashPassword } from "../apps/backend/src/auth.ts";

export async function fixture(
  prefix = "api",
  secret = randomBytes(24).toString("base64url"),
) {
  const root = path.resolve(".local");
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(path.join(root, `${prefix}-`));
  const url = `file:${path.join(directory, "test.db").replaceAll("\\", "/")}`;
  execFileSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
  const database = createDatabase(url);
  await initializeDatabase(database);
  await seedEmployees(database);
  await database.user.create({
    data: {
      email: "owner@example.test",
      name: "Hanif",
      passwordHash: await hashPassword(secret),
    },
  });
  return { database, directory, url, secret, email: "owner@example.test" };
}
