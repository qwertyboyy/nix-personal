import type { FastifyInstance } from "fastify";
import type { Database } from "@nix/database";
import { routineSchema, updateRoutineSchema, nixRole } from "@nix/shared";
import { WorkspaceError } from "../routes/core.ts";
import type { AutomationService } from "./service.ts";
import { z } from "zod";

export function registerAutomationRoutes(
  app: FastifyInstance,
  database: Database,
  automation: AutomationService,
) {
  app.addHook("preClose", async () => {
    automation.events.emit("closing");
  });
  app.get("/api/automation", () => automation.status());
  app.post<{ Params: { id: string } }>(
    "/api/tasks/:id/execute",
    async (request) => {
      const { expectedUpdatedAt } = z
        .object({ expectedUpdatedAt: z.iso.datetime({ offset: true }) })
        .strict()
        .parse(request.body);
      const existing = await database.task.findUnique({
        where: { id: request.params.id },
      });
      if (!existing) throw new WorkspaceError(404, "Tugas tidak ditemukan.");
      if (existing.executionState !== "NONE") return { task: existing };
      if (
        !existing.assignedAgentId ||
        ["COMPLETED", "CANCELLED", "IN_PROGRESS"].includes(existing.status)
      )
        throw new WorkspaceError(409, "Tugas tidak dapat dimasukkan antrean.");
      let execution;
      try {
        execution = await automation.enqueueData(
          existing.assignedAgentId,
          true,
        );
      } catch {
        throw new WorkspaceError(
          409,
          "Setup eksekusi atau Telegram employee belum siap.",
        );
      }
      const task = await database.$transaction(async (tx) => {
        const changed = await tx.task.updateMany({
          where: {
            id: existing.id,
            updatedAt: new Date(expectedUpdatedAt),
            executionState: "NONE",
          },
          data: { ...execution, status: "ASSIGNED" },
        });
        if (!changed.count)
          throw new WorkspaceError(
            409,
            "Tugas sudah berubah. Muat ulang detail.",
          );
        await tx.taskEvent.create({
          data: {
            taskId: existing.id,
            eventType: "EXECUTION_REQUESTED",
            description:
              "Pemilik memasukkan tugas ke antrean eksekusi OpenClaw.",
          },
        });
        await tx.activityLog.create({
          data: {
            taskId: existing.id,
            agentId: existing.assignedAgentId,
            activityType: "EXECUTION_REQUESTED",
            details: `Eksekusi diminta: ${existing.title}`,
          },
        });
        return tx.task.findUniqueOrThrow({ where: { id: existing.id } });
      });
      automation.wake();
      return { task };
    },
  );
  app.post<{ Params: { id: string } }>(
    "/api/tasks/:id/cancel-queue",
    async (request) => {
      z.object({})
        .strict()
        .parse(request.body ?? {});
      const task = await database.$transaction(async (tx) => {
        const changed = await tx.task.updateMany({
          where: { id: request.params.id, executionState: "QUEUED" },
          data: { executionState: "CANCELLED", status: "CANCELLED" },
        });
        if (!changed.count)
          throw new WorkspaceError(
            409,
            "Tugas sudah dikirim atau tidak berada dalam antrean. Pembatalan belum dikonfirmasi.",
          );
        await tx.taskEvent.create({
          data: {
            taskId: request.params.id,
            eventType: "QUEUE_CANCELLED",
            description:
              "Pemilik membatalkan tugas sebelum dikirim ke Gateway.",
          },
        });
        return tx.task.findUniqueOrThrow({ where: { id: request.params.id } });
      });
      automation.events.emit("change");
      return { task };
    },
  );
  app.post(
    "/api/automation/routines",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const input = routineSchema.parse(request.body);
      const agentId =
        nixRole(input.nixRole)?.employeeId ?? "personal-assistant";
      if (
        input.kind === "WORKSPACE_REPORT" &&
        input.nixRole &&
        input.nixRole !== "personal"
      )
        throw new WorkspaceError(
          400,
          "Laporan workspace standar tersedia pada peran personal.",
        );
      if (input.clientRequestId) {
        const existing = await database.routine.findUnique({
          where: { clientRequestId: input.clientRequestId },
        });
        if (existing) {
          if (
            existing.instruction !== input.instruction ||
            existing.agentId !== agentId ||
            existing.nixRole !== (input.nixRole ?? null) ||
            existing.kind !== input.kind ||
            existing.timeOfDay !== input.timeOfDay ||
            existing.timezone !== input.timezone
          )
            throw new WorkspaceError(
              409,
              "Identitas permintaan sudah dipakai untuk rutinitas berbeda.",
            );
          return { routine: existing };
        }
      }
      const status = await automation.status();
      if (!status.enabled)
        throw new WorkspaceError(
          409,
          "Eksekusi belum diaktifkan pada server. Jalankan setup automation terlebih dahulu.",
        );
      if (!status.telegramConfigured)
        throw new WorkspaceError(
          409,
          "Telegram pribadi belum dikonfirmasi melalui setup server.",
        );
      const employee = await database.agent.findUnique({
        where: { id: agentId },
      });
      if (
        !employee ||
        employee.openclawAgentId !== automation.config.openclaw.agentId
      )
        throw new WorkspaceError(409, "Mapping employee belum siap.");
      const routine = await database.$transaction(async (tx) => {
        if ((await tx.routine.count()) >= 20)
          throw new WorkspaceError(
            409,
            "Maksimal 20 rutinitas. Nonaktifkan/tinjau rutinitas yang sudah ada.",
          );
        if (
          input.kind === "WORKSPACE_REPORT" &&
          (await tx.routine.findUnique({
            where: { id: "daily-workspace-report" },
          }))
        )
          throw new WorkspaceError(
            409,
            "Laporan harian sudah terdaftar. Gunakan kontrol rutinitas yang ada.",
          );
        const record = await tx.routine.create({
          data: {
            ...input,
            ...(input.kind === "WORKSPACE_REPORT"
              ? { id: "daily-workspace-report" }
              : {}),
            agentId,
          },
        });
        await tx.activityLog.create({
          data: {
            agentId,
            activityType: "ROUTINE_CREATED",
            details: `Pemilik mengotorisasi rutinitas harian ${input.timeOfDay} (${input.timezone}) ke Telegram pribadi yang telah dikonfirmasi.`,
          },
        });
        return record;
      });
      automation.wake();
      return reply.code(201).send({ routine });
    },
  );
  app.patch<{ Params: { id: string } }>(
    "/api/automation/routines/:id",
    async (request) => {
      const input = updateRoutineSchema.parse(request.body);
      if (!automation.config.executionEnabled)
        throw new WorkspaceError(
          409,
          "Sinkronisasi automation sedang nonaktif. Jeda jadwal melalui OpenClaw existing atau aktifkan kembali worker sebelum mengubah rutinitas.",
        );
      const routine = await database.$transaction(async (tx) => {
        const existing = await tx.routine.findUnique({
          where: { id: request.params.id },
        });
        if (!existing)
          throw new WorkspaceError(404, "Rutinitas tidak ditemukan.");
        if (existing.version !== input.expectedVersion)
          throw new WorkspaceError(
            409,
            "Rutinitas sudah berubah. Muat ulang sebelum menyimpan.",
          );
        const record = await tx.routine.update({
          where: { id: existing.id },
          data: { enabled: input.enabled, version: { increment: 1 } },
        });
        await tx.activityLog.create({
          data: {
            agentId: existing.agentId,
            activityType: "ROUTINE_UPDATED",
            details: `Pemilik meminta rutinitas ${input.enabled ? "diaktifkan" : "dijeda"}; menunggu konfirmasi scheduler.`,
          },
        });
        return record;
      });
      automation.wake();
      return { routine };
    },
  );
  app.get("/api/automation/events", async (request, reply) => {
    void request;
    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    reply.raw.write(": connected\n\n");
    const send = () => {
      if (!reply.raw.destroyed) reply.raw.write("event: change\ndata: {}\n\n");
    };
    automation.events.on("change", send);
    const end = () => reply.raw.end();
    automation.events.on("closing", end);
    const keepalive = setInterval(() => {
      if (!reply.raw.destroyed) reply.raw.write(": keepalive\n\n");
    }, 25000);
    keepalive.unref();
    reply.raw.once("close", () => {
      clearInterval(keepalive);
      automation.events.off("change", send);
      automation.events.off("closing", end);
    });
  });
}
