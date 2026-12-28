import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fixture } from "./fixtures.ts";

const port = 4200;
await new Promise<void>((resolve, reject) => {
  const probe = createServer();
  probe.once("error", reject);
  probe.listen(port, "127.0.0.1", () => probe.close(() => resolve()));
});
const setup = await fixture("production");
await setup.database.$disconnect();
const child = spawn(process.execPath, ["dist/backend/server.mjs"], {
  env: {
    ...process.env,
    NODE_ENV: "production",
    PUBLIC_APP_URL: "https://ai.nifserver.cloud",
    BACKEND_PORT: String(port),
    DATABASE_URL: setup.url,
    OPENCLAW_GATEWAY_TOKEN: "",
    NIX_EXECUTION_ENABLED: "0",
    THREADS_ENABLED: "0",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let output = "";
child.stdout.on("data", (data: Buffer) => {
  output = (output + data.toString()).slice(-8000);
});
child.stderr.on("data", (data: Buffer) => {
  output = (output + data.toString()).slice(-8000);
});
const exited = once(child, "exit");
try {
  const report = execFileSync(
    process.execPath,
    ["dist/reports/daily-report.mjs", setup.url.slice(5)],
    { encoding: "utf8" },
  );
  assert.match(report, /Laporan Nix/);
  assert.match(report, /Menunggu approval: 0/);
  assert.equal(report.includes(setup.secret), false);
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      ready = (await fetch(`http://127.0.0.1:${port}/healthz`)).ok;
    } catch {
      /* Startup is asynchronous. */
    }
    if (ready || child.exitCode !== null) break;
    await delay(100);
  }
  assert(ready, `Production backend did not start: ${output}`);
  assert.equal(
    (await fetch(`http://127.0.0.1:${port}/api/workspace`)).status,
    401,
  );
  const login = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://ai.nifserver.cloud",
      "X-Nix-Request": "1",
    },
    body: JSON.stringify({ email: setup.email, password: setup.secret }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  const workspace = await fetch(`http://127.0.0.1:${port}/api/workspace`, {
    headers: { Cookie: cookie.split(";")[0] },
  });
  assert.equal(workspace.status, 200);
  const data = (await workspace.json()) as {
    employees: { status: string }[];
    integration: { status: string };
  };
  assert.equal(data.employees.length, 5);
  assert(data.employees.every((employee) => employee.status === "UNKNOWN"));
  assert.equal(data.integration.status, "NOT_CONFIGURED");
  const marker = "oauth-code-must-not-appear-in-logs";
  const callback = await fetch(
    `http://127.0.0.1:${port}/api/integrations/threads/callback?code=${marker}&state=${"a".repeat(43)}`,
    { redirect: "manual" },
  );
  assert.equal(callback.status, 303);
  await delay(50);
  assert.equal(
    output.includes(marker),
    false,
    "OAuth code leaked to request logging.",
  );
  assert(output.includes('"event":"THREADS_OAUTH_FAILED"'));
  assert(output.includes('"reason":"COOKIE_MISSING"'));
  console.log(
    "Production backend smoke test passed: startup, auth, secure session, and workspace data.",
  );
} finally {
  child.kill("SIGTERM");
  await exited;
}
