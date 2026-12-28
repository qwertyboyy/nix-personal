import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import path from "node:path";
import {
  GatewayRpcClient,
  GatewayRpcError,
  NativeAutomation,
  agentPayload,
  type AutomationRpc,
} from "@nix/agent-integrations";
import { routineSchema, suggestDailyRoutine } from "@nix/shared";
import { AutomationService } from "../apps/backend/src/automation/service.ts";
import { verifiedEmployee } from "../apps/backend/src/automation/status.ts";
import { workspaceReport } from "../apps/backend/src/automation/report.ts";
import { createApp } from "../apps/backend/src/app.ts";
import { readConfig } from "../apps/backend/src/config.ts";
import { fixture } from "./fixtures.ts";
import type { SocketFactory } from "../packages/agent-integrations/src/probe.ts";
import { mkdir, mkdtemp, writeFile, cp } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import SQLite from "better-sqlite3";

type Job = {
  id: string;
  declarationKey: string;
  configRevision: string;
  enabled: boolean;
  state: { runningAtMs?: number; nextRunAtMs?: number };
  definition: Record<string, unknown>;
};
test("daily instruction suggestions understand 08:00 WIB without treating ambiguous/hourly schedules as daily", () => {
  assert.deepEqual(
    suggestDailyRoutine("Kirim laporan tugas setiap jam 8 pagi"),
    { timeOfDay: "08:00", kind: "WORKSPACE_REPORT" },
  );
  assert.deepEqual(
    suggestDailyRoutine("Tulis ide konten setiap hari jam 8 malam"),
    { timeOfDay: "20:00", kind: "AGENT_TASK" },
  );
  assert.equal(suggestDailyRoutine("laporan setiap 8 jam"), null);
  assert.equal(
    suggestDailyRoutine("laporan tugas setiap hari jam 8 WITA"),
    null,
  );
  assert.deepEqual(suggestDailyRoutine("Tulis ide setiap hari jam 12 malam"), {
    timeOfDay: "00:00",
    kind: "AGENT_TASK",
  });
  assert.equal(
    suggestDailyRoutine("laporan tugas setiap hari jam 25:00"),
    null,
  );
  assert.equal(
    suggestDailyRoutine("laporan tugas setiap hari jam 8 pagi dan jam 9 pagi"),
    null,
  );
});
test("Threads writing stages use a dedicated text-only prompt without conflicting publication instructions", () => {
  const creator = {
    id: "content-creator",
    name: "Creator",
    role: "Content Creator",
    description: "Menulis konten",
  };
  const brief = "coba bikin posting testing ke threads sekarang";
  const payload = agentPayload(brief, creator, "THREADS_TEXT");
  assert.deepEqual(payload.toolsAllow, []);
  assert.match(payload.message, /Backend Nix menangani akun/);
  assert.match(payload.message, /hanya JSON valid/);
  assert(payload.message.includes(brief));
  assert(!payload.message.includes("Pisahkan fakta terverifikasi dan asumsi"));
  assert(
    !payload.message.includes(
      "Komunikasi eksternal/publikasi/modifikasi sistem tidak diotorisasi melalui tugas ini",
    ),
  );
  assert.match(
    agentPayload(brief, creator).message,
    /tidak diotorisasi melalui tugas ini/,
  );
  assert.throws(() =>
    agentPayload(brief, { ...creator, id: "lead-researcher" }, "THREADS_TEXT"),
  );
});

class FakeCron implements AutomationRpc {
  jobs = new Map<string, Job>();
  history = new Map<string, Record<string, unknown>[]>();
  calls: { method: string; params: Record<string, unknown> }[] = [];
  loseAck = false;
  offline = false;
  close() {}
  finish(id: string, extras: Record<string, unknown> = {}) {
    const job = this.jobs.get(id)!;
    job.state.runningAtMs = undefined;
    job.enabled = false;
    this.history.set(id, [
      {
        ts: Date.now(),
        jobId: id,
        action: "finished",
        status: "ok",
        summary: "Hasil nyata dari fixture Gateway.",
        runId: randomUUID(),
        ...extras,
      },
    ]);
  }
  async call(method: string, value: unknown): Promise<unknown> {
    const params = value as Record<string, unknown>;
    this.calls.push({ method, params });
    if (this.offline) throw new GatewayRpcError("UNREACHABLE");
    if (method === "cron.status") return { enabled: true };
    if (method === "conversations.list")
      return {
        conversations: [
          {
            kind: "direct",
            channel: "telegram",
            accountId: "default",
            target: "123456789",
            label: "Owner",
          },
          {
            kind: "group",
            channel: "telegram",
            accountId: "default",
            target: "-10033333333",
            label: "Group",
          },
          {
            kind: "direct",
            channel: "telegram",
            accountId: "other",
            target: "999999999",
            label: "Other bot",
          },
        ],
      };
    if (method === "cron.list")
      return {
        jobs: [...this.jobs.values()].filter(
          (job) => job.declarationKey === params.query,
        ),
      };
    if (method === "cron.add") {
      let job = [...this.jobs.values()].find(
        (v) => v.declarationKey === params.declarationKey,
      );
      if (!job) {
        job = {
          id: randomUUID(),
          declarationKey: String(params.declarationKey),
          enabled: params.enabled !== false,
          configRevision: randomUUID(),
          state: { nextRunAtMs: Date.now() + 1000 },
          definition: params,
        };
        this.jobs.set(job.id, job);
      }
      if (this.loseAck) {
        this.loseAck = false;
        throw new GatewayRpcError("TIMEOUT");
      }
      return { created: true, job };
    }
    const job = this.jobs.get(String(params.id));
    if (!job) throw new GatewayRpcError("NOT_FOUND");
    if (method === "cron.get") return job;
    if (method === "cron.update") {
      assert.equal(params.expectedConfigRevision, job.configRevision);
      const patch = params.patch as Record<string, unknown>;
      job.enabled = patch.enabled as boolean;
      job.definition = { ...job.definition, ...patch };
      job.configRevision = randomUUID();
      return job;
    }
    if (method === "cron.runs")
      return { entries: this.history.get(job.id) ?? [] };
    if (method === "cron.history")
      return {
        messages: [
          {
            role: "assistant",
            content: [
              { type: "thinking", text: "private reasoning" },
              { type: "text", text: "Hasil akhir terverifikasi." },
            ],
          },
        ],
      };
    throw new Error("Unexpected method");
  }
}
class ManualService extends AutomationService {
  override start() {}
  override wake() {}
}
async function context() {
  const f = await fixture("automation");
  const config = readConfig({
    NODE_ENV: "test",
    NIX_EXECUTION_ENABLED: "1",
    DATABASE_URL: f.url,
    OPENCLAW_GATEWAY_TOKEN: "fixture-gateway-secret",
  });
  const cron = new FakeCron();
  const automation = new ManualService(f.database, config, cron);
  const app = await createApp(f.database, config, false, undefined, automation);
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    headers: { origin: config.origin, "x-nix-request": "1" },
    payload: { email: f.email, password: f.secret },
  });
  const headers = {
    cookie: login.cookies.map((v) => `${v.name}=${v.value}`).join("; "),
    origin: config.origin,
    "x-nix-request": "1",
  };
  const create = (extra: Record<string, unknown> = {}) =>
    app.inject({
      method: "POST",
      url: "/api/tasks",
      headers,
      payload: {
        title: "Buat lima ide konten",
        description: "Buat lima ide konten untuk UMKM.",
        assignedAgentId: "content-creator",
        ...extra,
      },
    });
  const close = async () => {
    await app.close();
    await f.database.$disconnect();
  };
  return { ...f, config, cron, automation, app, headers, create, close };
}

test("new task executes once after a lost RPC acknowledgment and restart, while old backlog remains untouched", async () => {
  const c = await context();
  try {
    await c.database.task.create({
      data: {
        title: "Old backlog",
        assignedAgentId: "content-creator",
        status: "ASSIGNED",
      },
    });
    const request = randomUUID();
    const first = await c.create({ clientRequestId: request });
    assert.equal(first.statusCode, 201);
    const id = first.json().task.id;
    assert.equal(first.json().task.executionState, "QUEUED");
    assert.equal(
      (await c.create({ clientRequestId: request })).json().task.id,
      id,
    );
    assert.equal(
      (await c.create({ clientRequestId: request, title: "Different content" }))
        .statusCode,
      409,
    );
    c.cron.loseAck = true;
    await c.automation.tick();
    assert.equal(c.cron.jobs.size, 1);
    assert.equal(
      (await c.database.task.findUniqueOrThrow({ where: { id } }))
        .executionState,
      "DISPATCHING",
    );
    await c.automation.close();
    const recovered = new ManualService(c.database, c.config, c.cron);
    try {
      await recovered.tick();
      assert.equal(
        c.cron.calls.filter((v) => v.method === "cron.add").length,
        1,
      );
      const job = [...c.cron.jobs.values()][0];
      assert.deepEqual(
        (job.definition.payload as { toolsAllow: string[] }).toolsAllow,
        [],
      );
      assert.deepEqual(job.definition.delivery, { mode: "none" });
      assert.equal(
        (
          await c.database.agent.findUniqueOrThrow({
            where: { id: "content-creator" },
          })
        ).status,
        "UNKNOWN",
      );
      job.state.runningAtMs = Date.now();
      await recovered.tick();
      assert.equal(
        (await c.database.task.findUniqueOrThrow({ where: { id } })).status,
        "IN_PROGRESS",
      );
      assert.equal(
        (
          await c.database.agent.findUniqueOrThrow({
            where: { id: "content-creator" },
          })
        ).status,
        "WORKING",
      );
      c.cron.finish(job.id);
      await recovered.tick();
      const done = await c.database.task.findUniqueOrThrow({ where: { id } });
      assert.equal(done.status, "COMPLETED");
      assert.ok(done.result?.includes("Hasil akhir terverifikasi"));
      assert.equal(done.result?.includes("private reasoning"), false);
      assert.equal(
        await c.database.task.count({ where: { executionState: "NONE" } }),
        1,
      );
      assert.equal(
        await c.database.taskEvent.count({
          where: { taskId: id, eventType: "AGENT_FINISHED" },
        }),
        1,
      );
      await recovered.tick();
      assert.equal(
        await c.database.taskEvent.count({
          where: { taskId: id, eventType: "AGENT_FINISHED" },
        }),
        1,
      );
    } finally {
      await recovered.close();
    }
  } finally {
    await c.close();
  }
});

test("only one immediate job is admitted, queued cancellation is atomic, and active tasks reject manual changes", async () => {
  const c = await context();
  try {
    const first = (await c.create()).json().task;
    const second = (await c.create({ title: "Second task" })).json().task;
    await c.automation.tick();
    await c.automation.tick();
    assert.equal(c.cron.jobs.size, 1);
    assert.equal(
      (
        await c.app.inject({
          method: "POST",
          url: `/api/tasks/${second.id}/cancel-queue`,
          headers: c.headers,
          payload: {},
        })
      ).statusCode,
      200,
    );
    assert.equal(
      (
        await c.app.inject({
          method: "PATCH",
          url: `/api/tasks/${first.id}`,
          headers: c.headers,
          payload: { title: "Unsafe edit", expectedUpdatedAt: first.updatedAt },
        })
      ).statusCode,
      409,
    );
    assert.equal(
      (
        await c.app.inject({
          method: "POST",
          url: `/api/tasks/${first.id}/cancel-queue`,
          headers: c.headers,
          payload: {},
        })
      ).statusCode,
      409,
    );
    c.cron.finish([...c.cron.jobs.keys()][0]);
    await c.automation.tick();
    await c.automation.tick();
    assert.equal(c.cron.jobs.size, 1);
  } finally {
    await c.close();
  }
});

test("personal Nix requires an approved private destination; unknown delivery never becomes completed or retries", async () => {
  const c = await context();
  try {
    assert.equal(
      (await c.create({ assignedAgentId: "personal-assistant" })).statusCode,
      409,
    );
    await c.database.automationSettings.upsert({
      where: { id: "workspace" },
      create: {
        id: "workspace",
        telegramTo: "123456789",
        telegramAuthorizedAt: new Date(),
      },
      update: { telegramTo: "123456789", telegramAuthorizedAt: new Date() },
    });
    const task = (
      await c.create({ assignedAgentId: "personal-assistant" })
    ).json().task;
    await c.automation.tick();
    const job = [...c.cron.jobs.values()][0];
    assert.equal((job.definition.delivery as { to: string }).to, "123456789");
    c.cron.finish(job.id, {
      deliveryStatus: "unknown",
      completionStatus: "unknown",
    });
    await c.automation.tick();
    await c.automation.tick();
    const result = await c.database.task.findUniqueOrThrow({
      where: { id: task.id },
    });
    assert.equal(result.status, "BLOCKED");
    assert.equal(result.executionState, "UNKNOWN");
    assert.equal(c.cron.jobs.size, 1);
    assert.equal(
      (
        await c.database.agent.findUniqueOrThrow({
          where: { id: "personal-assistant" },
        })
      ).status,
      "UNKNOWN",
    );
  } finally {
    await c.close();
  }
});

test("daily report uses exact 08:00 Asia/Jakarta and fixed approved Telegram, with idempotent run history and remote pause", async () => {
  const c = await context();
  try {
    await c.database.automationSettings.create({
      data: {
        id: "workspace",
        telegramTo: "123456789",
        telegramAuthorizedAt: new Date(),
      },
    });
    const invalid = await c.app.inject({
      method: "POST",
      url: "/api/automation/routines",
      headers: c.headers,
      payload: {
        instruction: "Laporan tugas",
        kind: "WORKSPACE_REPORT",
        to: "attacker",
      },
    });
    assert.equal(invalid.statusCode, 400);
    const create = await c.app.inject({
      method: "POST",
      url: "/api/automation/routines",
      headers: c.headers,
      payload: {
        instruction: "Laporan ringkasan tugas",
        kind: "WORKSPACE_REPORT",
        clientRequestId: randomUUID(),
      },
    });
    assert.equal(create.statusCode, 201);
    await c.automation.tick();
    const job = [...c.cron.jobs.values()][0];
    assert.deepEqual(job.definition.schedule, {
      kind: "cron",
      expr: "0 8 * * *",
      tz: "Asia/Jakarta",
      staggerMs: 0,
    });
    const payload = job.definition.payload as {
      kind: string;
      argv: string[];
      toolsAllow: string[];
    };
    assert.equal(payload.kind, "command");
    assert.ok(payload.argv.includes(c.config.databaseFilename));
    assert.deepEqual(payload.toolsAllow, []);
    c.cron.finish(job.id, { delivered: true, deliveryStatus: "delivered" });
    // Re-poll on a new service, simulating a server restart.
    const next = new ManualService(c.database, c.config, c.cron);
    try {
      await next.tick();
      await next.tick();
    } finally {
      await next.close();
    }
    assert.equal(await c.database.routineRun.count(), 1);
    assert.equal(
      await c.database.task.count({
        where: { source: "ROUTINE", status: "COMPLETED" },
      }),
      1,
    );
    assert.equal(
      (
        await c.database.routine.findUniqueOrThrow({
          where: { id: "daily-workspace-report" },
        })
      ).enabled,
      false,
    );
    assert.equal(c.cron.calls.filter((v) => v.method === "cron.add").length, 1);
  } finally {
    await c.close();
  }
});

test("automation APIs require owner session and CSRF, and do not accept arbitrary external targets", async () => {
  const c = await context();
  try {
    assert.equal(
      (await c.app.inject({ url: "/api/automation" })).statusCode,
      401,
    );
    assert.equal(
      (
        await c.app.inject({
          method: "POST",
          url: "/api/automation/routines",
          headers: { cookie: c.headers.cookie },
          payload: { instruction: "Laporan tugas" },
        })
      ).statusCode,
      403,
    );
    assert.equal(
      (await c.create({ execute: true, assignedAgentId: null })).statusCode,
      400,
    );
    assert.equal(
      routineSchema.safeParse({
        instruction: "Laporan tugas",
        timezone: "Invalid/Fictional",
      }).success,
      false,
    );
    const native = new NativeAutomation(c.cron, randomUUID(), "main");
    const destinations = await native.destinations();
    assert.equal(destinations.length, 1);
    assert.equal(destinations[0].target, "123456789");
    await assert.rejects(() => native.declare("other-app:job", {}));
  } finally {
    await c.close();
  }
});

test("reports use real database counts and never include owner credentials; stale working state becomes Unknown", async () => {
  const c = await context();
  try {
    await c.database.task.createMany({
      data: [
        { title: "Tugas yang selesai", status: "COMPLETED" },
        { title: "Tugas tertunda", status: "BACKLOG" },
        { title: "Dibatalkan", status: "CANCELLED" },
      ],
    });
    const report = workspaceReport(
      c.config.databaseFilename,
      new Date("2026-11-08T01:00:00Z"),
    );
    assert.match(report, /Selesai: 1 tugas/);
    assert.match(report, /Tertunda\/antrean: 1/);
    assert.match(report, /Tugas tertunda/);
    assert.equal(report.includes(c.email), false);
    assert.equal(report.includes(c.secret), false);
    assert.equal(await c.database.task.count(), 3);
    assert.equal(
      verifiedEmployee({
        status: "WORKING",
        statusUpdatedAt: new Date(Date.now() - 90000),
      }).status,
      "UNKNOWN",
    );
    assert.equal(
      verifiedEmployee({ status: "WORKING", statusUpdatedAt: new Date() })
        .status,
      "WORKING",
    );
    assert.deepEqual(
      agentPayload("test", {
        id: "content-creator",
        name: "Content",
        role: "Content",
        description: "Copy",
      }).toolsAllow,
      [],
    );
  } finally {
    await c.close();
  }
});

test("RPC supports signed admin connections but rejects methods outside automation and redacts server secrets", async () => {
  const secret = randomBytes(24).toString("hex");
  class Socket extends EventTarget {
    frames: Record<string, unknown>[] = [];
    failNext = false;
    noReply = false;
    send(data: string) {
      const frame = JSON.parse(data);
      this.frames.push(frame);
      queueMicrotask(() => {
        if (this.noReply) return;
        if (this.failNext && frame.method !== "connect") {
          this.failNext = false;
          this.dispatchEvent(
            new MessageEvent("message", {
              data: JSON.stringify({
                type: "res",
                id: frame.id,
                ok: false,
                error: {
                  code: "INVALID_REQUEST",
                  message: secret,
                  details: { token: secret },
                },
              }),
            }),
          );
          return;
        }
        const reply =
          frame.method === "connect"
            ? {
                type: "hello-ok",
                protocol: 4,
                features: { methods: ["cron.status", "conversations.list"] },
                auth: { deviceToken: secret },
              }
            : { enabled: true };
        this.dispatchEvent(
          new MessageEvent("message", {
            data: JSON.stringify({
              type: "res",
              id: frame.id,
              ok: true,
              payload: reply,
            }),
          }),
        );
      });
    }
    close() {
      this.dispatchEvent(new Event("close"));
    }
  }
  const socket = new Socket();
  const factory: SocketFactory = () => {
    queueMicrotask(() =>
      socket.dispatchEvent(
        new MessageEvent("message", {
          data: JSON.stringify({
            type: "event",
            event: "connect.challenge",
            payload: { nonce: "fixture", ts: Date.now() },
          }),
        }),
      ),
    );
    return socket as unknown as WebSocket;
  };
  const rpc = new GatewayRpcClient(
    {
      url: "ws://127.0.0.1:18789",
      agentId: "main",
      token: secret,
      timeoutMs: 100,
      identityPath: path.resolve(
        ".local",
        `execution-device-${randomUUID()}.json`,
      ),
    },
    true,
    factory,
  );
  try {
    await assert.rejects(
      () => rpc.call("config.patch", { value: secret }),
      /METHOD_FORBIDDEN/,
    );
    assert.equal(socket.frames.length, 0);
    assert.deepEqual(await rpc.call("cron.status", {}), { enabled: true });
    const params = socket.frames[0].params as {
      scopes: string[];
      device: { signature: string };
    };
    assert.deepEqual(params.scopes, ["operator.read", "operator.admin"]);
    assert.ok(params.device.signature);
    await assert.rejects(() => rpc.call("cron.add", {}), /UNSUPPORTED_METHOD/);
    socket.failNext = true;
    await assert.rejects(
      () => rpc.call("cron.status", {}),
      (error: unknown) =>
        error instanceof GatewayRpcError && !error.message.includes(secret),
    );
    socket.noReply = true;
    const pending = rpc.call("cron.status", {});
    await Promise.resolve();
    rpc.close();
    await assert.rejects(pending, /CLOSED/);
  } finally {
    rpc.close();
  }
});

test("production migration preserves existing owner, task and audit rows and leaves legacy tasks unscheduled", async () => {
  const root = await mkdtemp(path.resolve(".local", "migration-upgrade-"));
  const migrations = path.join(root, "migrations");
  await mkdir(migrations);
  await cp(
    "packages/database/prisma/migrations/202611060001_foundation",
    path.join(migrations, "202611060001_foundation"),
    { recursive: true },
  );
  await cp(
    "packages/database/prisma/migrations/migration_lock.toml",
    path.join(migrations, "migration_lock.toml"),
  );
  const filename = path.join(root, "existing.db");
  new SQLite(filename).close();
  const config = path.join(root, "prisma.config.mjs");
  await writeFile(
    config,
    `import { defineConfig } from "prisma/config"; export default defineConfig(${JSON.stringify({ schema: path.resolve("packages/database/prisma/schema.prisma"), migrations: { path: migrations }, datasource: { url: `file:${filename.replaceAll("\\", "/")}` } })});\n`,
  );
  const migrate = () =>
    execFileSync(
      process.execPath,
      [
        "node_modules/prisma/build/index.js",
        "migrate",
        "deploy",
        "--config",
        config,
      ],
      { stdio: "pipe" },
    );
  migrate();
  const old = new SQLite(filename);
  old.exec(`PRAGMA foreign_keys=ON;
    INSERT INTO User(id,email,name,passwordHash) VALUES('owner','fixture-owner@example.test','Owner','preserve-hash');
    INSERT INTO Agent(id,name,role,description,department) VALUES('employee','Existing employee','Content','User profile','Creative');
    INSERT INTO Task(id,title,assignedAgentId,updatedAt) VALUES('task','Existing instruction','employee',CURRENT_TIMESTAMP);
    INSERT INTO TaskEvent(id,taskId,eventType,description) VALUES('event','task','CREATED','Existing audit');`);
  old.close();
  await cp(
    "packages/database/prisma/migrations/202611080001_automation",
    path.join(migrations, "202611080001_automation"),
    { recursive: true },
  );
  migrate();
  await cp(
    "packages/database/prisma/migrations/202611080002_threads",
    path.join(migrations, "202611080002_threads"),
    { recursive: true },
  );
  migrate();
  const connected = new SQLite(filename);
  connected.exec(`INSERT INTO ThreadsAccount(userId,generation,threadsUserId,username,encryptedToken)
    VALUES('owner','existing-generation','12345678','fixture_existing','existing-encrypted-token-fixture');`);
  connected.close();
  await cp(
    "packages/database/prisma/migrations/202611090001_threads_publishing",
    path.join(migrations, "202611090001_threads_publishing"),
    { recursive: true },
  );
  migrate();
  await cp(
    "packages/database/prisma/migrations/202611090002_telegram_roles",
    path.join(migrations, "202611090002_telegram_roles"),
    { recursive: true },
  );
  migrate();
  await cp(
    "packages/database/prisma/migrations/202611100001_office_meetings",
    path.join(migrations, "202611100001_office_meetings"),
    { recursive: true },
  );
  migrate();
  const upgraded = new SQLite(filename, { readonly: true });
  try {
    assert.equal(
      (
        upgraded.prepare("SELECT passwordHash FROM User").get() as {
          passwordHash: string;
        }
      ).passwordHash,
      "preserve-hash",
    );
    const task = upgraded
      .prepare("SELECT title, executionState, executionJobId FROM Task")
      .get() as {
      title: string;
      executionState: string;
      executionJobId: string | null;
    };
    assert.equal(task.title, "Existing instruction");
    assert.equal(task.executionState, "NONE");
    assert.equal(task.executionJobId, null);
    assert.equal(
      (
        upgraded.prepare("SELECT count(*) AS total FROM Meeting").get() as {
          total: number;
        }
      ).total,
      0,
    );
    assert.deepEqual(
      upgraded
        .prepare(
          "SELECT nixRole, telegramDeliveryRequested, threadsDraftRequested FROM Task",
        )
        .get(),
      { nixRole: null, telegramDeliveryRequested: 0, threadsDraftRequested: 0 },
    );
    assert.equal(
      (
        upgraded
          .prepare("SELECT count(*) AS total FROM TelegramCommandReceipt")
          .get() as { total: number }
      ).total,
      0,
    );
    assert.equal(
      (
        upgraded
          .prepare("SELECT threadsPublishRequested AS authorized FROM Task")
          .get() as { authorized: number }
      ).authorized,
      0,
    );
    assert.equal(
      (
        upgraded
          .prepare("SELECT count(*) AS total FROM ThreadsPublication")
          .get() as { total: number }
      ).total,
      0,
    );
    assert.equal(
      (
        upgraded.prepare("SELECT encryptedToken FROM ThreadsAccount").get() as {
          encryptedToken: string;
        }
      ).encryptedToken,
      "existing-encrypted-token-fixture",
    );
    assert.equal(
      (
        upgraded.prepare("SELECT description FROM TaskEvent").get() as {
          description: string;
        }
      ).description,
      "Existing audit",
    );
    assert.deepEqual(upgraded.pragma("foreign_key_check"), []);
    assert.equal(upgraded.pragma("integrity_check", { simple: true }), "ok");
  } finally {
    upgraded.close();
  }
});
