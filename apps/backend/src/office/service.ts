import type { Database } from "@nix/database";
import { nixRoles, meetingSchema } from "@nix/shared";
import type { AutomationService } from "../automation/service.ts";
import type { FastifyInstance } from "fastify";
import { verifiedEmployee } from "../automation/status.ts";
import { WorkspaceError } from "../routes/core.ts";
import { createHash } from "node:crypto";
import { z } from "zod";

function reportRevision(task: {
  id: string;
  result: string | null;
  openclawRunId: string | null;
}) {
  return createHash("sha256")
    .update(JSON.stringify([task.id, task.openclawRunId, task.result]))
    .digest("hex");
}

/** Read role-scoped evidence, including tasks older than the overview's 100 rows. */
export async function officeActivity(database: Database) {
  return database.$transaction(async (tx) => {
    const employees = await tx.agent.findMany({ orderBy: { id: "asc" } });
    const keys = [
      ...nixRoles
        .filter((r) => employees.some((e) => e.id === r.employeeId))
        .map((r) => ({ key: r.command as string, employeeId: r.employeeId })),
      ...employees
        .filter((e) => !nixRoles.some((r) => r.employeeId === e.id))
        .map((e) => ({ key: e.id, employeeId: e.id })),
    ];
    const roles = [];
    for (const role of keys) {
      const primary =
        nixRoles.find((r) => r.employeeId === role.employeeId)?.command ===
        role.key;
      const where = {
        assignedAgentId: role.employeeId,
        OR: [
          { nixRole: role.key },
          ...(primary || !nixRoles.some((r) => r.command === role.key)
            ? [{ nixRole: null }]
            : []),
        ],
      };
      const active = await tx.task.findFirst({
        where: {
          ...where,
          executionState: {
            in: ["RUNNING", "SCHEDULED", "DISPATCHING", "QUEUED"],
          },
        },
        orderBy: [{ executionRequestedAt: "asc" }, { createdAt: "asc" }],
      });
      const task =
        active ??
        (await tx.task.findFirst({
          where,
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        }));
      const counts = await tx.task.groupBy({
        by: ["status"],
        where,
        _count: true,
      });
      const employee = verifiedEmployee(
        employees.find((e) => e.id === role.employeeId)!,
      );
      const status =
        active?.executionState === "RUNNING" &&
        ["WORKING", "THINKING"].includes(employee.status)
          ? employee.status
          : active
            ? "UNKNOWN"
            : task?.executionState === "SUCCEEDED" &&
                task.status === "COMPLETED"
              ? "COMPLETED"
              : task?.executionState === "FAILED"
                ? "ERROR"
                : employee.status === "OFFLINE"
                  ? "OFFLINE"
                  : "UNKNOWN";
      roles.push({
        ...role,
        status,
        evidenceExpiresAt: employee.statusUpdatedAt
          ? new Date(employee.statusUpdatedAt.getTime() + 60000)
          : null,
        queued: counts
          .filter((c) =>
            ["BACKLOG", "ASSIGNED", "REVIEW", "BLOCKED"].includes(c.status),
          )
          .reduce((sum, c) => sum + c._count, 0),
        completed: counts.find((c) => c.status === "COMPLETED")?._count ?? 0,
        task: task
          ? {
              id: task.id,
              title: task.title,
              status: task.status,
              executionState: task.executionState,
            }
          : null,
      });
    }
    const records = await tx.meeting.findMany({
      orderBy: { createdAt: "desc" },
      take: 12,
      include: { task: true },
    });
    const facilitator = employees.find((e) => e.id === "personal-assistant");
    const meetings = records.map((m) => ({
      id: m.id,
      taskId: m.taskId,
      topic: m.topic,
      agenda: m.agenda,
      participants: JSON.parse(m.participants) as string[],
      createdAt: m.createdAt,
      status: m.task.status,
      executionState: m.task.executionState,
      live:
        m.task.executionState === "RUNNING" &&
        !!facilitator &&
        ["WORKING", "THINKING"].includes(verifiedEmployee(facilitator).status),
      evidenceExpiresAt: facilitator?.statusUpdatedAt
        ? new Date(facilitator.statusUpdatedAt.getTime() + 60000)
        : null,
    }));
    const completed = await tx.task.findMany({
      where: {
        status: "COMPLETED",
        executionState: "SUCCEEDED",
        result: { not: null },
        assignedAgentId: { not: null },
        events: { none: { eventType: "CEO_REPORT_ACKNOWLEDGED" } },
      },
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: 40,
      select: {
        id: true,
        title: true,
        result: true,
        assignedAgentId: true,
        nixRole: true,
        openclawRunId: true,
        updatedAt: true,
        events: {
          where: { eventType: { in: ["AGENT_FINISHED", "ROUTINE_FINISHED"] } },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { createdAt: true },
        },
      },
    });
    const reports = completed
      .filter((t) => t.result?.trim())
      .map((t) => ({
        taskId: t.id,
        revision: reportRevision(t),
        employeeId: t.assignedAgentId!,
        roleKey:
          t.nixRole ??
          nixRoles.find((r) => r.employeeId === t.assignedAgentId)?.command ??
          t.assignedAgentId!,
        title: t.title,
        excerpt: t.result!.trim().slice(0, 500),
        completedAt: t.events[0]?.createdAt ?? t.updatedAt,
      }));
    return { roles, meetings, reports };
  });
}

export function registerOfficeRoutes(
  app: FastifyInstance,
  database: Database,
  automation: AutomationService,
) {
  app.post("/api/office/reports/:taskId/acknowledge", async (request) => {
    const { taskId } = z
      .object({ taskId: z.string().min(1).max(160) })
      .parse(request.params);
    const { revision } = z
      .object({ revision: z.string().regex(/^[a-f0-9]{64}$/) })
      .strict()
      .parse(request.body);
    await database.$transaction(async (tx) => {
      const task = await tx.task.findUnique({ where: { id: taskId } });
      if (!task) throw new WorkspaceError(404, "Laporan tidak ditemukan.");
      if (
        task.status !== "COMPLETED" ||
        task.executionState !== "SUCCEEDED" ||
        !task.result?.trim() ||
        !task.assignedAgentId
      )
        throw new WorkspaceError(
          409,
          "Tugas belum memiliki hasil eksekusi yang berhasil.",
        );
      if (reportRevision(task) !== revision)
        throw new WorkspaceError(
          409,
          "Hasil tugas berubah. Perbarui dan baca laporan terbaru.",
        );
      const existing = await tx.taskEvent.findFirst({
        where: { taskId, eventType: "CEO_REPORT_ACKNOWLEDGED" },
      });
      if (existing) return;
      await tx.taskEvent.create({
        data: {
          id: `ceo-report-${taskId}`,
          taskId,
          eventType: "CEO_REPORT_ACKNOWLEDGED",
          description: `Laporan hasil ditinjau pimpinan; revisi ${revision}.`,
        },
      });
      await tx.activityLog.create({
        data: {
          taskId,
          agentId: task.assignedAgentId,
          activityType: "CEO_REPORT_ACKNOWLEDGED",
          details: `Pemilik ${request.owner!.id} meninjau laporan hasil. Ini bukan persetujuan publikasi atau tindakan eksternal.`,
        },
      });
    });
    automation.events.emit("change");
    return { acknowledged: true };
  });
  app.post(
    "/api/office/meetings",
    { config: { rateLimit: { max: 6, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const input = meetingSchema.parse(request.body);
      const participants = [...input.participants].sort();
      const existing = await database.task.findUnique({
        where: { clientRequestId: input.clientRequestId },
        include: { meeting: true },
      });
      if (existing) {
        if (
          !existing.meeting ||
          existing.meeting.topic !== input.topic ||
          existing.meeting.agenda !== input.agenda ||
          existing.meeting.participants !== JSON.stringify(participants)
        )
          throw new WorkspaceError(
            409,
            "Identitas permintaan sudah digunakan untuk briefing lain.",
          );
        return { taskId: existing.id, meetingId: existing.meeting.id };
      }
      let execution;
      try {
        execution = await automation.enqueueData("personal-assistant", true);
      } catch {
        throw new WorkspaceError(
          409,
          "Siapkan eksekusi dan Telegram pribadi sebelum menjalankan briefing.",
        );
      }
      const result = await database.$transaction(async (tx) => {
        const supported = nixRoles.filter((r) =>
          participants.includes(r.command),
        );
        const employees = await tx.agent.findMany({
          where: { id: { in: supported.map((r) => r.employeeId) } },
        });
        if (
          supported.some(
            (r) =>
              !employees.some(
                (e) =>
                  e.id === r.employeeId &&
                  e.openclawAgentId === automation.config.openclaw.agentId,
              ),
          )
        )
          throw new WorkspaceError(
            409,
            "Salah satu peran belum memiliki mapping employee yang siap.",
          );
        const description = [
          "Jalankan satu briefing internal Nix yang mewakili beberapa perspektif peran. Ini satu proses sintesis, bukan percakapan atau kehadiran agent independen. Jangan mengarang dialog, peserta yang berbicara, atau persetujuan mereka.",
          ...supported.map((r) => `${r.name}: ${r.responsibilities}`),
          `TOPIK: ${input.topic}`,
          `AGENDA DAN DATA PEMILIK:\n${input.agenda}`,
          "Keluarkan notulen: sumber/data tersedia, pandangan tiap peran, fakta vs asumsi, rekomendasi keputusan, pertanyaan terbuka, dan action items dengan peran penanggung jawab usulan. Keputusan belum disetujui pemilik. Jangan membuat tugas turunan, jadwal, publikasi, atau komunikasi eksternal otomatis. Jangan mengklaim mengakses Vault bila tidak ada bukti tool.",
        ].join("\n\n");
        const task = await tx.task.create({
          data: {
            clientRequestId: input.clientRequestId,
            title: `Briefing: ${input.topic}`.slice(0, 160),
            description,
            assignedAgentId: "personal-assistant",
            nixRole: "personal",
            source: "MEETING",
            status: "ASSIGNED",
            telegramDeliveryRequested: true,
            ...execution,
          },
        });
        const meeting = await tx.meeting.create({
          data: {
            taskId: task.id,
            topic: input.topic,
            agenda: input.agenda,
            participants: JSON.stringify(participants),
          },
        });
        await tx.taskEvent.create({
          data: {
            taskId: task.id,
            eventType: "BRIEFING_REQUESTED",
            description:
              "Pemilik mengotorisasi satu briefing lintas perspektif; menunggu eksekusi OpenClaw.",
          },
        });
        await tx.activityLog.create({
          data: {
            taskId: task.id,
            agentId: "personal-assistant",
            activityType: "BRIEFING_REQUESTED",
            details: `Briefing ${input.topic}; peran: ${participants.join(", ")}.`,
          },
        });
        return { taskId: task.id, meetingId: meeting.id };
      });
      automation.events.emit("change");
      automation.wake();
      return reply.code(201).send(result);
    },
  );
}
