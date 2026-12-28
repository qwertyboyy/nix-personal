import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import {
  collectSourceFiles,
  excludedSource,
  packageDeploy,
} from "../scripts/package-deploy.mjs";
import {
  apacheRoutes,
  tunnelRoutes,
  safeTarget,
  portAvailable,
} from "../deploy/preflight.mjs";
import { productionEnvironment } from "../deploy/run-with-env.mjs";
import { renderUnits } from "../deploy/render-units.mjs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

test("deployment collection excludes environment, databases, keys, build outputs and generated state", async () => {
  await mkdir(path.resolve(".local"), { recursive: true });
  const root = await mkdtemp(path.resolve(".local", "deploy-source-"));
  for (const directory of [
    "apps",
    "packages",
    "scripts",
    "tests",
    "docs",
    "deploy",
  ])
    await mkdir(path.join(root, directory));
  for (const filename of [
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
  ])
    await writeFile(path.join(root, filename), "fixture source");
  const privateFiles = [
    ".env",
    "apps/.env.local",
    "apps/.next/server.js",
    "apps/node_modules/other.js",
    "packages/database/src/generated/client.ts",
    "deploy/generated/nix.service",
    "packages/secrets.json",
    "apps/key.pem",
    "apps/data/nix.db",
    "apps/.npmrc",
    "scripts/key.key",
    "apps/file.tsbuildinfo",
  ];
  for (const name of privateFiles) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), "private fixture");
  }
  await writeFile(
    path.join(root, "apps/main.ts"),
    "export const fixture = true;",
  );
  const selected = (await collectSourceFiles(root)).map((name) =>
    name.replaceAll("\\", "/"),
  );
  assert.ok(selected.includes("apps/main.ts"));
  assert.ok(selected.includes(".env.example"));
  for (const name of privateFiles) assert.equal(selected.includes(name), false);
  assert.equal(
    selected.some((name) => excludedSource(name)),
    false,
  );
  await writeFile(
    path.join(root, "package.json"),
    JSON.stringify({ name: "nix-workspace" }),
  );
  const credential = "fixture-private-credential-123";
  await writeFile(
    path.join(root, ".env"),
    `OPENCLAW_GATEWAY_TOKEN=${credential}\n`,
  );
  await writeFile(
    path.join(root, "apps/accidental.ts"),
    `export const token = "${credential}";`,
  );
  await assert.rejects(
    () => packageDeploy(root),
    (error) =>
      error.message.includes("known credential") &&
      !error.message.includes(credential),
  );
});

test("preflight projects routing without exposing credentials, URL queries, secret paths or tunnel token", () => {
  const marker = "private-fixture-value";
  const apache = apacheRoutes(
    `ServerName panel.nifserver.cloud\nProxyPass / http://user:${marker}@127.0.0.1:8080/${marker}?token=${marker}\nSetEnv TOKEN ${marker}\n`,
  );
  const cloud = tunnelRoutes(
    `tunnel: ignored-uuid\ncredentials-file: /secret/${marker}\ningress:\n  - hostname: panel.nifserver.cloud\n    service: http://user:${marker}@localhost:80/${marker}?token=${marker}\n  - service: http_status:404\n`,
  );
  assert.equal(JSON.stringify({ apache, cloud }).includes(marker), false);
  assert.equal(apache[1].target, "http://127.0.0.1:8080/");
  assert.equal(cloud[0].hostname, "panel.nifserver.cloud");
  assert.equal(cloud[1].service, "http_status:404");
  assert.equal(safeTarget("unix:/private/socket"), "[unsupported target]");
});

test("port preflight treats an existing listener as occupied without stopping it", async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try {
    assert.equal(await portAvailable(port), false);
    assert.equal(server.listening, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  assert.equal(await portAvailable(port), true);
});

test("production environment is parsed as data and rejects insecure or conflicting settings", async () => {
  const directory = await mkdtemp(path.resolve(".local", "deploy-env-"));
  const filename = path.join(directory, "production.env");
  const base = await readFile("deploy/production.env.example", "utf8");
  await writeFile(filename, `${base}\nLITERAL_VALUE="$(never-execute-this)"\n`);
  const environment = await productionEnvironment(filename, { NIX_E2E: "1" });
  assert.equal(environment.LITERAL_VALUE, "$(never-execute-this)");
  assert.equal(environment.NIX_E2E, "0");
  assert.equal(environment.PUBLIC_APP_URL, "https://nix.nifserver.cloud");
  assert.equal(environment.BACKEND_PORT, "4200");
  for (const changed of [
    base.replace("https://nix.nifserver.cloud", "http://nix.nifserver.cloud"),
    `${base}\nPORT=04200\n`,
    base.replace("BACKEND_HOST=127.0.0.1", "BACKEND_HOST=0.0.0.0"),
  ]) {
    await writeFile(filename, changed);
    await assert.rejects(() => productionEnvironment(filename));
  }
});

test("service rendering only targets Nix and its verified Node path, with dashboard bound to loopback", () => {
  const units = renderUnits("/usr/bin/node");
  assert.deepEqual(Object.keys(units), [
    "nix-backend.service",
    "nix-dashboard.service",
  ]);
  assert.ok(
    units["nix-dashboard.service"].includes(
      "--hostname 127.0.0.1 --port ${PORT}",
    ),
  );
  assert.ok(
    units["nix-backend.service"].includes(
      "EnvironmentFile=/opt/nifserver-ai/shared/.env",
    ),
  );
  assert.equal(
    Object.values(units).some((text) =>
      /ExecStart=.*(?:openclaw|cloudflared|apache2)/.test(text),
    ),
    false,
  );
  assert.throws(() => renderUnits("/usr/bin/node%bad"));
});

test("installer source verification rejects tampering and paths outside the release before project execution", async () => {
  const installer = await readFile("deploy/install-first.sh", "utf8");
  const verify = installer.match(
    /<<'NODE_VERIFY'\r?\n([\s\S]+?)\r?\nNODE_VERIFY/,
  )[1];
  const root = await mkdtemp(path.resolve(".local", "install-manifest-"));
  const bytes = JSON.stringify({ name: "nix-workspace" });
  await writeFile(path.join(root, "package.json"), bytes);
  const manifest = {
    format: 1,
    files: [
      {
        file: "package.json",
        sha256: createHash("sha256").update(bytes).digest("hex"),
      },
    ],
  };
  const filename = path.join(root, "RELEASE-MANIFEST.json");
  const run = () =>
    spawnSync(process.execPath, ["--input-type=module", "-"], {
      cwd: root,
      input: verify,
      encoding: "utf8",
      timeout: 10000,
    });
  await writeFile(filename, JSON.stringify(manifest));
  assert.equal(run().status, 0);
  await writeFile(path.join(root, "package.json"), "tampered");
  assert.notEqual(run().status, 0);
  manifest.files[0].file = "../outside-private-file";
  await writeFile(filename, JSON.stringify(manifest));
  const escaped = run();
  assert.notEqual(escaped.status, 0);
  assert.match(escaped.stderr, /Unsafe release path/);
});
