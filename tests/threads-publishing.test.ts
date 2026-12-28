import { before, beforeEach, afterEach, after, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { fixture } from "./fixtures.ts";
import { readConfig } from "../apps/backend/src/config.ts";
import { createApp } from "../apps/backend/src/app.ts";
import { AutomationService } from "../apps/backend/src/automation/service.ts";
import { ThreadsService } from "../apps/backend/src/threads/service.ts";
import { ThreadsApi } from "../apps/backend/src/threads/client.ts";
import { encryptToken } from "../apps/backend/src/threads/crypto.ts";
import {
  generatedThreadsText,
  ThreadsPublisher,
} from "../apps/backend/src/threads/publisher.ts";
import type { AutomationRpc } from "@nix/agent-integrations";
import {
  SESSION_COOKIE,
  newSessionToken,
  tokenHash,
} from "../apps/backend/src/auth.ts";

class ManualAutomation extends AutomationService {
  override start() {}
  override wake() {}
}
class ManualPublisher extends ThreadsPublisher {
  override start() {}
  override wake() {}
}
let setup: Awaited<ReturnType<typeof fixture>>;
let app: Awaited<ReturnType<typeof createApp>>;
let publisher: ManualPublisher;
let threads: ThreadsService;
let ownerId: string;
let generation: string;
let headers: Record<string, string>;
let clock: number;
let publishLost: boolean;
let publishDenied: boolean;
let containerStatus: string;
let quota: number;
let onCreate: (() => Promise<void>) | undefined;
let calls: { url: URL; body: URLSearchParams; method: string }[];
const origin = "https://publishing.example.test";
const token = randomBytes(40).toString("base64url");
const key = randomBytes(32).toString("hex");
const secret = randomBytes(24).toString("hex");
let config: ReturnType<typeof readConfig>;
const transport: typeof fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  const body = new URLSearchParams(init.body as string | undefined);
  const method = init.method ?? "GET";
  calls.push({ url, body, method });
  assert.equal(url.origin, "https://graph.threads.com");
  if (method === "POST") {
    assert.equal(url.search, "");
    assert.equal(body.get("access_token"), token);
  } else assert.equal(url.searchParams.get("access_token"), token);
  if (url.pathname === "/me/threads_publishing_limit")
    return Response.json({
      data: [{ quota_usage: quota, config: { quota_total: 250 } }],
    });
  if (url.pathname === "/me/threads") {
    assert.equal(body.get("media_type"), "TEXT");
    assert.equal(body.get("auto_publish_text"), null);
    await onCreate?.();
    return Response.json({ id: "11111" });
  }
  if (url.pathname === "/11111")
    return Response.json({ status: containerStatus });
  if (url.pathname === "/me/threads_publish") {
    assert.equal(body.get("creation_id"), "11111");
    if (publishDenied)
      return Response.json(
        {
          error: {
            code: 200,
            error_subcode: 123,
            message: `${token} ${secret}`,
            access_token: token,
          },
        },
        { status: 400 },
      );
    if (publishLost)
      throw new Error(`URL ${url}?access_token=${token}&secret=${secret}`);
    return Response.json({ id: "22222" });
  }
  if (url.pathname === "/22222")
    return Response.json({
      permalink: "https://www.threads.com/@fixture_writer/post/fixture",
    });
  throw new Error("Unexpected publishing fixture request");
};
before(async () => {
  setup = await fixture("threads-publishing");
  ownerId = (
    await setup.database.user.findUniqueOrThrow({
      where: { email: setup.email },
    })
  ).id;
  config = readConfig({
    NODE_ENV: "test",
    PUBLIC_APP_URL: origin,
    NIX_EXECUTION_ENABLED: "1",
    DATABASE_URL: setup.url,
    THREADS_ENABLED: "1",
    THREADS_APP_ID: "1234567890",
    THREADS_APP_SECRET: secret,
    THREADS_TOKEN_ENCRYPTION_KEY: key,
  });
});
beforeEach(async () => {
  await setup.database.activityLog.deleteMany();
  await setup.database.taskEvent.deleteMany();
  await setup.database.task.deleteMany();
  await setup.database.threadsAccount.deleteMany();
  clock = Date.now();
  calls = [];
  publishLost = false;
  publishDenied = false;
  containerStatus = "FINISHED";
  quota = 0;
  onCreate = undefined;
  generation = randomUUID();
  await setup.database.threadsAccount.create({
    data: {
      userId: ownerId,
      generation,
      threadsUserId: "9988776655",
      username: "fixture_writer",
      encryptedToken: encryptToken(token, key, ownerId),
      grantedScopes: JSON.stringify([
        "threads_basic",
        "threads_content_publish",
      ]),
      tokenIssuedAt: new Date(),
      expiresAt: new Date(Date.now() + 5184000000),
      verifiedAt: new Date(),
    },
  });
  threads = new ThreadsService(
    setup.database,
    config,
    new ThreadsApi(config.threads, transport),
  );
  publisher = new ManualPublisher(
    setup.database,
    threads,
    threads.client,
    () => {},
    () => clock,
  );
  const automation = new ManualAutomation(setup.database, config);
  app = await createApp(
    setup.database,
    config,
    false,
    undefined,
    automation,
    threads,
    publisher,
  );
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    headers: { origin, "x-nix-request": "1" },
    payload: { email: setup.email, password: setup.secret },
  });
  headers = {
    origin,
    "x-nix-request": "1",
    cookie: login.cookies.map((v) => `${v.name}=${v.value}`).join("; "),
  };
});
afterEach(async () => {
  await app.close();
});
after(async () => {
  await setup.database.$disconnect();
});
const request = (extra: Record<string, unknown> = {}) =>
  app.inject({
    method: "POST",
    url: "/api/tasks",
    headers,
    payload: {
      clientRequestId: randomUUID(),
      title: "Buat satu posting tentang website",
      description: "Buat satu posting Threads untuk bisnis saya.",
      assignedAgentId: "content-creator",
      publishToThreads: { connectionVersion: generation },
      ...extra,
    },
  });
async function pending(
  result = JSON.stringify({
    text: "Website membantu pelanggan mengenal bisnis kita.",
  }),
) {
  const response = await request();
  assert.equal(response.statusCode, 201, response.body);
  const taskId = response.json().task.id as string;
  await setup.database.task.update({
    where: { id: taskId },
    data: { executionState: "SUCCEEDED", status: "IN_PROGRESS", result },
  });
  return taskId;
}
const row = (taskId: string) =>
  setup.database.threadsPublication.findUniqueOrThrow({ where: { taskId } });
const publishes = () =>
  calls.filter((v) => v.url.pathname === "/me/threads_publish");

test("direct publication is explicit, owner-bound, account-version-bound and idempotent", async () => {
  const id = randomUUID();
  const first = await request({ clientRequestId: id });
  assert.equal(first.statusCode, 201, first.body);
  assert.equal(
    (await request({ clientRequestId: id })).json().task.id,
    first.json().task.id,
  );
  assert.equal(await setup.database.threadsPublication.count(), 1);
  assert.equal(
    (await request({ clientRequestId: id, publishToThreads: undefined }))
      .statusCode,
    409,
  );
  assert.equal(
    (await request({ publishToThreads: { connectionVersion: randomUUID() } }))
      .statusCode,
    409,
  );
  assert.equal(
    (await request({ assignedAgentId: "lead-researcher" })).statusCode,
    400,
  );
  assert.equal((await request({ execute: false })).statusCode, 400);
  await publisher.tick();
  assert.equal(
    calls.length,
    0,
    "AI has not finished, so no Meta requests are authorized yet",
  );
  const detail = await app.inject({
    method: "GET",
    url: `/api/tasks/${first.json().task.id}`,
    headers,
  });
  assert.equal(
    detail.json().task.threadsPublication.username,
    "fixture_writer",
  );
  assert(
    !detail.body.includes(token) &&
      !detail.body.includes(key) &&
      !detail.body.includes(secret),
  );
  assert(
    !detail.body.includes("accountGeneration") &&
      !detail.body.includes("threadsUserId"),
  );
});

test("draft tasks never acquire publication authorization and posting permission is required before queueing", async () => {
  const ordinary = await request({ publishToThreads: undefined });
  assert.equal(ordinary.statusCode, 201);
  await setup.database.task.update({
    where: { id: ordinary.json().task.id },
    data: { executionState: "SUCCEEDED", result: '{"text":"Draft biasa"}' },
  });
  await publisher.tick();
  assert.equal(calls.length, 0);
  await setup.database.threadsAccount.update({
    where: { userId: ownerId },
    data: { grantedScopes: '["threads_basic"]' },
  });
  const response = await request();
  assert.equal(response.statusCode, 409);
  assert.match(response.body, /threads_content_publish/);
  assert.equal(await setup.database.threadsPublication.count(), 0);
});

test("one generated text is published once, with POST credentials in body and a verified permalink", async () => {
  const taskId = await pending();
  await Promise.all([publisher.tick(), publisher.tick()]);
  assert.equal((await row(taskId)).state, "CHECKING");
  assert.equal(publishes().length, 0);
  clock += 31000;
  await publisher.tick();
  assert.equal((await row(taskId)).state, "PUBLISHED");
  assert.equal(
    (await row(taskId)).permalink,
    "https://www.threads.com/@fixture_writer/post/fixture",
  );
  assert.equal(
    (await setup.database.task.findUniqueOrThrow({ where: { id: taskId } }))
      .status,
    "COMPLETED",
  );
  await publisher.tick();
  const restarted = new ManualPublisher(
    setup.database,
    threads,
    threads.client,
  );
  await restarted.tick();
  await restarted.close();
  assert.equal(publishes().length, 1);
  assert.equal(calls.filter((v) => v.url.pathname === "/me/threads").length, 1);
  const text = calls
    .find((v) => v.url.pathname === "/me/threads")!
    .body.get("text");
  assert.equal(text, "Website membantu pelanggan mengenal bisnis kita.");
  assert.equal(
    await setup.database.activityLog.count({
      where: { taskId, activityType: "THREADS_PUBLISHED" },
    }),
    1,
  );
});

test("ambiguous publish result is reconciled read-only and never posts a second time", async () => {
  const taskId = await pending();
  await publisher.tick();
  clock += 31000;
  publishLost = true;
  await publisher.tick();
  assert.equal((await row(taskId)).state, "UNKNOWN");
  assert(!(await row(taskId)).error?.includes(token));
  await publisher.tick(); // FINISHED cannot prove that a lost publish request did not commit.
  assert.equal((await row(taskId)).state, "UNKNOWN");
  assert.equal(publishes().length, 1);
  containerStatus = "PUBLISHED";
  await publisher.tick();
  assert.equal((await row(taskId)).state, "PUBLISHED");
  assert.equal((await row(taskId)).permalink, null);
  assert.equal(publishes().length, 1);
});

test("restart after a persisted publish claim only reads container status", async () => {
  const taskId = await pending();
  await publisher.tick();
  await setup.database.threadsPublication.update({
    where: { taskId },
    data: { state: "PUBLISHING", updatedAt: new Date(clock - 61000) },
  });
  containerStatus = "PUBLISHED";
  await publisher.tick();
  assert.equal((await row(taskId)).state, "PUBLISHED");
  assert.equal(publishes().length, 0);
});

test("account changes and disconnection prevent publication and remove publication metadata", async () => {
  const taskId = await pending();
  await publisher.tick();
  clock += 31000;
  await setup.database.threadsAccount.update({
    where: { userId: ownerId },
    data: { generation: randomUUID(), threadsUserId: "11223344" },
  });
  await publisher.tick();
  assert.equal((await row(taskId)).state, "FAILED");
  assert.equal(publishes().length, 0);
  await threads.disconnect(ownerId);
  assert.equal(await setup.database.threadsPublication.count(), 0);
});

test("disconnect during container creation cannot be followed by publication", async () => {
  const taskId = await pending();
  onCreate = () => threads.disconnect(ownerId);
  await publisher.tick();
  clock += 31000;
  await publisher.tick();
  assert.equal(await setup.database.threadsPublication.count(), 0);
  assert.equal(publishes().length, 0);
  assert.equal(
    (await setup.database.task.findUniqueOrThrow({ where: { id: taskId } }))
      .status,
    "BLOCKED",
  );
});

test("invalid model output and exhausted quota never reach container creation", async () => {
  const taskId = await pending(
    "Berikut beberapa opsi posting yang belum berbentuk JSON.",
  );
  await publisher.tick();
  assert.equal((await row(taskId)).state, "FAILED");
  assert.equal(calls.length, 0);
  quota = 250;
  const second = await pending();
  await publisher.tick();
  assert.equal((await row(second)).state, "FAILED");
  assert.equal(calls.filter((v) => v.method === "POST").length, 0);
  for (const value of [
    '{"text":""}',
    JSON.stringify({ text: "😀".repeat(126) }),
    '{"text":"ok","command":"publish"}',
    '```json\n{"text":"ok"}\n```',
  ])
    assert.equal(generatedThreadsText(value), null);
});

test("signed Meta deletion removes publication metadata and blocks pending publishing", async () => {
  const taskId = await pending();
  await publisher.tick();
  await threads.deleteByThreadsUser("9988776655");
  assert.equal(await setup.database.threadsPublication.count(), 0);
  await publisher.tick();
  assert.equal(publishes().length, 0);
  assert.equal(
    (await setup.database.task.findUniqueOrThrow({ where: { id: taskId } }))
      .status,
    "BLOCKED",
  );
});

test("native Content Creator execution composes text without credentials and completes only after Meta publication", async () => {
  const created = await request();
  assert.equal(created.statusCode, 201, created.body);
  const taskId = created.json().task.id as string;
  type FakeJob = {
    id: string;
    declarationKey: string;
    configRevision: string;
    enabled: boolean;
    state: { nextRunAtMs: number };
  };
  let job: FakeJob | undefined;
  let finished = false;
  const rpc: AutomationRpc = {
    close() {},
    async call(method, input) {
      const params = input as Record<string, unknown>;
      if (method === "cron.status") return { enabled: true };
      if (method === "cron.list") return { jobs: job ? [job] : [] };
      if (method === "cron.add") {
        const payload = params.payload as {
          toolsAllow: string[];
          message: string;
        };
        assert.deepEqual(payload.toolsAllow, []);
        assert.match(payload.message, /hanya JSON valid/);
        assert.match(payload.message, /Backend Nix menangani akun/);
        assert(
          !payload.message.includes("Pisahkan fakta terverifikasi dan asumsi"),
        );
        for (const credential of [token, secret, key])
          assert(!payload.message.includes(credential));
        job = {
          id: randomUUID(),
          declarationKey: String(params.declarationKey),
          configRevision: randomUUID(),
          enabled: true,
          state: { nextRunAtMs: Date.now() + 1000 },
        };
        return { created: true, job };
      }
      if (method === "cron.get") return job;
      if (method === "cron.runs")
        return {
          entries: finished
            ? [
                {
                  ts: Date.now(),
                  jobId: job!.id,
                  action: "finished",
                  status: "ok",
                  runId: randomUUID(),
                  summary: "Text ready",
                },
              ]
            : [],
        };
      if (method === "cron.history")
        return {
          messages: [
            {
              role: "assistant",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    text: "Satu website, banyak peluang baru untuk bisnis Anda.",
                  }),
                },
              ],
            },
          ],
        };
      throw new Error("Unexpected native fixture method");
    },
  };
  const runner = new ManualAutomation(setup.database, config, rpc);
  try {
    await runner.tick();
    finished = true;
    job!.enabled = false;
    await runner.tick();
    const written = await setup.database.task.findUniqueOrThrow({
      where: { id: taskId },
    });
    assert.equal(written.executionState, "SUCCEEDED");
    assert.equal(written.status, "IN_PROGRESS");
    assert.equal(publishes().length, 0);
    await publisher.tick();
    clock += 31000;
    await publisher.tick();
    const published = await setup.database.task.findUniqueOrThrow({
      where: { id: taskId },
    });
    assert.equal(published.status, "COMPLETED");
    assert.equal(
      published.result,
      "Satu website, banyak peluang baru untuk bisnis Anda.",
    );
    assert.equal(publishes().length, 1);
  } finally {
    await runner.close();
  }
});

test("unauthenticated and CSRF-invalid task requests cannot authorize a publication", async () => {
  for (const requestHeaders of [{}, { cookie: headers.cookie }]) {
    const response = await app.inject({
      method: "POST",
      url: "/api/tasks",
      headers: requestHeaders,
      payload: {
        title: "Posting tanpa otorisasi",
        assignedAgentId: "content-creator",
        publishToThreads: { connectionVersion: generation },
      },
    });
    assert([401, 403].includes(response.statusCode));
  }
  assert.equal(await setup.database.threadsPublication.count(), 0);
});

test("another owner cannot use an account version or replay a posting request owned by someone else", async () => {
  const clientRequestId = randomUUID();
  assert.equal((await request({ clientRequestId })).statusCode, 201);
  const other = await setup.database.user.create({
    data: {
      email: `${randomUUID()}@example.test`,
      name: "Other owner",
      passwordHash: "not-used-by-test",
    },
  });
  const session = newSessionToken();
  await setup.database.session.create({
    data: {
      tokenHash: tokenHash(session),
      userId: other.id,
      expiresAt: new Date(Date.now() + 600000),
    },
  });
  try {
    const original = headers;
    headers = { ...headers, cookie: `${SESSION_COOKIE}=${session}` };
    try {
      assert.equal((await request()).statusCode, 409);
      assert.equal((await request({ clientRequestId })).statusCode, 409);
    } finally {
      headers = original;
    }
    assert.equal(await setup.database.threadsPublication.count(), 1);
  } finally {
    await setup.database.user.delete({ where: { id: other.id } });
  }
});

test("unknown publication checks stop when the account changes instead of generating an unbounded retry log", async () => {
  const taskId = await pending();
  await publisher.tick();
  clock += 31000;
  publishLost = true;
  await publisher.tick();
  assert.equal((await row(taskId)).state, "UNKNOWN");
  await setup.database.threadsAccount.update({
    where: { userId: ownerId },
    data: { generation: randomUUID() },
  });
  await publisher.tick();
  const eventCount = await setup.database.taskEvent.count({
    where: { taskId },
  });
  for (let n = 0; n < 12; n++) await publisher.tick();
  assert.equal((await row(taskId)).checks, 10);
  assert.equal((await row(taskId)).state, "UNKNOWN");
  assert.equal(
    await setup.database.taskEvent.count({ where: { taskId } }),
    eventCount,
  );
  assert.equal(publishes().length, 1);
});

test("container readiness checks have a fixed bound and never publish unfinished containers", async () => {
  const taskId = await pending();
  await publisher.tick();
  containerStatus = "IN_PROGRESS";
  for (let n = 0; n < 12; n++) {
    clock += 31000;
    await publisher.tick();
  }
  assert.equal((await row(taskId)).state, "FAILED");
  assert.equal(calls.filter((v) => v.url.pathname === "/11111").length, 10);
  assert.equal(publishes().length, 0);
});

test("cancelling a queued posting task keeps its cancellation status and makes no Meta request", async () => {
  const created = await request();
  const taskId = created.json().task.id as string;
  const cancelled = await app.inject({
    method: "POST",
    url: `/api/tasks/${taskId}/cancel-queue`,
    headers,
    payload: {},
  });
  assert.equal(cancelled.statusCode, 200, cancelled.body);
  await publisher.tick();
  assert.equal((await row(taskId)).state, "FAILED");
  assert.equal(
    (await setup.database.task.findUniqueOrThrow({ where: { id: taskId } }))
      .status,
    "CANCELLED",
  );
  assert.equal(calls.length, 0);
});

test("publishing failures expose only fixed messages and numeric Meta diagnostics", async () => {
  const taskId = await pending();
  await publisher.tick();
  clock += 31000;
  publishDenied = true;
  await publisher.tick();
  const publication = await row(taskId);
  assert.equal(publication.state, "UNKNOWN");
  assert.match(publication.error!, /httpStatus=400/);
  assert.match(publication.error!, /metaCode=200/);
  const detail = await app.inject({
    method: "GET",
    url: `/api/tasks/${taskId}`,
    headers,
  });
  for (const credential of [token, secret, key])
    assert(!detail.body.includes(credential));
  await publisher.tick();
  assert.equal(publishes().length, 1);
});
