import { randomUUID } from "node:crypto";
import type { GatewayConfig } from "./config.ts";
import {
  createDeviceProof,
  loadOrCreateDeviceIdentity,
  type DeviceIdentity,
} from "./identity.ts";

export type ProbeState =
  | "CONNECTED"
  | "UNREACHABLE"
  | "AUTH_FAILED"
  | "PAIRING_REQUIRED"
  | "UNSUPPORTED_PROTOCOL"
  | "READ_ACCESS_DENIED"
  | "AGENT_NOT_FOUND"
  | "IDENTITY_ERROR"
  | "ERROR";
export type ProbeResult = {
  status: ProbeState;
  serverVersion?: string;
  protocol?: number;
  deviceId?: string;
  pairingRequestId?: string;
  failedMethod?: "connect" | "health" | "agents.list";
};
export type SocketFactory = (url: string) => WebSocket;
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
function errorState(value: unknown): ProbeState {
  if (!object(value)) return "ERROR";
  const details = object(value.details) ? value.details : {};
  const code =
    `${String(value.code ?? "")} ${String(details.code ?? "")} ${String(value.message ?? "")}`.toUpperCase();
  if (/PAIRING|NOT_PAIRED|DEVICE_IDENTITY|DEVICE_AUTH_REQUIRED/.test(code))
    return "PAIRING_REQUIRED";
  if (/PROTOCOL/.test(code)) return "UNSUPPORTED_PROTOCOL";
  if (/SCOPE|FORBIDDEN|PERMISSION|READ_ACCESS/.test(code))
    return "READ_ACCESS_DENIED";
  if (/AUTH|TOKEN|UNAUTHORIZED/.test(code)) return "AUTH_FAILED";
  return "ERROR";
}

// Bounded read-only probe. Protocol contract pinned to OpenClaw v2026.10.7.
export async function probeGateway(
  config: GatewayConfig,
  factory: SocketFactory = (url) => new WebSocket(url),
  signal?: AbortSignal,
): Promise<ProbeResult> {
  let identity: DeviceIdentity | undefined;
  if (config.token && !signal?.aborted) {
    try {
      identity = await loadOrCreateDeviceIdentity(config.identityPath);
    } catch {
      return { status: "IDENTITY_ERROR" };
    }
  }
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ status: "UNREACHABLE" });
      return;
    }
    let socket: WebSocket;
    try {
      socket = factory(config.url);
    } catch {
      resolve({ status: "UNREACHABLE" });
      return;
    }
    let settled = false;
    let stage: "challenge" | "connect" | "health" | "agents.list" = "challenge";
    let requestId = "";
    let version: string | undefined;
    let protocol: number | undefined;
    let pairingRequestId: string | undefined;
    let failedMethod: ProbeResult["failedMethod"];
    const finish = (status: ProbeState) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      socket.removeEventListener("message", message);
      socket.removeEventListener("close", closed);
      try {
        socket.close();
      } catch {
        /* A failed/connecting socket may reject close. */
      }
      resolve({
        status,
        ...(version ? { serverVersion: version } : {}),
        ...(protocol ? { protocol } : {}),
        ...(identity ? { deviceId: identity.id } : {}),
        ...(pairingRequestId ? { pairingRequestId } : {}),
        ...(failedMethod ? { failedMethod } : {}),
      });
    };
    const abort = () => finish("UNREACHABLE");
    const timer = setTimeout(() => finish("UNREACHABLE"), config.timeoutMs);
    const send = (
      method: "connect" | "health" | "agents.list",
      params: unknown,
    ) => {
      stage = method;
      requestId = randomUUID();
      socket.send(
        JSON.stringify({ type: "req", id: requestId, method, params }),
      );
    };
    const closed = () => finish("UNREACHABLE");
    const message = (event: MessageEvent) => {
      if (settled) return;
      try {
        if (
          typeof event.data !== "string" ||
          Buffer.byteLength(event.data) > 1024 * 1024
        ) {
          finish("ERROR");
          return;
        }
        const frame: unknown = JSON.parse(event.data);
        if (!object(frame)) {
          finish("ERROR");
          return;
        }
        if (frame.type === "event") {
          if (frame.event !== "connect.challenge" || stage !== "challenge")
            return;
          const payload = frame.payload;
          if (
            !object(payload) ||
            typeof payload.nonce !== "string" ||
            !payload.nonce ||
            !Number.isSafeInteger(payload.ts) ||
            Number(payload.ts) < 0
          ) {
            finish("UNSUPPORTED_PROTOCOL");
            return;
          }
          const client = {
            id: "gateway-client",
            displayName: "Nix workspace",
            version: "0.1.0",
            platform: process.platform,
            mode: "backend",
          };
          const scopes = ["operator.read"];
          send("connect", {
            minProtocol: 4,
            maxProtocol: 4,
            client,
            role: "operator",
            scopes,
            caps: [],
            auth: { token: config.token },
            ...(identity
              ? {
                  device: createDeviceProof(identity, {
                    clientId: client.id,
                    clientMode: client.mode,
                    platform: client.platform,
                    scopes,
                    token: config.token,
                    nonce: payload.nonce,
                    signedAt: Number(payload.ts),
                  }),
                }
              : {}),
          });
          return;
        }
        if (
          frame.type !== "res" ||
          frame.id !== requestId ||
          stage === "challenge"
        )
          return;
        if (frame.ok !== true) {
          failedMethod = stage;
          const status = errorState(frame.error);
          if (
            status === "PAIRING_REQUIRED" &&
            object(frame.error) &&
            object(frame.error.details)
          ) {
            const id = frame.error.details.requestId;
            if (
              typeof id === "string" &&
              /^[a-zA-Z0-9][a-zA-Z0-9-]{0,127}$/.test(id) &&
              !id.includes(config.token ?? "\0")
            )
              pairingRequestId = id;
          }
          finish(status);
          return;
        }
        const payload = frame.payload;
        if (!object(payload)) {
          finish("ERROR");
          return;
        }
        if (stage === "connect") {
          if (payload.type !== "hello-ok" || payload.protocol !== 4) {
            finish("UNSUPPORTED_PROTOCOL");
            return;
          }
          protocol = 4;
          if (
            object(payload.server) &&
            typeof payload.server.version === "string" &&
            /^[a-zA-Z0-9][a-zA-Z0-9._+() -]{0,79}$/.test(
              payload.server.version,
            ) &&
            !payload.server.version.includes(config.token ?? "\0")
          )
            version = payload.server.version;
          const features = payload.features;
          if (
            !object(features) ||
            !Array.isArray(features.methods) ||
            !["health", "agents.list"].every((method) =>
              (features.methods as unknown[]).includes(method),
            )
          ) {
            finish("UNSUPPORTED_PROTOCOL");
            return;
          }
          send("health", {});
        } else if (stage === "health") {
          if (payload.ok !== true) {
            finish("ERROR");
            return;
          }
          send("agents.list", {});
        } else {
          if (
            !Array.isArray(payload.agents) ||
            !payload.agents.every(
              (agent) => object(agent) && typeof agent.id === "string",
            )
          ) {
            finish("ERROR");
            return;
          }
          finish(
            payload.agents.some(
              (agent: { id: string }) => agent.id === config.agentId,
            )
              ? "CONNECTED"
              : "AGENT_NOT_FOUND",
          );
        }
      } catch {
        finish("ERROR");
      }
    };
    signal?.addEventListener("abort", abort, { once: true });
    socket.addEventListener("message", message);
    socket.addEventListener("error", () => finish("UNREACHABLE"));
    socket.addEventListener("close", closed);
  });
}
