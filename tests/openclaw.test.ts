import { test } from "node:test";
import assert from "node:assert/strict";
import { createPublicKey, randomBytes, verify } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseEnv } from "node:util";
import { parse } from "dotenv";
import {
  GatewayMonitor,
  readGatewayConfig,
  validateGatewayUrl,
  type GatewayConfig,
} from "@nix/agent-integrations";
import {
  probeGateway,
  type SocketFactory,
} from "../packages/agent-integrations/src/probe.ts";
import { saveGatewayEnvironment } from "../packages/agent-integrations/src/setup.ts";
import {
  createDeviceProof,
  generateDeviceIdentity,
  loadOrCreateDeviceIdentity,
} from "../packages/agent-integrations/src/identity.ts";
import { fixture } from "./fixtures.ts";
import { createApp } from "../apps/backend/src/app.ts";
import { readConfig } from "../apps/backend/src/config.ts";

const secret = randomBytes(32).toString("base64url");
const config: GatewayConfig = {
  url: "ws://127.0.0.1:18789/",
  token: secret,
  agentId: "main",
  timeoutMs: 100,
  identityPath: path.resolve(
    ".local",
    `gateway-unit-${randomBytes(12).toString("hex")}`,
    "device.json",
  ),
};
type Frame = { id: string; method: string; params: Record<string, unknown> };
class TestSocket extends EventTarget {
  requests: Frame[] = [];
  closed = false;
  onRequest?: (frame: Frame) => void;
  send(value: string) {
    const frame = JSON.parse(value) as Frame;
    this.requests.push(frame);
    queueMicrotask(() => this.onRequest?.(frame));
  }
  receive(value: unknown) {
    this.dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify(value) }),
    );
  }
  reply(frame: Frame, payload: unknown) {
    this.receive({ type: "res", id: frame.id, ok: true, payload });
  }
  close() {
    this.closed = true;
  }
}
function socketFactory(socket: TestSocket): SocketFactory {
  return () => {
    queueMicrotask(() =>
      socket.receive({
        type: "event",
        event: "connect.challenge",
        payload: { nonce: "fixture-challenge", ts: Date.now() },
      }),
    );
    return socket as unknown as WebSocket;
  };
}
function happySocket(agentId = "main") {
  const socket = new TestSocket();
  socket.onRequest = (frame) => {
    if (frame.method === "connect")
      socket.reply(frame, {
        type: "hello-ok",
        protocol: 4,
        server: { version: "2026.10.7" },
        auth: { deviceToken: secret },
        features: { methods: ["health", "agents.list", "agent", "chat.send"] },
      });
    else if (frame.method === "health")
      socket.reply(frame, { ok: true, privateToken: secret });
    else socket.reply(frame, { agents: [{ id: agentId, workspace: secret }] });
  };
  return socket;
}

test("Gateway config permits only literal loopback WebSocket endpoints and never includes credentials in errors", () => {
  assert.equal(validateGatewayUrl("ws://127.0.0.1:18789"), config.url);
  assert.equal(validateGatewayUrl("ws://[::1]:18789"), "ws://[::1]:18789/");
  for (const value of [
    "ws://100.80.201.22:18789",
    "ws://example.test",
    "http://127.0.0.1:18789",
    `ws://${secret}@127.0.0.1:18789`,
    `ws://127.0.0.1:18789/?token=${secret}`,
    "ws://localhost:18789",
    "ws://127.0.0.1:18789/config",
  ]) {
    assert.throws(
      () => validateGatewayUrl(value),
      (error: unknown) =>
        error instanceof Error && !error.message.includes(secret),
    );
  }
  assert.throws(() => readGatewayConfig({ OPENCLAW_CHECK_TIMEOUT_MS: "0" }));
  assert.throws(() => readGatewayConfig({ OPENCLAW_AGENT_ID: "../main" }));
});

test("probe waits for challenge/hello and permits only health + agents.list without running agents or disclosing payloads", async () => {
  const socket = happySocket();
  const result = await probeGateway(config, socketFactory(socket));
  assert.equal(result.status, "CONNECTED");
  assert.equal(result.serverVersion, "2026.10.7");
  assert.equal(result.protocol, 4);
  assert.deepEqual(
    socket.requests.map((request) => request.method),
    ["connect", "health", "agents.list"],
  );
  assert.deepEqual(socket.requests[0].params.scopes, ["operator.read"]);
  assert.equal(socket.requests[0].params.minProtocol, 4);
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.equal(socket.closed, true);
  assert.equal(
    (await probeGateway(config, socketFactory(happySocket("other-agent"))))
      .status,
    "AGENT_NOT_FOUND",
  );
});

test("auth, pairing, scope and protocol failures are classified without leaking upstream messages", async () => {
  for (const [code, expected] of [
    ["AUTH_TOKEN_MISMATCH", "AUTH_FAILED"],
    ["PAIRING_REQUIRED", "PAIRING_REQUIRED"],
    ["MISSING_SCOPE", "READ_ACCESS_DENIED"],
    ["PROTOCOL_MISMATCH", "UNSUPPORTED_PROTOCOL"],
  ]) {
    const socket = new TestSocket();
    socket.onRequest = (frame) =>
      socket.receive({
        type: "res",
        id: frame.id,
        ok: false,
        error: {
          code,
          message: `${code}: ${secret}`,
          details: { token: secret },
        },
      });
    const result = await probeGateway(config, socketFactory(socket));
    assert.equal(result.status, expected);
    assert.equal(JSON.stringify(result).includes(secret), false);
    assert.equal(socket.requests.length, 1);
    assert.equal(socket.closed, true);
  }
});

test("probe refuses malformed/incomplete replies, stale request IDs, unhealthy responses and timeout", async () => {
  for (const payload of [
    { type: "hello-ok", protocol: 3 },
    { type: "hello-ok", protocol: 4, features: { methods: [] } },
  ]) {
    const socket = new TestSocket();
    socket.onRequest = (frame) => socket.reply(frame, payload);
    assert.equal(
      (await probeGateway(config, socketFactory(socket))).status,
      "UNSUPPORTED_PROTOCOL",
    );
  }
  const socket = happySocket();
  socket.onRequest = (frame) =>
    socket.receive({
      type: "res",
      id: `${frame.id}-wrong`,
      ok: true,
      payload: {},
    });
  assert.equal(
    (await probeGateway(config, socketFactory(socket))).status,
    "UNREACHABLE",
  );
  const malformed = new TestSocket();
  malformed.onRequest = () =>
    malformed.dispatchEvent(new MessageEvent("message", { data: "not-json" }));
  assert.equal(
    (await probeGateway(config, socketFactory(malformed))).status,
    "ERROR",
  );
  const unhealthy = happySocket();
  const original = unhealthy.onRequest!;
  unhealthy.onRequest = (frame) =>
    frame.method === "health"
      ? unhealthy.reply(frame, { ok: false })
      : original(frame);
  assert.equal(
    (await probeGateway(config, socketFactory(unhealthy))).status,
    "ERROR",
  );
  assert.equal(
    unhealthy.requests.some((frame) => frame.method === "agents.list"),
    false,
  );
  const aborted = new AbortController();
  const pending = probeGateway(
    config,
    socketFactory(new TestSocket()),
    aborted.signal,
  );
  aborted.abort();
  assert.equal((await pending).status, "UNREACHABLE");
});

test("monitor never probes without token, shares concurrent checks, expires evidence and closes in-flight work", async () => {
  let calls = 0;
  let now = Date.now();
  const empty = new GatewayMonitor(
    { ...config, token: undefined },
    async () => {
      calls++;
      return { status: "CONNECTED" };
    },
  );
  assert.equal((await empty.check()).status, "NOT_CONFIGURED");
  assert.equal(calls, 0);
  const monitor = new GatewayMonitor(
    config,
    async () => {
      calls++;
      return { status: "CONNECTED", serverVersion: "2026.10.7" };
    },
    () => now,
  );
  const first = monitor.check();
  assert.equal(monitor.status().status, "CHECKING");
  assert.equal(monitor.check(), first);
  assert.equal((await first).status, "CONNECTED");
  await monitor.check();
  assert.equal(calls, 1);
  now += 60001;
  assert.equal(monitor.status().status, "STALE");
  await monitor.check();
  assert.equal(calls, 2);
  assert.equal(monitor.status().executionEnabled, false);
  monitor.close();
  const closing = new GatewayMonitor(
    config,
    (_config, signal) =>
      new Promise((resolve) => {
        if (signal?.aborted) return resolve({ status: "UNREACHABLE" });
        signal?.addEventListener("abort", () =>
          resolve({ status: "UNREACHABLE" }),
        );
      }),
  );
  const check = closing.check();
  await Promise.resolve();
  closing.close();
  assert.equal((await check).status, "UNREACHABLE");
});

test("setup backs up existing environment, preserves unrelated values and keeps Node/dotenv decoding consistent", async () => {
  await mkdir(path.resolve(".local"), { recursive: true });
  const directory = await mkdtemp(path.resolve(".local", "gateway-setup-"));
  const filename = path.join(directory, ".env");
  const prior =
    'DATABASE_URL=file:./data/nix.db\nPUBLIC_APP_URL=http://127.0.0.1:3000\nCUSTOM_VALUE="unchanged value"\nOPENCLAW_AGENT_ID=previous\n';
  await writeFile(filename, prior);
  const saved = await saveGatewayEnvironment(directory, config);
  assert.ok(saved.backup);
  assert.equal(await readFile(saved.backup!, "utf8"), prior);
  const text = await readFile(filename, "utf8");
  assert.equal(text.startsWith(prior), true);
  for (const decoded of [parseEnv(text), parse(text)]) {
    assert.equal(decoded.CUSTOM_VALUE, "unchanged value");
    assert.equal(decoded.OPENCLAW_AGENT_ID, "main");
    assert.ok(decoded.OPENCLAW_GATEWAY_TOKEN === secret);
  }
  await saveGatewayEnvironment(directory, { ...config, agentId: "research" });
  assert.equal(
    (await readdir(path.join(directory, "data", "config-backups"))).length,
    2,
  );
  assert.equal(
    parseEnv(await readFile(filename, "utf8")).OPENCLAW_AGENT_ID,
    "research",
  );
});

test("device identity is stable across concurrent checks and does not replace a damaged key", async () => {
  const directory = await mkdtemp(path.resolve(".local", "gateway-identity-"));
  const filename = path.join(directory, "device.json");
  const identities = await Promise.all(
    Array.from({ length: 5 }, () => loadOrCreateDeviceIdentity(filename)),
  );
  assert.ok(identities.every((identity) => identity.id === identities[0].id));
  assert.equal(identities[0].publicKey.length, 43);
  assert.equal((await readdir(directory)).length, 1);
  await writeFile(filename, "damaged identity");
  await assert.rejects(() => loadOrCreateDeviceIdentity(filename));
  assert.equal(await readFile(filename, "utf8"), "damaged identity");
  let connections = 0;
  const result = await probeGateway(
    { ...config, identityPath: filename },
    () => {
      connections++;
      return happySocket() as unknown as WebSocket;
    },
  );
  assert.equal(result.status, "IDENTITY_ERROR");
  assert.equal(connections, 0);
});

test("device proof binds server challenge, scope, token and client metadata to Ed25519 identity", () => {
  const identity = generateDeviceIdentity();
  const input = {
    clientId: "gateway-client",
    clientMode: "backend",
    platform: "win32",
    scopes: ["operator.read"],
    token: secret,
    nonce: "challenge-a",
    signedAt: 123456,
  };
  const proof = createDeviceProof(identity, input);
  const key = createPublicKey({
    key: Buffer.concat([
      Buffer.from("302a300506032b6570032100", "hex"),
      Buffer.from(proof.publicKey, "base64url"),
    ]),
    format: "der",
    type: "spki",
  });
  const canonical = `v3|${proof.id}|gateway-client|backend|operator|operator.read|123456|${secret}|challenge-a|win32|`;
  const signature = Buffer.from(proof.signature, "base64url");
  assert.ok(verify(null, Buffer.from(canonical), key, signature));
  for (const changed of [
    canonical.replace("challenge-a", "challenge-b"),
    canonical.replace("operator.read", "operator.admin"),
    canonical.replace(secret, "other-secret"),
    canonical.replace("123456", "123457"),
    canonical.replace("backend", "cli"),
  ])
    assert.equal(verify(null, Buffer.from(changed), key, signature), false);
  assert.equal(JSON.stringify(proof).includes("PRIVATE KEY"), false);
  assert.equal(JSON.stringify(proof).includes(secret), false);
});

test("signed client avoids the device-less scope clearing regression and exposes only public pairing details", async () => {
  const directory = await mkdtemp(path.resolve(".local", "gateway-signed-"));
  const identityPath = path.join(directory, "device.json");
  const socket = happySocket();
  const original = socket.onRequest!;
  const challengeTime = 123456789;
  socket.onRequest = (frame) => {
    if (frame.method === "connect") {
      const device = frame.params.device as
        | {
            id: string;
            publicKey: string;
            signedAt: number;
            nonce: string;
            signature: string;
          }
        | undefined;
      if (!device) {
        socket.receive({
          type: "res",
          id: frame.id,
          ok: false,
          error: { code: "FORBIDDEN", message: "missing scope: operator.read" },
        });
        return;
      }
      assert.equal(device.signedAt, challengeTime);
      assert.equal(device.nonce, "signed-challenge");
      const key = createPublicKey({
        key: Buffer.concat([
          Buffer.from("302a300506032b6570032100", "hex"),
          Buffer.from(device.publicKey, "base64url"),
        ]),
        format: "der",
        type: "spki",
      });
      const client = frame.params.client as {
        id: string;
        mode: string;
        platform: string;
      };
      assert.equal(client.id, "gateway-client");
      assert.equal(client.mode, "backend");
      const payload = `v3|${device.id}|${client.id}|${client.mode}|operator|operator.read|${challengeTime}|${secret}|signed-challenge|${client.platform}|`;
      assert.ok(
        verify(
          null,
          Buffer.from(payload),
          key,
          Buffer.from(device.signature, "base64url"),
        ),
      );
    }
    original(frame);
  };
  const result = await probeGateway({ ...config, identityPath }, () => {
    queueMicrotask(() =>
      socket.receive({
        type: "event",
        event: "connect.challenge",
        payload: { nonce: "signed-challenge", ts: challengeTime },
      }),
    );
    return socket as unknown as WebSocket;
  });
  assert.equal(result.status, "CONNECTED");
  assert.ok(result.deviceId);
  assert.equal(JSON.stringify(result).includes("PRIVATE KEY"), false);
  const pending = new TestSocket();
  pending.onRequest = (frame) =>
    pending.receive({
      type: "res",
      id: frame.id,
      ok: false,
      error: {
        code: "NOT_PAIRED",
        details: {
          code: "PAIRING_REQUIRED",
          requestId: "12345678-1234-4321-9876-123456789abc",
          privateKey: secret,
        },
      },
    });
  const pairing = await probeGateway(
    { ...config, identityPath },
    socketFactory(pending),
  );
  assert.equal(pairing.status, "PAIRING_REQUIRED");
  assert.equal(pairing.deviceId, result.deviceId);
  assert.equal(pairing.failedMethod, "connect");
  assert.equal(
    pairing.pairingRequestId,
    "12345678-1234-4321-9876-123456789abc",
  );
  assert.equal(JSON.stringify(pairing).includes(secret), false);
});

test("Gateway API requires owner + CSRF, redacts tokens and never changes employee/task state", async () => {
  const setup = await fixture("gateway-api");
  const monitor = new GatewayMonitor(config, async () =>
    probeGateway(config, socketFactory(happySocket())),
  );
  const origin = "http://127.0.0.1:3000";
  const app = await createApp(
    setup.database,
    readConfig({ PUBLIC_APP_URL: origin, NODE_ENV: "test" }),
    false,
    monitor,
  );
  try {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin, "x-nix-request": "1" },
      payload: { email: setup.email, password: setup.secret },
    });
    const cookie = login.headers["set-cookie"]!.toString().split(";")[0];
    assert.equal(
      (await app.inject({ method: "GET", url: "/api/integrations/openclaw" }))
        .statusCode,
      401,
    );
    assert.equal(
      (
        await app.inject({
          method: "POST",
          url: "/api/integrations/openclaw/check",
          headers: { cookie },
          payload: {},
        })
      ).statusCode,
      403,
    );
    const untrustedTarget = await app.inject({
      method: "POST",
      url: "/api/integrations/openclaw/check",
      headers: { cookie, origin, "x-nix-request": "1" },
      payload: { url: "ws://example.test", token: "browser-provided-value" },
    });
    assert.equal(untrustedTarget.statusCode, 400);
    assert.equal(monitor.status().status, "UNVERIFIED");
    const response = await app.inject({
      method: "POST",
      url: "/api/integrations/openclaw/check",
      headers: { cookie, origin, "x-nix-request": "1" },
      payload: {},
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().integration.status, "CONNECTED");
    assert.equal(response.body.includes(secret), false);
    assert.equal(response.json().integration.executionEnabled, false);
    assert.equal(await setup.database.task.count(), 0);
    assert.ok(
      (await setup.database.agent.findMany()).every(
        (agent) => agent.status === "UNKNOWN",
      ),
    );
    assert.equal(
      (
        await app.inject({
          method: "GET",
          url: "/api/workspace",
          headers: { cookie },
        })
      ).json().integration.status,
      "CONNECTED",
    );
  } finally {
    await app.close();
    await setup.database.$disconnect();
  }
});
