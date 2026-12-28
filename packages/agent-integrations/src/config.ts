import path from "node:path";

export type GatewayConfig = {
  url: string;
  agentId: string;
  token?: string;
  timeoutMs: number;
  identityPath: string;
};

export function validateGatewayUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      "OPENCLAW_GATEWAY_URL harus berupa URL WebSocket loopback.",
    );
  }
  if (
    !["ws:", "wss:"].includes(url.protocol) ||
    !["127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error(
      "OPENCLAW_GATEWAY_URL harus ws/wss ke 127.0.0.1 atau [::1], tanpa credential, path, atau query. Gunakan SSH tunnel untuk NIFSERVER.",
    );
  }
  return url.href;
}

export function readGatewayConfig(
  environment: NodeJS.ProcessEnv = process.env,
): GatewayConfig {
  const url = validateGatewayUrl(
    environment.OPENCLAW_GATEWAY_URL ?? "ws://127.0.0.1:18789",
  );
  const agentId = environment.OPENCLAW_AGENT_ID ?? "main";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(agentId))
    throw new Error("OPENCLAW_AGENT_ID tidak valid.");
  const token = environment.OPENCLAW_GATEWAY_TOKEN?.trim() || undefined;
  if (token && (token.length > 4096 || /[\r\n\0]/.test(token)))
    throw new Error(
      "OPENCLAW_GATEWAY_TOKEN tidak valid; masukkan ulang melalui setup lokal.",
    );
  const timeoutMs = Number(environment.OPENCLAW_CHECK_TIMEOUT_MS ?? 15000);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000)
    throw new Error("OPENCLAW_CHECK_TIMEOUT_MS harus 100–30000.");
  const identityPath = path.resolve(
    environment.OPENCLAW_DEVICE_IDENTITY_PATH ??
      "data/openclaw/device-identity.json",
  );
  return { url, agentId, token, timeoutMs, identityPath };
}
