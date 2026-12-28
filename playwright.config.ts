import { defineConfig } from "@playwright/test";
import { randomBytes } from "node:crypto";

process.env.NIX_E2E_PASSWORD ??= randomBytes(24).toString("base64url");
process.env.NIX_E2E_SESSION_TOKEN ??= randomBytes(32).toString("base64url");
export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  expect: { timeout: 15000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
  webServer: [
    {
      command: "node --import tsx scripts/e2e-backend.ts",
      url: "http://127.0.0.1:4100/healthz",
      reuseExistingServer: false,
      timeout: 30000,
      env: {
        PUBLIC_APP_URL: "http://127.0.0.1:3100",
        BACKEND_PORT: "4100",
        NODE_ENV: "test",
      },
    },
    {
      command:
        "node node_modules/next/dist/bin/next dev apps/dashboard --hostname 127.0.0.1 --port 3100",
      url: "http://127.0.0.1:3100/login",
      reuseExistingServer: false,
      timeout: 120000,
      env: {
        BACKEND_INTERNAL_URL: "http://127.0.0.1:4100",
        NIX_E2E: "1",
        NODE_ENV: "development",
      },
    },
  ],
});
