import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile, symlink } from "node:fs/promises";
import path from "node:path";
import { setupVault, vaultTemplates } from "../scripts/setup-vault.mjs";

test("vault setup inspects without writing, preserves owner notes and is repeatable", async () => {
  await mkdir(".local", { recursive: true });
  const directory = await mkdtemp(path.resolve(".local", "vault-"));
  const target = path.join(directory, "vault");
  const inspection = await setupVault(target);
  assert.equal(inspection.mode, "INSPECTION_ONLY");
  assert.equal(inspection.created, 0);
  assert.equal(inspection.existed, false);
  await assert.rejects(readFile(path.join(target, "Home.md")));
  await mkdir(path.join(target, "01-Personal"), { recursive: true });
  const identity = path.join(target, "01-Personal", "IDENTITY.md");
  await writeFile(
    identity,
    "Owner's existing private note: preserve verbatim\n",
  );
  const installed = await setupVault(target, true);
  assert.equal(installed.preserved, 1);
  assert(installed.created >= 20);
  assert.equal(
    await readFile(identity, "utf8"),
    "Owner's existing private note: preserve verbatim\n",
  );
  const again = await setupVault(target, true);
  assert.equal(again.created, 0);
  assert.equal(again.preserved, (await vaultTemplates()).length);
  assert.equal(again.aiVaultAccess, "NOT_ENABLED_BY_THIS_SCRIPT");
});

test("vault installer rejects relative roots and symlink directories before writes", async () => {
  await assert.rejects(setupVault("relative/path", true), /absolute/);
  await assert.rejects(
    setupVault(path.parse(process.cwd()).root, true),
    /filesystem-root/,
  );
  const directory = await mkdtemp(path.resolve(".local", "vault-links-"));
  const real = path.join(directory, "real");
  await mkdir(real);
  const linked = path.join(directory, "linked");
  await symlink(
    real,
    linked,
    process.platform === "win32" ? "junction" : "dir",
  );
  await assert.rejects(setupVault(linked, true), /without symlinks/);
});
