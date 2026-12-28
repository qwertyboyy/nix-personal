import { z } from "zod";
import { readGatewayConfig } from "@nix/agent-integrations";
import { databasePath } from "@nix/database";
import { readThreadsConfig } from "./threads/config.ts";

const configSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PUBLIC_APP_URL: z.url().default("http://127.0.0.1:3000"),
  BACKEND_HOST: z.enum(["127.0.0.1", "::1"]).default("127.0.0.1"),
  BACKEND_PORT: z.coerce.number().int().min(1024).max(65535).default(4000),
  NIX_EXECUTION_ENABLED: z.enum(["0", "1"]).default("0"),
  NIX_TELEGRAM_SOCKET_PATH: z.string().default(""),
});

export function readConfig(environment: NodeJS.ProcessEnv = process.env) {
  const config = configSchema.parse(environment);
  const url = new URL(config.PUBLIC_APP_URL);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error(
      "PUBLIC_APP_URL must be an HTTP(S) origin without a path or credentials.",
    );
  }
  if (config.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Production requires an HTTPS PUBLIC_APP_URL.");
  }
  const threads = readThreadsConfig(environment);
  if (threads.enabled && url.protocol !== "https:")
    throw new Error("Threads OAuth requires an HTTPS PUBLIC_APP_URL.");
  return {
    ...config,
    origin: url.origin,
    secureCookies: url.protocol === "https:",
    openclaw: readGatewayConfig(environment),
    executionEnabled: config.NIX_EXECUTION_ENABLED === "1",
    databaseFilename: databasePath(environment.DATABASE_URL),
    threads,
  };
}

export type Config = ReturnType<typeof readConfig>;
