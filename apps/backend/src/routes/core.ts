import { createHash } from "node:crypto";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { Database, Transaction } from "@nix/database";
import type { AutomationService } from "../automation/service.ts";
import type { ThreadsService } from "../threads/service.ts";
import { verifiedEmployee } from "../automation/status.ts";
import {
  approvalActions,
  approvalPayloadSchema,
  approvalQuerySchema,
  createTaskSchema,
  decideApprovalSchema,
  manualTaskStatusSchema,
  requestApprovalSchema,
  taskQuerySchema,
  taskStatuses,
  updateEmployeeSchema,
  updateTaskSchema,
  nixRole,
} from "@nix/shared";

export class WorkspaceError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}
const fail = (code: number, message: string): never => {
  throw new WorkspaceError(code, message);
};
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function employeeVersion(employee: {
  name: string;
  role: string;
  description: string;
  department: string;
}) {
  return hash([
    employee.name,
    employee.role,
    employee.description,
    employee.department,
  ]);
}
const taskInclude = {
  assignedAgent: { select: { id: true, name: true, role: true } },
  threadsPublication: {
    select: {
      state: true,
      username: true,
      text: true,
      permalink: true,
      error: true,
    },
  },
} as const;
type TaskRecord = NonNullable<
  Awaited<ReturnType<Database["task"]["findUnique"]>>
>;
function editable(task: TaskRecord) {
  if (task.executionState !== "NONE")
    fail(
      409,
      "Tugas sudah masuk antrean otomatis. Perubahan manual tidak dapat mengganti eksekusi atau hasil agent.",
    );
  if (["COMPLETED", "CANCELLED"].includes(task.status))
    fail(409, "Tugas sudah selesai atau dibatalkan.");
  if (task.openclawRunId || task.status === "IN_PROGRESS")
    fail(
      409,
      "Tugas memiliki eksekusi agent. Perubahan membutuhkan kendali eksekusi yang belum tersedia.",
    );
}
function checkVersion(task: TaskRecord, expected: string) {
  if (task.updatedAt.getTime() !== new Date(expected).getTime())
    fail(409, "Tugas sudah berubah. Muat ulang detail sebelum menyimpan.");
}
const nextDate = (task: TaskRecord) =>
  new Date(Math.max(Date.now(), task.updatedAt.getTime() + 1));
type ApprovalRecord = NonNullable<
  Awaited<ReturnType<Database["approval"]["findUnique"]>>
>;
export function approvalHash(approval: ApprovalRecord) {
  return hash([
    approval.id,
    approval.actionType,
    approval.taskId,
    approval.agentId,
    approval.payload,
  ]);
}
function parsePayload(value: string) {
  try {
    const parsed = approvalPayloadSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Shared decision policy for dashboard sessions and owner-only Telegram commands. */
export async function decideWorkspaceApproval(
  tx: Transaction,
  id: string,
  input: {
    decision: "APPROVED" | "REJECTED";
    expectedPayloadHash: string;
  },
) {
  const approval = await tx.approval.findUnique({ where: { id } });
  if (!approval) return fail(404, "Approval tidak ditemukan.");
  if (approval.status !== "PENDING")
    return fail(409, "Approval sudah diputuskan. Muat ulang daftar.");
  if (approvalHash(approval) !== input.expectedPayloadHash)
    return fail(
      409,
      "Draft sudah berubah. Tinjau ulang sebelum mengambil keputusan.",
    );
  const payload = parsePayload(approval.payload);
  const task = approval.taskId
    ? await tx.task.findUnique({ where: { id: approval.taskId } })
    : null;
  const expired =
    input.decision === "APPROVED" &&
    (!approvalActions.some((action) => action === approval.actionType) ||
      !payload ||
      !task ||
      task.updatedAt.toISOString() !== payload.taskUpdatedAt ||
      Boolean(task.openclawRunId) ||
      ["COMPLETED", "CANCELLED", "IN_PROGRESS"].includes(task.status));
  const status = expired ? ("EXPIRED" as const) : input.decision;
  await tx.approval.update({
    where: { id },
    data: { status, approvedAt: status === "APPROVED" ? new Date() : null },
  });
  const description = expired
    ? "Draft kedaluwarsa karena konteks tugas berubah. Buat draft baru."
    : `Pemilik ${status === "APPROVED" ? "menyetujui" : "menolak"} draft ${approval.actionType}. Keputusan dicatat; tindakan belum dieksekusi.`;
  if (task)
    await tx.taskEvent.create({
      data: { taskId: task.id, eventType: `APPROVAL_${status}`, description },
    });
  await tx.activityLog.create({
    data: {
      taskId: approval.taskId,
      agentId: approval.agentId,
      activityType: `APPROVAL_${status}`,
      details: `${task?.title ?? "Approval"}: ${description}`,
    },
  });
  return { status, expired, executed: false };
}

export function registerCoreRoutes(
  app: FastifyInstance,
  database: Database,
  automation: AutomationService,
  threads: ThreadsService,
) {
  app.get<{ Params: { id: string } }>(
    "/api/employees/:id/workspace",
    async (request) => {
      const id = request.params.id;
      const query = z
        .object({ role: z.string().max(30).optional() })
        .strict()
        .parse(request.query);
      const capability = nixRole(query.role);
      if (query.role && (!capability || capability.employeeId !== id))
        return fail(400, "Peran tidak cocok dengan employee.");
      const scoped = {
        assignedAgentId: id,
        ...(capability
          ? {
              OR: [
                { nixRole: capability.command },
                ...(["knowledge", "growth"].includes(capability.command)
                  ? []
                  : [{ nixRole: null }]),
              ],
            }
          : {}),
      };
      const result = await database.$transaction(async (tx) => {
        const employee = await tx.agent.findUnique({
          where: { id },
          include: { _count: { select: { tasks: true } } },
        });
        if (!employee) return fail(404, "Employee tidak ditemukan.");
        const tasks = await tx.task.findMany({
          where: scoped,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
          include: taskInclude,
        });
        const activeTasks = await tx.task.count({
          where: {
            ...scoped,
            status: { notIn: ["COMPLETED", "CANCELLED", "FAILED"] },
          },
        });
        const completedTasks = await tx.task.count({
          where: { ...scoped, status: "COMPLETED" },
        });
        const pendingApprovals = await tx.approval.count({
          where: {
            agentId: id,
            status: "PENDING",
            ...(capability ? { task: { is: scoped } } : {}),
          },
        });
        const activity = await tx.activityLog.findMany({
          where: {
            agentId: id,
            ...(capability ? { task: { is: scoped } } : {}),
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
          select: {
            id: true,
            activityType: true,
            details: true,
            createdAt: true,
          },
        });
        const projects = await tx.project.findMany({
          where: { tasks: { some: scoped } },
          take: 20,
          select: { id: true, name: true, status: true },
        });
        return {
          employee: {
            ...verifiedEmployee(employee),
            version: employeeVersion(employee),
          },
          tasks,
          stats: {
            totalTasks: await tx.task.count({ where: scoped }),
            activeTasks,
            completedTasks,
            pendingApprovals,
          },
          activity,
          projects,
          lastActivityAt: activity[0]?.createdAt ?? null,
        };
      });
      return result;
    },
  );
  app.patch<{ Params: { id: string } }>(
    "/api/employees/:id",
    async (request) => {
      const { expectedVersion, ...input } = updateEmployeeSchema.parse(
        request.body,
      );
      const employee = await database.$transaction(async (tx) => {
        const existing = await tx.agent.findUnique({
          where: { id: request.params.id },
        });
        if (!existing) return fail(404, "Employee tidak ditemukan.");
        if (employeeVersion(existing) !== expectedVersion)
          return fail(
            409,
            "Profil sudah berubah. Muat ulang sebelum menyimpan.",
          );
        if (employeeVersion(existing) === employeeVersion(input))
          return existing;
        const updated = await tx.agent.update({
          where: { id: existing.id },
          data: input,
        });
        await tx.activityLog.create({
          data: {
            agentId: existing.id,
            activityType: "EMPLOYEE_UPDATED",
            details: `Pemilik memperbarui profil ${existing.name}: ${input.name} (${input.department}).`,
          },
        });
        return updated;
      });
      return { employee: { ...employee, version: employeeVersion(employee) } };
    },
  );

  app.get("/api/tasks", async (request) => {
    const query = taskQuerySchema.parse(request.query);
    const where = taskWhere(query);
    const [tasks, total] = await database.$transaction([
      database.task.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * 20,
        take: 20,
        include: taskInclude,
      }),
      database.task.count({ where }),
    ]);
    return { tasks, total, page: query.page, pageSize: 20 };
  });

  app.get("/api/tasks/board", async (request) => {
    const query = taskQuerySchema.parse(request.query);
    const where = taskWhere(query);
    const columns = await database.$transaction(async (tx) => {
      const counts = await tx.task.groupBy({
        by: ["status"],
        where,
        _count: { _all: true },
      });
      const columns = [];
      for (const status of taskStatuses) {
        const tasks = await tx.task.findMany({
          where: { AND: [where, { status }] },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
          include: taskInclude,
        });
        columns.push({
          status,
          tasks,
          total:
            counts.find((entry) => entry.status === status)?._count._all ?? 0,
        });
      }
      return columns;
    });
    return { columns };
  });

  app.get<{ Params: { id: string } }>("/api/tasks/:id", async (request) => {
    const task = await database.task.findUnique({
      where: { id: request.params.id },
      include: {
        ...taskInclude,
        events: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100 },
        _count: { select: { events: true } },
      },
    });
    if (!task) return fail(404, "Tugas tidak ditemukan.");
    const { _count, ...data } = task;
    return { task: { ...data, eventCount: _count.events } };
  });

  app.post("/api/tasks", async (request, reply) => {
    const { execute, publishToThreads, ...input } = createTaskSchema.parse(
      request.body,
    );
    if (
      input.nixRole &&
      nixRole(input.nixRole)?.employeeId !== input.assignedAgentId
    )
      return fail(400, "Peran tidak cocok dengan employee yang dipilih.");
    if (
      publishToThreads &&
      (input.assignedAgentId !== "content-creator" || execute === false)
    )
      return fail(
        400,
        "Posting langsung hanya tersedia untuk tugas Content Creator yang dijalankan.",
      );
    if (input.clientRequestId) {
      const existing = await database.task.findUnique({
        where: { clientRequestId: input.clientRequestId },
        include: { threadsPublication: true },
      });
      if (existing) {
        if (
          existing.title !== input.title ||
          existing.description !== input.description ||
          existing.assignedAgentId !== input.assignedAgentId ||
          existing.nixRole !== (input.nixRole ?? null) ||
          existing.priority !== input.priority ||
          existing.threadsPublishRequested !== Boolean(publishToThreads) ||
          (existing.threadsPublication &&
            (existing.threadsPublication.userId !== request.owner!.id ||
              existing.threadsPublication.accountGeneration !==
                publishToThreads?.connectionVersion)) ||
          (existing.deadline?.toISOString() ?? null) !==
            (input.deadline ? new Date(input.deadline).toISOString() : null)
        )
          return fail(
            409,
            "Identitas permintaan sudah dipakai untuk tugas berbeda.",
          );
        const { threadsPublication: _publication, ...task } = existing;
        void _publication;
        return { task };
      }
    }
    if (execute === true && !input.assignedAgentId)
      return fail(400, "Pilih employee untuk menjalankan tugas.");
    if (
      publishToThreads &&
      !(await threads.status(request.owner!.id)).configured
    )
      return fail(409, "Koneksi Threads belum disiapkan pada server.");
    let execution = {};
    try {
      if (input.assignedAgentId)
        execution = await automation.enqueueData(
          input.assignedAgentId,
          publishToThreads ? true : execute,
        );
    } catch (error) {
      return fail(
        409,
        error instanceof Error && error.message === "TELEGRAM_NOT_CONFIGURED"
          ? "Konfirmasi Telegram pribadi Nix melalui setup automation server terlebih dahulu."
          : "Eksekusi belum siap. Periksa setup automation, koneksi, dan mapping employee.",
      );
    }
    const task = await database.$transaction(async (tx) => {
      const account = publishToThreads
        ? await tx.threadsAccount.findUnique({
            where: { userId: request.owner!.id },
          })
        : null;
      if (
        publishToThreads &&
        (!account?.encryptedToken ||
          !account.threadsUserId ||
          !account.username ||
          account.reconnectRequired ||
          !account.expiresAt ||
          account.expiresAt.getTime() <= Date.now() ||
          account.generation !== publishToThreads.connectionVersion)
      )
        return fail(
          409,
          "Koneksi Threads berubah atau belum aktif. Muat ulang akun sebelum memberi tugas posting.",
        );
      if (
        publishToThreads &&
        !(JSON.parse(account!.grantedScopes) as string[]).includes(
          "threads_content_publish",
        )
      )
        return fail(
          409,
          "Token belum memiliki threads_content_publish. Tambahkan izin posting di Meta dan perbarui token melalui tool koneksi.",
        );
      if (
        input.assignedAgentId &&
        !(await tx.agent.findUnique({ where: { id: input.assignedAgentId } }))
      )
        return fail(400, "Employee tidak ditemukan.");
      const created = await tx.task.create({
        data: {
          ...input,
          ...execution,
          threadsPublishRequested: Boolean(publishToThreads),
          deadline: input.deadline ? new Date(input.deadline) : null,
          status: input.assignedAgentId ? "ASSIGNED" : "BACKLOG",
        },
      });
      if (publishToThreads && account) {
        await tx.threadsPublication.create({
          data: {
            taskId: created.id,
            userId: request.owner!.id,
            accountGeneration: account.generation,
            threadsUserId: account.threadsUserId!,
            username: account.username!,
          },
        });
        await tx.taskEvent.create({
          data: {
            taskId: created.id,
            eventType: "THREADS_PUBLISH_AUTHORIZED",
            description:
              "Pemilik mengotorisasi satu posting teks hasil tugas ini ke akun Threads yang terhubung, tanpa approval tambahan.",
          },
        });
      }
      await tx.taskEvent.create({
        data: {
          taskId: created.id,
          eventType: "CREATED",
          description:
            "executionState" in execution
              ? "Pemilik memberi tugas; masuk antrean persisten untuk dieksekusi OpenClaw."
              : "Tugas dibuat oleh pemilik. Belum dikirim ke OpenClaw.",
        },
      });
      await tx.activityLog.create({
        data: {
          taskId: created.id,
          agentId: created.assignedAgentId,
          activityType: "TASK_CREATED",
          details: `Tugas dibuat: ${created.title}`,
        },
      });
      return created;
    });
    automation.wake();
    return reply.code(201).send({ task });
  });

  app.patch<{ Params: { id: string } }>("/api/tasks/:id", async (request) => {
    const { expectedUpdatedAt, ...input } = updateTaskSchema.parse(
      request.body,
    );
    let assignmentExecution = {};
    if (input.assignedAgentId) {
      try {
        assignmentExecution = await automation.enqueueData(
          input.assignedAgentId,
          undefined,
        );
      } catch {
        return fail(409, "Eksekusi atau tujuan Telegram employee belum siap.");
      }
    }
    const task = await database.$transaction(async (tx) => {
      const existing = await tx.task.findUnique({
        where: { id: request.params.id },
      });
      if (!existing) return fail(404, "Tugas tidak ditemukan.");
      editable(existing);
      checkVersion(existing, expectedUpdatedAt);
      if (
        existing.nixRole &&
        input.assignedAgentId !== undefined &&
        input.assignedAgentId !== nixRole(existing.nixRole)?.employeeId
      )
        return fail(
          409,
          "Tugas memiliki peran khusus. Pertahankan employee peran tersebut atau buat tugas baru dengan peran lain.",
        );
      if (
        input.assignedAgentId &&
        !(await tx.agent.findUnique({ where: { id: input.assignedAgentId } }))
      )
        return fail(400, "Employee tidak ditemukan.");
      const previous = {
        title: existing.title,
        description: existing.description,
        assignedAgentId: existing.assignedAgentId,
        priority: existing.priority,
        deadline: existing.deadline?.toISOString() ?? null,
      };
      const next = {
        ...previous,
        ...input,
        ...(input.deadline
          ? { deadline: new Date(input.deadline).toISOString() }
          : {}),
      };
      const changedFields = (
        Object.keys(input) as (keyof typeof previous)[]
      ).filter((field) => previous[field] !== next[field]);
      if (!changedFields.length) return existing;
      const assignedAgentId =
        input.assignedAgentId === undefined
          ? existing.assignedAgentId
          : input.assignedAgentId;
      const status = ["BACKLOG", "ASSIGNED"].includes(existing.status)
        ? assignedAgentId
          ? "ASSIGNED"
          : "BACKLOG"
        : existing.status;
      const updated = await tx.task.update({
        where: { id: existing.id },
        data: {
          ...input,
          ...(input.assignedAgentId &&
          input.assignedAgentId !== existing.assignedAgentId
            ? assignmentExecution
            : {}),
          ...(input.deadline === undefined
            ? {}
            : { deadline: input.deadline ? new Date(input.deadline) : null }),
          status,
          updatedAt: nextDate(existing),
        },
      });
      const changes = changedFields
        .map(
          (field) =>
            ({
              title: "judul",
              description: "deskripsi",
              assignedAgentId: "employee",
              priority: "prioritas",
              deadline: "deadline",
            })[field],
        )
        .join(", ");
      let assignment = "";
      if (changedFields.includes("assignedAgentId")) {
        const ids = [existing.assignedAgentId, assignedAgentId].filter(
          (value): value is string => Boolean(value),
        );
        const employees = await tx.agent.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        });
        const name = (id: string | null) =>
          employees.find((employee) => employee.id === id)?.name ??
          "Belum ditugaskan";
        assignment = ` Employee: ${name(existing.assignedAgentId)} → ${name(assignedAgentId)}.`;
      }
      const description = `Pemilik memperbarui ${changes}.${assignment} Status: ${status}. Bukan eksekusi agent.`;
      await tx.taskEvent.create({
        data: {
          taskId: existing.id,
          eventType: "OWNER_TASK_UPDATED",
          description,
        },
      });
      await tx.activityLog.create({
        data: {
          taskId: existing.id,
          agentId: updated.assignedAgentId,
          activityType: "OWNER_TASK_UPDATED",
          details: `${updated.title}: ${description}`,
        },
      });
      return updated;
    });
    return { task };
  });

  app.post<{ Params: { id: string } }>(
    "/api/tasks/:id/status",
    async (request) => {
      const input = manualTaskStatusSchema.parse(request.body);
      const task = await database.$transaction(async (tx) => {
        const existing = await tx.task.findUnique({
          where: { id: request.params.id },
        });
        if (!existing) return fail(404, "Tugas tidak ditemukan.");
        editable(existing);
        checkVersion(existing, input.expectedUpdatedAt);
        if (input.status === "ASSIGNED" && !existing.assignedAgentId)
          return fail(
            409,
            "Pilih employee melalui edit tugas sebelum menugaskan pekerjaan.",
          );
        if (input.status === "BACKLOG" && existing.assignedAgentId)
          return fail(
            409,
            "Lepaskan assignment melalui edit tugas untuk mengembalikan pekerjaan ke backlog.",
          );
        if (input.status === existing.status) return existing;
        const updated = await tx.task.update({
          where: { id: existing.id },
          data: { status: input.status, updatedAt: nextDate(existing) },
        });
        const description = `Pemilik menandai tugas sebagai ${input.status}. Bukan hasil eksekusi agent.`;
        await tx.taskEvent.create({
          data: {
            taskId: existing.id,
            eventType: "OWNER_STATUS_CHANGED",
            description,
          },
        });
        await tx.activityLog.create({
          data: {
            taskId: existing.id,
            agentId: existing.assignedAgentId,
            activityType: "OWNER_STATUS_CHANGED",
            details: `${existing.title}: ${description}`,
          },
        });
        return updated;
      });
      return { task };
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/tasks/:id/approvals",
    async (request, reply) => {
      const input = requestApprovalSchema.parse(request.body);
      const approval = await database.$transaction(async (tx) => {
        const task = await tx.task.findUnique({
          where: { id: request.params.id },
        });
        if (!task) return fail(404, "Tugas tidak ditemukan.");
        editable(task);
        checkVersion(task, input.expectedUpdatedAt);
        const payload = JSON.stringify({
          version: 1,
          target: input.target,
          content: input.content,
          taskTitle: task.title,
          taskUpdatedAt: task.updatedAt.toISOString(),
        });
        if (
          await tx.approval.findFirst({
            where: {
              taskId: task.id,
              actionType: input.actionType,
              status: "PENDING",
              payload,
            },
          })
        )
          return fail(409, "Draft yang sama sudah menunggu persetujuan.");
        const created = await tx.approval.create({
          data: {
            taskId: task.id,
            agentId: task.assignedAgentId,
            actionType: input.actionType,
            payload,
          },
        });
        await tx.taskEvent.create({
          data: {
            taskId: task.id,
            eventType: "APPROVAL_REQUESTED",
            description: `Pemilik menyiapkan draft ${input.actionType} untuk ditinjau. Belum dieksekusi.`,
          },
        });
        await tx.activityLog.create({
          data: {
            taskId: task.id,
            agentId: task.assignedAgentId,
            activityType: "APPROVAL_REQUESTED",
            details: `${task.title}: draft ${input.actionType} menunggu persetujuan.`,
          },
        });
        return created;
      });
      return reply.code(201).send({ approvalId: approval.id, executed: false });
    },
  );

  app.get("/api/approvals", async (request) => {
    const query = approvalQuerySchema.parse(request.query);
    const where = {
      ...(query.status === "ALL" ? {} : { status: query.status }),
      ...(query.employee ? { agentId: query.employee } : {}),
    };
    const [rows, total] = await database.$transaction([
      database.approval.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * 20,
        take: 20,
        include: {
          task: { select: { id: true, title: true } },
          agent: { select: { id: true, name: true } },
        },
      }),
      database.approval.count({ where }),
    ]);
    return {
      approvals: rows.map((row) => ({
        id: row.id,
        actionType: row.actionType,
        status: row.status,
        payload: parsePayload(row.payload),
        payloadHash: approvalHash(row),
        createdAt: row.createdAt,
        approvedAt: row.approvedAt,
        task: row.task,
        agent: row.agent,
      })),
      total,
      page: query.page,
      pageSize: 20,
    };
  });

  app.post<{ Params: { id: string } }>(
    "/api/approvals/:id/decision",
    async (request, reply) => {
      const input = decideApprovalSchema.parse(request.body);
      const outcome = await database.$transaction((tx) =>
        decideWorkspaceApproval(tx, request.params.id, input),
      );
      if (outcome.expired)
        return reply.code(409).send({
          error: "Draft kedaluwarsa karena tugas berubah. Buat draft baru.",
          status: "EXPIRED",
        });
      return outcome;
    },
  );
}

function taskWhere(query: ReturnType<typeof taskQuerySchema.parse>) {
  return {
    ...(query.status === "ALL" ? {} : { status: query.status }),
    ...(query.priority === "ALL" ? {} : { priority: query.priority }),
    ...(query.employee === "ALL"
      ? {}
      : {
          assignedAgentId:
            query.employee === "UNASSIGNED" ? null : query.employee,
        }),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search } },
            { description: { contains: query.search } },
          ],
        }
      : {}),
  };
}
