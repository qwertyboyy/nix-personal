import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "./fixtures.ts";
import { createApp } from "../apps/backend/src/app.ts";
import { readConfig } from "../apps/backend/src/config.ts";
import { AutomationService } from "../apps/backend/src/automation/service.ts";
import { officeActivity } from "../apps/backend/src/office/service.ts";
import {
  stationsForEmployees,
  stationActivity,
} from "../apps/dashboard/components/office/layout.ts";
import type { WorkspaceSnapshot } from "@nix/shared";
import { reportingStation } from "../apps/dashboard/components/office/activity-visuals.ts";

class ManualAutomation extends AutomationService {
  override start() {}
  override wake() {}
}
test("office roles and briefings use actual isolated records, permissions and execution evidence", async (t) => {
  const f = await fixture("office");
  const config = readConfig({
    NODE_ENV: "test",
    DATABASE_URL: f.url,
    NIX_EXECUTION_ENABLED: "1",
  });
  const automation = new ManualAutomation(f.database, config, {
    async call() {
      throw new Error("No RPC expected before dispatch");
    },
    close() {},
  });
  const app = await createApp(f.database, config, false, undefined, automation);
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    headers: { origin: config.origin, "x-nix-request": "1" },
    payload: { email: f.email, password: f.secret },
  });
  const headers = {
    origin: config.origin,
    "x-nix-request": "1",
    cookie: login.cookies.map((c) => `${c.name}=${c.value}`).join("; "),
  };
  const input = () => ({
    clientRequestId: randomUUID(),
    topic: "Strategi konten dan layanan",
    agenda:
      "Gunakan brief yang disediakan untuk membandingkan dua usulan paket dan rencana konten, tanpa mengarang data pasar.",
    participants: ["personal", "business", "social"],
  });
  let requestNumber = 2;
  const post = (payload: Record<string, unknown>, requestHeaders = headers) =>
    app.inject({
      method: "POST",
      url: "/api/office/meetings",
      headers: requestHeaders,
      payload,
      remoteAddress: `127.0.0.${requestNumber++}`,
    });
  try {
    await t.test(
      "owner and CSRF checks protect meetings, invalid participants never create tasks",
      async () => {
        assert.equal(
          (
            await post(input(), {
              origin: config.origin,
              "x-nix-request": "1",
              cookie: "",
            })
          ).statusCode,
          401,
        );
        assert.equal(
          (
            await post(input(), {
              ...headers,
              origin: "https://foreign.example.test",
            })
          ).statusCode,
          403,
        );
        assert.equal(
          (await post({ ...input(), participants: ["personal", "personal"] }))
            .statusCode,
          400,
        );
        assert.equal(
          (
            await post({
              ...input(),
              participants: ["personal", "invented-agent"],
            })
          ).statusCode,
          400,
        );
        assert.equal((await post(input())).statusCode, 409); // private destination has not been authorized.
        assert.equal(await f.database.task.count(), 0);
      },
    );
    await f.database.automationSettings.upsert({
      where: { id: "workspace" },
      create: {
        id: "workspace",
        telegramTo: "123456789",
        telegramAuthorizedAt: new Date(),
      },
      update: { telegramTo: "123456789", telegramAuthorizedAt: new Date() },
    });
    await t.test(
      "seven roles start Unknown and cannot acquire work from a shared profile's unrelated role",
      async () => {
        const initial = await officeActivity(f.database);
        assert.equal(initial.roles.length, 7);
        assert(initial.roles.every((r) => r.status === "UNKNOWN"));
        await f.database.task.create({
          data: {
            title: "Konteks knowledge nyata",
            assignedAgentId: "personal-assistant",
            nixRole: "knowledge",
            status: "IN_PROGRESS",
            executionState: "RUNNING",
          },
        });
        await f.database.agent.update({
          where: { id: "personal-assistant" },
          data: { status: "WORKING", statusUpdatedAt: new Date() },
        });
        const working = await officeActivity(f.database);
        assert.equal(
          working.roles.find((r) => r.key === "knowledge")!.status,
          "WORKING",
        );
        assert.equal(
          working.roles.find((r) => r.key === "personal")!.status,
          "UNKNOWN",
        );
        assert.equal(
          working.roles.find((r) => r.key === "growth")!.status,
          "UNKNOWN",
        );
        await f.database.agent.update({
          where: { id: "personal-assistant" },
          data: { status: "THINKING", statusUpdatedAt: new Date() },
        });
        assert.equal(
          (await officeActivity(f.database)).roles.find(
            (r) => r.key === "knowledge",
          )!.status,
          "THINKING",
        );
        await f.database.agent.update({
          where: { id: "personal-assistant" },
          data: { statusUpdatedAt: new Date(Date.now() - 61000) },
        });
        assert.equal(
          (await officeActivity(f.database)).roles.find(
            (r) => r.key === "knowledge",
          )!.status,
          "UNKNOWN",
        );
        const response = await app.inject({ url: "/api/workspace", headers });
        assert.equal(response.statusCode, 200);
        assert(!response.body.includes(f.secret));
      },
    );
    await t.test(
      "role-scoped task creation enforces mapping and isolates the employee drawer",
      async () => {
        const payload = {
          clientRequestId: randomUUID(),
          title: "Buat rencana belajar",
          assignedAgentId: "personal-assistant",
          nixRole: "growth",
          execute: false,
        };
        const response = await app.inject({
          method: "POST",
          url: "/api/tasks",
          headers,
          payload,
        });
        assert.equal(response.statusCode, 201, response.body);
        const wrong = await app.inject({
          method: "POST",
          url: "/api/tasks",
          headers,
          payload: {
            ...payload,
            clientRequestId: randomUUID(),
            assignedAgentId: "sales-assistant",
          },
        });
        assert.equal(wrong.statusCode, 400);
        const drawer = await app.inject({
          url: "/api/employees/personal-assistant/workspace?role=growth",
          headers,
        });
        assert.equal(drawer.statusCode, 200, drawer.body);
        assert.equal(drawer.json().tasks.length, 1);
        assert.equal(drawer.json().tasks[0].nixRole, "growth");
        const cross = await app.inject({
          url: "/api/employees/sales-assistant/workspace?role=growth",
          headers,
        });
        assert.equal(cross.statusCode, 400);
      },
    );
    await t.test(
      "a briefing atomically creates one audited queued task; replay cannot create a second",
      async () => {
        const payload = input();
        const first = await post(payload);
        assert.equal(first.statusCode, 201, first.body);
        assert.equal((await post(payload)).statusCode, 200);
        assert.equal(await f.database.meeting.count(), 1);
        const changed = await post({
          ...payload,
          agenda: "A different agenda using the old request identity",
        });
        assert.equal(changed.statusCode, 409);
        const task = await f.database.task.findUniqueOrThrow({
          where: { id: first.json().taskId },
        });
        assert.equal(task.source, "MEETING");
        assert.equal(task.executionState, "QUEUED");
        assert.equal(task.telegramDeliveryRequested, true);
        assert.equal(task.threadsPublishRequested, false);
        assert.match(
          task.description,
          /bukan percakapan atau kehadiran agent independen/,
        );
        assert.equal(
          (await officeActivity(f.database)).meetings[0].live,
          false,
        );
        await f.database.task.update({
          where: { id: task.id },
          data: { status: "IN_PROGRESS", executionState: "RUNNING" },
        });
        await f.database.agent.update({
          where: { id: "personal-assistant" },
          data: { status: "WORKING", statusUpdatedAt: new Date() },
        });
        assert.equal((await officeActivity(f.database)).meetings[0].live, true);
        await f.database.agent.update({
          where: { id: "personal-assistant" },
          data: { statusUpdatedAt: new Date(Date.now() - 61000) },
        });
        assert.equal(
          (await officeActivity(f.database)).meetings[0].live,
          false,
        );
      },
    );
    await t.test(
      "all-role routines preserve role mapping, idempotency and owner control",
      async () => {
        const payload = {
          clientRequestId: randomUUID(),
          nixRole: "social",
          kind: "AGENT_TASK",
          instruction:
            "Siapkan draft edukasi API berdasarkan sumber yang diberikan.",
          timeOfDay: "09:15",
          timezone: "Asia/Jakarta",
        };
        const send = (body: object) =>
          app.inject({
            method: "POST",
            url: "/api/automation/routines",
            headers,
            payload: body,
          });
        const response = await send(payload);
        assert.equal(response.statusCode, 201, response.body);
        assert.equal(response.json().routine.agentId, "content-creator");
        assert.equal(response.json().routine.nixRole, "social");
        assert.equal((await send(payload)).statusCode, 200);
        assert.equal(
          (await send({ ...payload, nixRole: "growth" })).statusCode,
          409,
        );
        assert.equal(
          (
            await send({
              ...payload,
              clientRequestId: randomUUID(),
              kind: "WORKSPACE_REPORT",
            })
          ).statusCode,
          400,
        );
        const paused = await app.inject({
          method: "PATCH",
          url: `/api/automation/routines/${response.json().routine.id}`,
          headers,
          payload: { expectedVersion: 1, enabled: false },
        });
        assert.equal(paused.statusCode, 200, paused.body);
        assert.equal(paused.json().routine.enabled, false);
        const status = await app.inject({ url: "/api/automation", headers });
        assert(
          status
            .json()
            .routines.some((r: { nixRole: string }) => r.nixRole === "social"),
        );
      },
    );
    await t.test(
      "additional employee records receive a distinct station without inheriting personal activity",
      async () => {
        await f.database.agent.create({
          data: {
            id: "knowledge",
            name: "Operations",
            role: "Operations Assistant",
            department: "Personal",
            description: "Profil tambahan yang terkonfirmasi.",
            openclawAgentId: "main",
            status: "UNKNOWN",
          },
        });
        const response = await app.inject({ url: "/api/workspace", headers });
        const snapshot = response.json() as WorkspaceSnapshot;
        const stations = stationsForEmployees(snapshot.employees);
        assert.equal(stations.length, 8);
        assert.equal(
          new Set(stations.map((s) => JSON.stringify(s.position))).size,
          8,
        );
        const station = stations.find((s) => s.employeeId === "knowledge")!;
        assert.equal(station.command, undefined);
        assert.equal(
          stationActivity(station, snapshot).employeeId,
          "knowledge",
        );
        assert.equal(stationActivity(station, snapshot).status, "UNKNOWN");
      },
    );
    await t.test(
      "CEO reports require successful stored results; acknowledgement is authorized, revision-bound, atomic and idempotent",
      async () => {
        const task = await f.database.task.create({
          data: {
            title: "Laporan konten selesai",
            assignedAgentId: "content-creator",
            nixRole: "social",
            status: "COMPLETED",
            executionState: "SUCCEEDED",
            result: "Tiga ide konten berdasarkan brief pemilik.",
          },
        });
        const incomplete = await f.database.task.create({
          data: {
            title: "Belum berhasil",
            assignedAgentId: "content-creator",
            nixRole: "social",
            status: "COMPLETED",
            executionState: "FAILED",
            result: "Bukan hasil sukses",
          },
        });
        await f.database.task.create({
          data: {
            title: "Belum ada hasil",
            assignedAgentId: "content-creator",
            nixRole: "social",
            status: "COMPLETED",
            executionState: "SUCCEEDED",
            result: "   ",
          },
        });
        let office = await officeActivity(f.database);
        assert.deepEqual(
          office.reports.map((r) => r.taskId),
          [task.id],
        );
        const endpoint = `/api/office/reports/${task.id}/acknowledge`;
        const ack = (
          revision: string,
          requestHeaders = headers,
          url = endpoint,
        ) =>
          app.inject({
            method: "POST",
            url,
            headers: requestHeaders,
            payload: { revision },
          });
        const revision = office.reports[0].revision;
        assert.equal(
          (await ack(revision, { ...headers, cookie: "" })).statusCode,
          401,
        );
        assert.equal(
          (
            await ack(revision, {
              ...headers,
              origin: "https://foreign.example.test",
            })
          ).statusCode,
          403,
        );
        assert.equal((await ack("invalid")).statusCode, 400);
        assert.equal(
          (
            await ack(
              revision,
              headers,
              `/api/office/reports/${incomplete.id}/acknowledge`,
            )
          ).statusCode,
          409,
        );
        await f.database.task.update({
          where: { id: task.id },
          data: { result: "Hasil terbaru yang harus dibaca ulang." },
        });
        assert.equal((await ack(revision)).statusCode, 409);
        office = await officeActivity(f.database);
        const currentRevision = office.reports[0].revision;
        const snapshot = (
          await app.inject({ url: "/api/workspace", headers })
        ).json() as WorkspaceSnapshot;
        assert.equal(reportingStation(snapshot)?.report.taskId, task.id);
        const busy = await f.database.task.create({
          data: {
            title: "Kerja baru social",
            assignedAgentId: "content-creator",
            nixRole: "social",
            status: "ASSIGNED",
            executionState: "QUEUED",
          },
        });
        const queuedSnapshot = (
          await app.inject({ url: "/api/workspace", headers })
        ).json() as WorkspaceSnapshot;
        assert.equal(reportingStation(queuedSnapshot), null);
        await f.database.task.update({
          where: { id: busy.id },
          data: { executionState: "CANCELLED" },
        });
        await f.database.$executeRawUnsafe(
          "CREATE TRIGGER fail_report_audit BEFORE INSERT ON ActivityLog WHEN NEW.activityType = 'CEO_REPORT_ACKNOWLEDGED' BEGIN SELECT RAISE(ABORT, 'fixture report audit failure'); END;",
        );
        assert.equal((await ack(currentRevision)).statusCode, 500);
        assert.equal(
          await f.database.taskEvent.count({
            where: { taskId: task.id, eventType: "CEO_REPORT_ACKNOWLEDGED" },
          }),
          0,
        );
        assert.equal((await officeActivity(f.database)).reports.length, 1);
        await f.database.$executeRawUnsafe("DROP TRIGGER fail_report_audit;");
        assert.equal((await ack(currentRevision)).statusCode, 200);
        assert.equal((await ack(currentRevision)).statusCode, 200);
        assert.equal((await officeActivity(f.database)).reports.length, 0);
        assert.equal(
          await f.database.taskEvent.count({
            where: { taskId: task.id, eventType: "CEO_REPORT_ACKNOWLEDGED" },
          }),
          1,
        );
        assert.equal(
          await f.database.activityLog.count({
            where: { taskId: task.id, activityType: "CEO_REPORT_ACKNOWLEDGED" },
          }),
          1,
        );
        const after = await f.database.task.findUniqueOrThrow({
          where: { id: task.id },
        });
        assert.equal(after.status, "COMPLETED");
        assert.equal(after.threadsPublishRequested, false);
      },
    );
    await t.test(
      "an audit failure rolls back the briefing, task, and event",
      async () => {
        const before = {
          tasks: await f.database.task.count(),
          meetings: await f.database.meeting.count(),
          events: await f.database.taskEvent.count(),
        };
        await f.database.$executeRawUnsafe(
          "CREATE TRIGGER fail_meeting_audit BEFORE INSERT ON ActivityLog WHEN NEW.activityType = 'BRIEFING_REQUESTED' BEGIN SELECT RAISE(ABORT, 'fixture audit failure'); END;",
        );
        assert.equal((await post(input())).statusCode, 500);
        assert.equal(await f.database.task.count(), before.tasks);
        assert.equal(await f.database.meeting.count(), before.meetings);
        assert.equal(await f.database.taskEvent.count(), before.events);
      },
    );
  } finally {
    await app.close();
    await f.database.$disconnect();
  }
});
