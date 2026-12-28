import { createHash, randomUUID } from "node:crypto";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";

const directories = ["apps", "packages", "scripts", "tests", "docs", "deploy"];
const files = [
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "prisma.config.ts",
  "playwright.config.ts",
  "eslint.config.mjs",
  "README.md",
  "PRD.md",
  "AGENTS.md",
  ".env.example",
  ".gitignore",
];
export function excludedSource(relative) {
  const parts = relative.split(/[\\/]/);
  return (
    parts.some((part) =>
      [
        "node_modules",
        ".git",
        ".next",
        ".next-e2e",
        ".local",
        "data",
        "dist",
        "test-results",
        "playwright-report",
        "generated",
        ".ssh",
        ".codex",
      ].includes(part),
    ) ||
    parts.some((part) => part.startsWith(".env") && part !== ".env.example") ||
    /\.(?:db|db-shm|db-wal|sqlite|sqlite3|pem|key|p12|log|tsbuildinfo|tar|gz|zip|bak)$/i.test(
      relative,
    ) ||
    /(?:^|[\\/])(?:credentials|secrets|device-identity)\.json$/i.test(
      relative,
    ) ||
    parts.at(-1) === ".npmrc"
  );
}
export async function collectSourceFiles(root) {
  const selected = [];
  async function walk(relative) {
    if (excludedSource(relative)) return;
    const filename = path.join(root, relative);
    const info = await lstat(filename);
    if (info.isSymbolicLink())
      throw new Error(`Source symlink is not packaged: ${relative}`);
    if (info.isDirectory()) {
      for (const entry of (await readdir(filename)).sort())
        await walk(path.join(relative, entry));
    } else if (info.isFile()) selected.push(relative);
  }
  for (const name of directories) await walk(name);
  for (const name of files) await walk(name);
  return selected.sort();
}
async function removeOwnStage(root, stages, stage) {
  const resolvedStage = await realpath(stage);
  if (
    path.dirname(stage) !== stages ||
    !path.basename(stage).startsWith("stage-") ||
    !resolvedStage.startsWith(`${root}${path.sep}`) ||
    !resolvedStage.startsWith(`${await realpath(stages)}${path.sep}`)
  )
    throw new Error("Refusing unsafe staging cleanup.");
  await rm(stage, { recursive: true, force: true });
}
export async function packageDeploy(root = process.cwd()) {
  root = await realpath(root);
  const project = JSON.parse(
    await readFile(path.join(root, "package.json"), "utf8"),
  );
  if (project.name !== "nix-workspace")
    throw new Error("Run packaging from the Nix project root.");
  let secrets = [];
  try {
    secrets = Object.entries(
      parseEnv(await readFile(path.join(root, ".env"), "utf8")),
    )
      .filter(
        ([key, value]) =>
          /TOKEN|PASSWORD|SECRET|API_KEY/i.test(key) &&
          value.trim().length >= 12,
      )
      .map(([, value]) => Buffer.from(value.trim()));
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ))
      throw new Error(
        "Cannot safely inspect local environment for accidental credential inclusion.",
      );
  }
  const output = path.join(root, ".local", "deploy");
  const stages = path.join(output, "stages");
  await mkdir(stages, { recursive: true });
  const stage = await mkdtemp(path.join(stages, "stage-"));
  const destination = path.join(output, "nix-source.tar.gz");
  const temporary = path.join(output, `nix-source-${randomUUID()}.tar.gz`);
  try {
    const selected = await collectSourceFiles(root);
    const manifest = [];
    for (const relative of selected) {
      const target = path.join(stage, "nix-source", relative);
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(path.join(root, relative), target);
      const bytes = await readFile(target);
      if (secrets.some((secret) => bytes.includes(secret)))
        throw new Error(
          `Refusing to package a known credential in ${relative}; value not printed.`,
        );
      manifest.push({
        file: relative.replaceAll("\\", "/"),
        sha256: createHash("sha256").update(bytes).digest("hex"),
      });
    }
    await writeFile(
      path.join(stage, "nix-source", "RELEASE-MANIFEST.json"),
      JSON.stringify(
        { format: 1, createdAt: new Date().toISOString(), files: manifest },
        null,
        2,
      ) + "\n",
    );
    execFileSync(
      process.platform === "win32" ? "tar.exe" : "tar",
      ["-czf", temporary, "-C", stage, "nix-source"],
      { stdio: "pipe" },
    );
    const entries = execFileSync(
      process.platform === "win32" ? "tar.exe" : "tar",
      ["-tzf", temporary],
      { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
    )
      .trim()
      .split(/\r?\n/)
      .map((name) => name.replace(/\/$/, ""));
    const expected = new Set([
      ...manifest.map((entry) => `nix-source/${entry.file}`),
      "nix-source/RELEASE-MANIFEST.json",
    ]);
    for (const name of entries)
      if (
        !expected.has(name) &&
        ![...expected].some((entry) => entry.startsWith(`${name}/`))
      )
        throw new Error("Archive contains an unexpected path.");
    await rename(temporary, destination);
    const sha256 = createHash("sha256")
      .update(await readFile(destination))
      .digest("hex");
    await writeFile(`${destination}.sha256`, `${sha256}  nix-source.tar.gz\n`);
    return {
      archive: destination,
      bytes: (await stat(destination)).size,
      files: manifest.length,
      sha256,
      privatePathsExcluded: true,
    };
  } finally {
    // Remove only this call's freshly-created staging folder, inside the workspace.
    await removeOwnStage(root, stages, stage);
    await rm(temporary, { force: true });
  }
}
if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  try {
    console.log(JSON.stringify(await packageDeploy(), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Packaging failed.");
    process.exitCode = 1;
  }
}
