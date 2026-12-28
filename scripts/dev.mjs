import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { loadEnvFile } from "node:process";
import { existsSync } from "node:fs";

if (existsSync(".env")) loadEnvFile(".env");
const dashboardPort = Number(process.env.PORT ?? 3000);
const backendPort = Number(process.env.BACKEND_PORT ?? 4000);
if (dashboardPort === backendPort)
  throw new Error("Dashboard and backend need separate ports.");
for (const port of [dashboardPort, backendPort]) {
  await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", () =>
      reject(
        new Error(
          `Port ${port} is already in use. No existing process was stopped.`,
        ),
      ),
    );
    probe.listen(port, "127.0.0.1", () => probe.close(resolve));
  });
}

const children = [
  spawn(
    process.execPath,
    ["--import", "tsx", "--watch", "apps/backend/src/server.ts"],
    { stdio: "inherit", env: process.env },
  ),
  spawn(
    process.execPath,
    [
      "../../node_modules/next/dist/bin/next",
      "dev",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(dashboardPort),
    ],
    { cwd: "apps/dashboard", stdio: "inherit", env: process.env },
  ),
];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (process.platform === "win32" && child.pid) {
      const cleanup = spawn(
        "taskkill.exe",
        ["/PID", String(child.pid), "/T", "/F"],
        {
          windowsHide: true,
          stdio: "ignore",
        },
      );
      cleanup.on("error", () => child.kill("SIGTERM"));
    } else child.kill("SIGTERM");
  }
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
for (const child of children) {
  child.on("error", (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on("exit", (code) => {
    if (!stopping) stop(code ?? 1);
  });
}
