import { build } from "esbuild";
import path from "node:path";

await build({
  entryPoints: ["apps/backend/src/server.ts"],
  outfile: "dist/backend/server.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  sourcemap: true,
  plugins: [
    {
      name: "workspace-packages",
      setup(builder) {
        builder.onResolve({ filter: /^@nix\// }, (args) => ({
          path: path.resolve(`packages/${args.path.slice(5)}/src/index.ts`),
        }));
      },
    },
  ],
});
await build({
  entryPoints: ["scripts/daily-report.ts"],
  outfile: "dist/reports/daily-report.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
});
