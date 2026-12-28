import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { fixture } from "./fixtures.ts";
import { nixRoles } from "@nix/shared";
import { type AutomationRpc } from "@nix/agent-integrations";
import { AutomationService } from "../apps/backend/src/automation/service.ts";
import { TelegramCommands } from "../apps/backend/src/telegram/commands.ts";
import { createTelegramBridge } from "../apps/backend/src/telegram/bridge.ts";
import { readConfig } from "../apps/backend/src/config.ts";
import { createApp } from "../apps/backend/src/app.ts";

class ManualAutomation extends AutomationService {
  override start() {}
  override wake() {}
}

test("owner Telegram commands share persistent tasks, all seven roles, approvals and Threads authorization", async (t) => {
  const f = await fixture("telegram");
  const config = readConfig({
    NODE_ENV: "test",
    PUBLIC_APP_URL: "https://nix.example.test",
    DATABASE_URL: f.url,
    NIX_EXECUTION_ENABLED: "1",
    THREADS_ENABLED: "1",
    THREADS_APP_ID: "1234567890",
    THREADS_APP_SECRET: randomBytes(20).toString("hex"),
    THREADS_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
  });
  const jobs = new Map<string, Record<string, unknown>>();
  const history = new Map<string, Record<string, unknown>[]>();
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  const rpc: AutomationRpc = {
    close() {},
    async call(method, value) {
      const p = value as Record<string, unknown>;
      calls.push({ method, params: p });
      if (method === "cron.status") return { enabled: true };
      if (method === "cron.list")
        return {
          jobs: [...jobs.values()].filter((j) => j.declarationKey === p.query),
        };
      if (method === "cron.add") {
        const job = {
          id: randomUUID(),
          declarationKey: p.declarationKey,
          configRevision: randomUUID(),
          enabled: true,
          state: {},
        };
        jobs.set(job.id, job);
        return job;
      }
      if (method === "cron.get") return jobs.get(String(p.id));
      if (method === "cron.runs")
        return { entries: history.get(String(p.id)) ?? [] };
      if (method === "cron.history")
        return {
          messages: [
            {
              role: "assistant",
              content: [{ type: "text", text: "Hasil dari Gateway fixture." }],
            },
          ],
        };
      throw new Error(`Unexpected fixture RPC: ${method}`);
    },
  };
  const automation = new ManualAutomation(f.database, config, rpc);
  const commands = new TelegramCommands(f.database, automation);
  const bridge = createTelegramBridge(commands);
  const payload = (command: string, args = "", extra = {}) => ({
    requestId: randomUUID(),
    channel: "telegram",
    accountId: "default",
    senderId: "123456789",
    from: "telegram:123456789",
    isAuthorizedSender: true,
    command,
    args,
    ...extra,
  });
  const send = async (command: string, args = "", extra = {}) =>
    bridge.inject({
      method: "POST",
      url: "/command",
      payload: payload(command, args, extra),
    });
  const owner = await f.database.user.findFirstOrThrow();
  const tasks = new Map<string, string>();
  try {
    await t.test(
      "denies unconfigured users, groups, other accounts and untrusted sources before reading or writing",
      async () => {
        assert.equal((await send("tasks")).statusCode, 403);
        await f.database.automationSettings.create({
          data: {
            id: "workspace",
            telegramTo: "123456789",
            telegramAuthorizedAt: new Date(),
          },
        });
        for (const extra of [
          { senderId: "999999999", from: "telegram:999999999" },
          { from: "telegram:group:-100123" },
          { from: "telegram:888888888" },
          { accountId: "other" },
          { isAuthorizedSender: false },
          { channel: "discord" },
          { messageThreadId: 123 },
        ])
          assert(
            [400, 403].includes((await send("tasks", "", extra)).statusCode),
          );
        assert.equal(await f.database.task.count(), 0);
        assert.equal(await f.database.telegramCommandReceipt.count(), 0);
      },
    );
    await t.test(
      "seven role commands queue real tasks and lost acknowledgements cannot duplicate writes",
      async () => {
        for (const role of nixRoles) {
          const body = payload(role.command, `Bantu Hanif: ${role.name}`);
          const response = await bridge.inject({
            method: "POST",
            url: "/command",
            payload: body,
          });
          assert.equal(response.statusCode, 200, response.body);
          const replay = await bridge.inject({
            method: "POST",
            url: "/command",
            payload: body,
          });
          assert.equal(replay.body, response.body);
          const task = await f.database.task.findUniqueOrThrow({
            where: { clientRequestId: body.requestId },
          });
          assert.equal(task.assignedAgentId, role.employeeId);
          assert.equal(task.nixRole, role.command);
          assert.equal(task.source, "TELEGRAM");
          assert.equal(task.executionState, "QUEUED");
          assert.equal(task.telegramDeliveryRequested, true);
          assert.equal(task.threadsPublishRequested, false);
          assert.equal(task.result, null);
          tasks.set(role.command, task.id);
          assert.equal(
            (
              await bridge.inject({
                method: "POST",
                url: "/command",
                payload: { ...body, args: "different" },
              })
            ).statusCode,
            409,
          );
        }
        assert.equal(await f.database.task.count(), 7);
        assert.equal(await f.database.taskEvent.count(), 7);
        assert.equal(await f.database.telegramCommandReceipt.count(), 7);
        const employee = await f.database.agent.findUniqueOrThrow({
          where: { id: "personal-assistant" },
        });
        assert.equal(employee.status, "UNKNOWN");
      },
    );
    await t.test(
      "role context and delivery for a non-personal role reach the native scheduler",
      async () => {
        // Cancel earlier queue entries so this proof exercises the social role first.
        await f.database.task.updateMany({
          where: { nixRole: { not: "social" } },
          data: { executionState: "CANCELLED", status: "CANCELLED" },
        });
        await automation.tick();
        const request = calls.find((c) => c.method === "cron.add")!.params;
        assert.equal(request.agentId, "main");
        assert.equal(request.sessionTarget, "isolated");
        assert.deepEqual(request.delivery, {
          mode: "announce",
          channel: "telegram",
          accountId: "default",
          to: "123456789",
          bestEffort: false,
        });
        const agent = request.payload as {
          message: string;
          toolsAllow: string[];
        };
        assert.match(agent.message, /Social Media & Marketing Assistant/);
        assert.match(agent.message, /40% edukasi/);
        assert.deepEqual(agent.toolsAllow, []);
        assert.equal(
          (await send("nix", `cancel ${tasks.get("social")}`)).statusCode,
          409,
        );
        const stored = await f.database.task.findUniqueOrThrow({
          where: { id: tasks.get("social")! },
        });
        history.set(stored.executionJobId!, [
          {
            ts: Date.now(),
            jobId: stored.executionJobId,
            action: "finished",
            status: "ok",
            completionStatus: "succeeded",
            deliveryStatus: "unknown",
            summary: "Teks selesai, delivery belum pasti",
            runId: randomUUID(),
          },
        ]);
        await automation.tick();
        assert.equal(
          (
            await f.database.task.findUniqueOrThrow({
              where: { id: stored.id },
            })
          ).status,
          "BLOCKED",
        );
        assert.equal(
          (
            await f.database.task.findUniqueOrThrow({
              where: { id: stored.id },
            })
          ).executionState,
          "UNKNOWN",
        );
      },
    );
    await t.test(
      "all-role daily routines stay idempotent and pause uses a checked version",
      async () => {
        const body = payload(
          "nix",
          "daily research 08:30 Riset dokumentasi TypeScript terbaru",
        );
        const first = await bridge.inject({
          method: "POST",
          url: "/command",
          payload: body,
        });
        assert.equal(first.statusCode, 200, first.body);
        assert.match(first.json().text, /Menunggu konfirmasi scheduler/);
        assert.equal(
          (
            await bridge.inject({
              method: "POST",
              url: "/command",
              payload: body,
            })
          ).body,
          first.body,
        );
        const routine = await f.database.routine.findUniqueOrThrow({
          where: { clientRequestId: body.requestId },
        });
        assert.equal(routine.agentId, "lead-researcher");
        assert.equal(routine.nixRole, "research");
        assert.equal(routine.timezone, "Asia/Jakarta");
        assert.equal(routine.timeOfDay, "08:30");
        assert.equal(
          (await send("nix", `pause ${routine.id} 9`)).statusCode,
          409,
        );
        assert.equal(
          (await send("nix", `pause ${routine.id} 1`)).statusCode,
          200,
        );
        assert.equal(
          (
            await f.database.routine.findUniqueOrThrow({
              where: { id: routine.id },
            })
          ).enabled,
          false,
        );
        assert.equal(
          (await send("nix", "daily social 25:10 Draft harian")).statusCode,
          200,
        );
        assert.equal(await f.database.routine.count(), 1);
      },
    );
    await t.test(
      "database-backed reads are bounded, unknown stays unknown, long results paginate safely",
      async () => {
        for (const [command, args] of [
          ["nix", ""],
          ["nix", "status"],
          ["employees", ""],
          ["tasks", "social 1"],
          ["today", ""],
          ["activity", ""],
          ["report", ""],
          ["leads", ""],
          ["pipeline", ""],
          ["nix", "routines"],
        ]) {
          const response = await send(command, args);
          assert.equal(response.statusCode, 200, response.body);
          assert(response.json().text.length < 4000);
        }
        const result = "😀".repeat(5000);
        await f.database.task.update({
          where: { id: tasks.get("personal")! },
          data: { result },
        });
        const first = await send("result", tasks.get("personal")!);
        const next = await send("result", `${tasks.get("personal")} 2`);
        assert(first.json().text.length < 4000);
        assert.match(next.json().text, /Halaman 2\//);
        assert.match((await send("leads")).json().text, /Belum ada lead/);
      },
    );
    await t.test(
      "Threads requires explicit review of exact draft and account; it only creates one outbox record",
      async () => {
        const response = await send(
          "threads",
          "draft Buat posting edukasi API untuk UMKM",
        );
        assert.equal(response.statusCode, 200, response.body);
        const draft = await f.database.task.findFirstOrThrow({
          where: { threadsDraftRequested: true },
        });
        assert.equal(draft.threadsPublishRequested, false);
        assert.equal(await f.database.threadsPublication.count(), 0);
        const text = "API yang rapi bikin operasional UMKM lebih mudah.";
        await f.database.task.update({
          where: { id: draft.id },
          data: {
            result: JSON.stringify({ text }),
            executionState: "SUCCEEDED",
            status: "COMPLETED",
          },
        });
        await f.database.threadsAccount.create({
          data: {
            userId: owner.id,
            threadsUserId: "5555555",
            username: "hanif_fixture",
            encryptedToken: "encrypted-fixture-never-returned",
            grantedScopes: JSON.stringify([
              "threads_basic",
              "threads_content_publish",
            ]),
            expiresAt: new Date(Date.now() + 86400000),
          },
        });
        const review = (await send("result", draft.id)).json().text as string;
        assert(review.includes(text));
        assert(!review.includes("encrypted-fixture"));
        const code = /\/threads publish \S+ ([a-f0-9]{64})/.exec(review)![1];
        assert.equal(
          (await send("threads", `publish ${draft.id} ${"0".repeat(64)}`))
            .statusCode,
          409,
        );
        await f.database.threadsAccount.update({
          where: { userId: owner.id },
          data: { generation: randomUUID() },
        });
        assert.equal(
          (await send("threads", `publish ${draft.id} ${code}`)).statusCode,
          409,
        );
        const updated = /\/threads publish \S+ ([a-f0-9]{64})/.exec(
          (await send("result", draft.id)).json().text,
        )![1];
        const body = payload("threads", `publish ${draft.id} ${updated}`);
        const publish = await bridge.inject({
          method: "POST",
          url: "/command",
          payload: body,
        });
        assert.equal(publish.statusCode, 200, publish.body);
        assert.match(publish.json().text, /Belum dinyatakan terbit/);
        assert.equal(
          (
            await bridge.inject({
              method: "POST",
              url: "/command",
              payload: body,
            })
          ).body,
          publish.body,
        );
        assert.equal(await f.database.threadsPublication.count(), 1);
        assert.equal(
          (await f.database.task.findUniqueOrThrow({ where: { id: draft.id } }))
            .status,
          "IN_PROGRESS",
        );
      },
    );
    await t.test(
      "approval review reuses dashboard policy, stale hashes fail and approved does not mean sent",
      async () => {
        const task = await f.database.task.create({
          data: { title: "Proposal untuk ditinjau", status: "ASSIGNED" },
        });
        const approval = await f.database.approval.create({
          data: {
            taskId: task.id,
            actionType: "SEND_EMAIL",
            payload: JSON.stringify({
              version: 1,
              target: "prospect@example.test",
              content: "Draft proposal website",
              taskTitle: task.title,
              taskUpdatedAt: task.updatedAt.toISOString(),
            }),
          },
        });
        const review = (await send("approvals", approval.id)).json()
          .text as string;
        const code = /\/nix approve \S+ ([a-f0-9]{64})/.exec(review)![1];
        assert.equal(
          (await send("nix", `approve ${approval.id} ${"0".repeat(64)}`))
            .statusCode,
          409,
        );
        const decision = await send("nix", `approve ${approval.id} ${code}`);
        assert.equal(decision.statusCode, 200, decision.body);
        assert.match(decision.json().text, /^APPROVED/);
        assert.match(decision.json().text, /belum dieksekusi/);
        assert.equal(
          (
            await f.database.approval.findUniqueOrThrow({
              where: { id: approval.id },
            })
          ).status,
          "APPROVED",
        );
      },
    );
    await t.test(
      "commands are absent from public HTTP and existing session authorization still applies",
      async () => {
        const app = await createApp(
          f.database,
          config,
          false,
          undefined,
          automation,
        );
        try {
          const response = await app.inject({
            method: "POST",
            url: "/command",
            payload: payload("tasks"),
            headers: { origin: config.origin, "x-nix-request": "1" },
          });
          assert.equal(response.statusCode, 401);
        } finally {
          await app.close();
        }
      },
    );
    await t.test(
      "actual plugin HTTP transport reaches only the local socket listener",
      async () => {
        const socket =
          process.platform === "win32"
            ? `\\\\.\\pipe\\nix-telegram-test-${randomUUID()}`
            : `${f.directory}/commands.sock`;
        await bridge.listen({ path: socket });
        const plugin = await import(
          pathToFileURL(
            createRequire(import.meta.url).resolve(
              "../deploy/openclaw-plugin/index.mjs",
            ),
          ).href
        );
        const response = await plugin.callBridge(socket, payload("pipeline"));
        assert.match(response.text, /Pipeline CRM/);
      },
    );
  } finally {
    await bridge.close();
    await automation.close();
    await f.database.$disconnect();
  }
});

test("native plugin rejects groups and retries a lost bridge ACK using the same request id", async () => {
  // The plugin is intentionally dependency-free ESM; import its actual deploy artifact.
  const require = createRequire(import.meta.url);
  const plugin = await import(
    pathToFileURL(require.resolve("../deploy/openclaw-plugin/index.mjs")).href
  );
  type Context = {
    channel: string;
    accountId: string;
    senderId: string;
    from: string;
    isAuthorizedSender: boolean;
    args: string;
    messageThreadId?: number;
  };
  const registrations = new Map<
    string,
    { handler(ctx: Context): Promise<{ text: string }>; requireAuth: boolean }
  >();
  const bodies: { requestId: string }[] = [];
  plugin.registerCommands(
    {
      pluginConfig: {},
      registerCommand: (definition: {
        name: string;
        handler(ctx: Context): Promise<{ text: string }>;
        requireAuth: boolean;
      }) => registrations.set(definition.name, definition),
    },
    async (_socket: string, body: { requestId: string }) => {
      bodies.push(body);
      if (bodies.length === 1) throw new Error("ACK_LOST");
      return { text: "queued once" };
    },
  );
  const ctx = {
    channel: "telegram",
    accountId: "default",
    senderId: "123456789",
    from: "telegram:123456789",
    isAuthorizedSender: true,
    args: "Riset API",
  };
  const handler = registrations.get("research")!;
  assert.equal(handler.requireAuth, true);
  assert.equal(
    (
      await handler.handler({ ...ctx, from: "telegram:group:-100123" })
    ).text.includes("chat pribadi"),
    true,
  );
  await handler.handler({ ...ctx, messageThreadId: 1 });
  assert.equal(bodies.length, 0);
  assert.equal((await handler.handler(ctx)).text, "queued once");
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0].requestId, bodies[1].requestId);
  assert.equal(registrations.has("help"), false);
  assert.equal(registrations.has("status"), false);
  for (const role of nixRoles) assert(registrations.has(role.command));
});
