import { lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const defaultTemplates = fileURLToPath(
  new URL("../docs/obsidian-vault/", import.meta.url),
);
async function exists(filename) {
  try {
    return await lstat(filename);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
async function noSymlinkAncestors(filename) {
  let current = path.resolve(filename);
  for (;;) {
    const info = await exists(current);
    if (info?.isSymbolicLink() || (info && !info.isDirectory()))
      throw new Error(
        "Vault ancestors must be regular directories, without symlinks.",
      );
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
}
export async function vaultTemplates(root = defaultTemplates) {
  const files = [];
  async function walk(relative = "") {
    const folder = path.join(root, relative);
    if (
      !(await lstat(folder)).isDirectory() ||
      (await lstat(folder)).isSymbolicLink()
    )
      throw new Error("Unsafe template directory.");
    for (const name of (await readdir(folder)).sort()) {
      const filename = path.join(relative, name);
      const info = await lstat(path.join(root, filename));
      if (info.isSymbolicLink())
        throw new Error("Template symlinks are not allowed.");
      if (info.isDirectory()) await walk(filename);
      else if (info.isFile() && name.endsWith(".md"))
        files.push({
          filename,
          data: await readFile(path.join(root, filename)),
        });
    }
  }
  await walk();
  return files;
}
/** Inspect first and create only missing notes with exclusive writes. Existing content is never replaced. */
export async function setupVault(
  vault = "/opt/nifserver-vault",
  apply = false,
  templates = defaultTemplates,
) {
  if (!path.isAbsolute(vault)) throw new Error("Use an absolute vault path.");
  const root = path.resolve(vault);
  if (root === path.parse(root).root)
    throw new Error("Refusing a filesystem-root vault.");
  await noSymlinkAncestors(root);
  const files = await vaultTemplates(templates);
  const initial = await exists(root);
  const existingEntries = initial ? (await readdir(root)).length : 0;
  let created = 0,
    preserved = 0,
    missing = 0;
  for (const { filename, data } of files) {
    const target = path.resolve(root, filename);
    if (!target.startsWith(root + path.sep))
      throw new Error("Template path escaped the vault.");
    await noSymlinkAncestors(path.dirname(target));
    const previous = await exists(target);
    if (previous) {
      if (!previous.isFile() || previous.isSymbolicLink())
        throw new Error("An existing note path is not a regular file.");
      preserved++;
      continue;
    }
    missing++;
    if (apply) {
      await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
      await noSymlinkAncestors(path.dirname(target));
      try {
        await writeFile(target, data, { flag: "wx", mode: 0o600 });
        created++;
      } catch (error) {
        if (error.code === "EEXIST") preserved++;
        else throw error;
      }
    }
  }
  return {
    mode: apply ? "APPLIED" : "INSPECTION_ONLY",
    vault: root,
    existed: !!initial,
    existingEntries,
    templateNotes: files.length,
    missing,
    created,
    preserved,
    aiVaultAccess: "NOT_ENABLED_BY_THIS_SCRIPT",
  };
}
if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  try {
    const args = process.argv.slice(2);
    const unknown = args.filter(
      (v, i) => v !== "--apply" && v !== "--vault" && args[i - 1] !== "--vault",
    );
    if (unknown.length || args.filter((v) => v === "--vault").length > 1)
      throw new Error(
        "Usage: node scripts/setup-vault.mjs [--vault /absolute/path] [--apply]",
      );
    const index = args.indexOf("--vault");
    if (index >= 0 && (!args[index + 1] || args[index + 1].startsWith("--")))
      throw new Error("--vault requires an absolute directory.");
    console.log(
      JSON.stringify(
        await setupVault(
          index < 0 ? undefined : args[index + 1],
          args.includes("--apply"),
        ),
        null,
        2,
      ),
    );
  } catch (error) {
    console.error(
      error instanceof Error
        ? error.message
        : "Vault setup failed. Existing notes were not overwritten.",
    );
    process.exitCode = 1;
  }
}
