import { randomUUID } from "node:crypto";
import type { GatewayConfig } from "./config.ts";
import { createDeviceProof, loadOrCreateDeviceIdentity } from "./identity.ts";
import type { SocketFactory } from "./probe.ts";

const methods = new Set([
  "cron.status",
  "cron.list",
  "cron.get",
  "cron.add",
  "cron.update",
  "cron.runs",
  "cron.history",
  "conversations.list",
]);
export class GatewayRpcError extends Error {
  constructor(
    public code: string,
    public pairingRequestId?: string,
  ) {
    super(
      `Gateway ${code}. Periksa koneksi dan grant perangkat Nix; credential tidak dicetak.`,
    );
    this.name = "GatewayRpcError";
  }
}
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
export interface AutomationRpc {
  call(method: string, params: unknown): Promise<unknown>;
  close(): void;
}

/** Protocol 4 connection. Only the automation RPC surface is reachable. */
export class GatewayRpcClient implements AutomationRpc {
  private socket?: WebSocket;
  private connecting?: Promise<void>;
  private ready = false;
  private stopped = false;
  private available = new Set<string>();
  private pending = new Map<
    string,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  constructor(
    private config: GatewayConfig,
    private admin = false,
    private factory: SocketFactory = (url) => new WebSocket(url),
  ) {}

  private reset(code = "UNREACHABLE") {
    this.ready = false;
    for (const request of this.pending.values()) {
      clearTimeout(request.timer);
      request.reject(new GatewayRpcError(code));
    }
    this.pending.clear();
  }
  private connect(): Promise<void> {
    if (this.stopped || !this.config.token)
      return Promise.reject(new GatewayRpcError("NOT_CONFIGURED"));
    if (this.ready) return Promise.resolve();
    if (this.connecting) return this.connecting;
    this.connecting = this.open().finally(() => {
      this.connecting = undefined;
    });
    return this.connecting;
  }
  private async open() {
    const identity = await loadOrCreateDeviceIdentity(
      this.config.identityPath,
    ).catch(() => {
      throw new GatewayRpcError("IDENTITY_ERROR");
    });
    if (this.stopped) throw new GatewayRpcError("CLOSED");
    let socket: WebSocket;
    try {
      socket = this.factory(this.config.url);
    } catch {
      throw new GatewayRpcError("UNREACHABLE");
    }
    this.socket = socket;
    await new Promise<void>((resolve, reject) => {
      let helloId: string | undefined;
      let complete = false;
      const timer = setTimeout(
        () => finish(new GatewayRpcError("UNREACHABLE")),
        this.config.timeoutMs,
      );
      const finish = (error?: Error) => {
        if (complete) return;
        complete = true;
        clearTimeout(timer);
        if (error) {
          this.reset();
          socket.close();
          reject(error);
        } else {
          this.ready = true;
          resolve();
        }
      };
      socket.addEventListener("message", (event: MessageEvent) => {
        if (this.socket !== socket) return;
        try {
          if (
            typeof event.data !== "string" ||
            Buffer.byteLength(event.data) > 2 * 1024 * 1024
          )
            throw new Error();
          const frame: unknown = JSON.parse(event.data);
          if (!record(frame)) throw new Error();
          if (
            frame.type === "event" &&
            frame.event === "connect.challenge" &&
            !helloId &&
            !complete
          ) {
            const challenge = frame.payload;
            if (
              !record(challenge) ||
              typeof challenge.nonce !== "string" ||
              !challenge.nonce ||
              !Number.isSafeInteger(challenge.ts)
            )
              throw new Error();
            const scopes = this.admin
              ? ["operator.read", "operator.admin"]
              : ["operator.read"];
            helloId = randomUUID();
            socket.send(
              JSON.stringify({
                type: "req",
                id: helloId,
                method: "connect",
                params: {
                  minProtocol: 4,
                  maxProtocol: 4,
                  client: {
                    id: "gateway-client",
                    displayName: "Nix automation",
                    version: "0.2.0",
                    platform: process.platform,
                    mode: "backend",
                  },
                  role: "operator",
                  scopes,
                  caps: [],
                  auth: { token: this.config.token },
                  device: createDeviceProof(identity, {
                    clientId: "gateway-client",
                    clientMode: "backend",
                    platform: process.platform,
                    scopes,
                    token: this.config.token!,
                    nonce: challenge.nonce,
                    signedAt: Number(challenge.ts),
                  }),
                },
              }),
            );
          } else if (frame.type === "res" && typeof frame.id === "string") {
            if (frame.id === helloId && !complete) {
              if (frame.ok !== true) {
                finish(this.failure(frame.error));
                return;
              }
              const hello = frame.payload;
              if (
                !record(hello) ||
                hello.type !== "hello-ok" ||
                hello.protocol !== 4 ||
                !record(hello.features) ||
                !Array.isArray(hello.features.methods)
              )
                throw new Error();
              this.available = new Set(
                hello.features.methods.filter(
                  (v): v is string => typeof v === "string",
                ),
              );
              finish();
            } else {
              const request = this.pending.get(frame.id);
              if (!request) return;
              clearTimeout(request.timer);
              this.pending.delete(frame.id);
              if (frame.ok === true) request.resolve(frame.payload);
              else request.reject(this.failure(frame.error));
            }
          }
        } catch {
          if (!complete) finish(new GatewayRpcError("UNSUPPORTED_PROTOCOL"));
          else {
            this.reset("INVALID_RESPONSE");
            socket.close();
          }
        }
      });
      socket.addEventListener("error", () => {
        if (this.socket !== socket) return;
        if (!complete) finish(new GatewayRpcError("UNREACHABLE"));
        else this.reset();
      });
      socket.addEventListener("close", () => {
        if (this.socket !== socket) return;
        if (!complete) finish(new GatewayRpcError("UNREACHABLE"));
        else this.reset();
      });
    });
  }
  private failure(value: unknown) {
    const details = record(value) && record(value.details) ? value.details : {};
    const code =
      record(value) &&
      typeof value.code === "string" &&
      /^[A-Z_0-9]{1,50}$/.test(value.code) &&
      !value.code.includes(this.config.token ?? "\0")
        ? value.code
        : "REQUEST_DENIED";
    const requestId =
      typeof details.requestId === "string" &&
      /^[a-zA-Z0-9-]{1,128}$/.test(details.requestId) &&
      !details.requestId.includes(this.config.token ?? "\0")
        ? details.requestId
        : undefined;
    return new GatewayRpcError(
      requestId ? "PAIRING_REQUIRED" : code,
      requestId,
    );
  }
  async call(method: string, params: unknown) {
    if (
      !methods.has(method) ||
      (!this.admin &&
        ["cron.add", "cron.update", "conversations.list"].includes(method))
    )
      throw new GatewayRpcError("METHOD_FORBIDDEN");
    await this.connect();
    if (!this.available.has(method))
      throw new GatewayRpcError("UNSUPPORTED_METHOD");
    return new Promise<unknown>((resolve, reject) => {
      const id = randomUUID();
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new GatewayRpcError("TIMEOUT"));
      }, this.config.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.socket!.send(JSON.stringify({ type: "req", id, method, params }));
      } catch {
        this.reset();
      }
    });
  }
  close() {
    this.stopped = true;
    this.reset("CLOSED");
    this.socket?.close();
  }
}
