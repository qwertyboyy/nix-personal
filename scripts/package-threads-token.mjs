import { build } from "esbuild";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import path from "node:path";
import { pathToFileURL } from "node:url";

export async function packageThreadsToken(
  root = process.cwd(),
  directory = path.join(root, ".local/deploy"),
) {
  await mkdir(directory, { recursive: true });
  const filename = path.join(directory, "nix-threads-token.mjs");
  const result = await build({
    entryPoints: [path.join(root, "scripts/connect-threads-token.mjs")],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    write: false,
    plugins: [
      {
        name: "nix-workspaces",
        setup(builder) {
          builder.onResolve({ filter: /^@nix\// }, (args) => ({
            path: path.join(
              root,
              `packages/${args.path.slice(5)}/src/index.ts`,
            ),
          }));
        },
      },
    ],
  });
  const bytes = result.outputFiles[0].contents;
  let environment = {};
  try {
    environment = parseEnv(await readFile(path.join(root, ".env"), "utf8"));
  } catch (error) {
    if (error?.code !== "ENOENT")
      throw new Error("Cannot inspect packaging environment safely.");
  }
  for (const [key, value] of Object.entries(environment)) {
    if (
      /TOKEN|PASSWORD|SECRET|KEY/.test(key) &&
      value.length >= 12 &&
      Buffer.from(bytes).includes(Buffer.from(value))
    )
      throw new Error(
        "Refusing token tool package containing a known credential.",
      );
  }
  await writeFile(filename, bytes);
  const hash = createHash("sha256").update(bytes).digest("hex");
  await writeFile(`${filename}.sha256`, `${hash}  nix-threads-token.mjs\n`);
  return { filename, bytes: bytes.length, sha256: hash };
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
)
  console.log(JSON.stringify(await packageThreadsToken(), null, 2));
