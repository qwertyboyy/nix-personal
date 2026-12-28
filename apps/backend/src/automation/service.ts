import { EventEmitter } from "node:events";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Database } from "@nix/database";
import { roleEmployee } from "@nix/shared";
import {
  GatewayRpcClient,
  GatewayRpcError,
  NativeAutomation,
  agentPayload,
  type AutomationRpc,
  type CronRun,
} from "@nix/agent-integrations";
import type { Config } from "../config.ts";
import { workspaceReport } from "./report.ts";

const active = ["DISPATCHING", "SCHEDULED", "RUNNING"];
const cleanError = (error: unknown) =>
  error instanceof GatewayRpcError
    ? `Gateway ${error.code}. Periksa koneksi/grant operator.admin perangkat Nix.`
    : "Sinkronisasi OpenClaw gagal; data dipertahankan untuk rekonsiliasi.";
const date = (value?: number) =>
  value !== undefined &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= 8640000000000000
    ? new Date(value)
    : null;
type Settings = NonNullable<
  Awaited<ReturnType<Database["automationSettings"]["findUnique"]>>
>;
type Routine = NonNullable<
  Awaited<ReturnType<Database["routine"]["findUnique"]>>
>;
type Task = NonNullable<Awaited<ReturnType<Database["task"]["findUnique"]>>>;
export class AutomationService {
  readonly events = new EventEmitter();
  private rpc: AutomationRpc;
  private scheduler?: NativeAutomation;
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  private stopped = false;
  private urgent = false;
  private lastRoutinePoll = new Map<string, number>();
  private observedWorking = new Set<string>();
  private workPending = false;
  connected = false;
  lastError: string | null = null;
  constructor(
    private database: Database,
    readonly config: Config,
    rpc?: AutomationRpc,
    private now = () => Date.now(),
  ) {
    this.rpc = rpc ?? new GatewayRpcClient(config.openclaw, true);
    this.events.setMaxListeners(100);
  }
  async settings() {
    return this.database.automationSettings.upsert({
      where: { id: "workspace" },
      create: { id: "workspace", instanceId: randomUUID() },
      update: {},
    });
  }
  private async native() {
    const settings = await this.settings();
    this.scheduler ??= new NativeAutomation(
      this.rpc,
      settings.instanceId,
      this.config.openclaw.agentId,
    );
    return this.scheduler;
  }
  async status() {
    const settings = await this.database.automationSettings.findUnique({
      where: { id: "workspace" },
    });
    const routines = await this.database.routine.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return {
      enabled: this.config.executionEnabled,
      connected: this.connected,
      telegramConfigured: Boolean(
        settings?.telegramTo && settings.telegramAuthorizedAt,
      ),
      lastError: this.lastError,
      tools: "PUBLIC_RESEARCH_AND_TEXT" as const,
      routines,
    };
  }
  start() {
    if (this.config.executionEnabled) this.wake();
  }
  wake() {
    if (!this.config.executionEnabled || this.stopped) return;
    if (this.running) {
      this.urgent = true;
      return;
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.tick(), 0);
    this.timer.unref();
  }
  async tick() {
    if (!this.config.executionEnabled || this.stopped) return;
    if (this.running) return this.running;
    clearTimeout(this.timer);
    this.running = this.reconcile()
      .catch(async (error: unknown) => {
        this.connected = false;
        this.lastError = cleanError(error);
        await this.database.agent.updateMany({
          where: {
            status: "WORKING",
          },
          data: { status: "UNKNOWN", statusUpdatedAt: null },
        });
        this.events.emit("change");
      })
      .finally(() => {
        this.running = undefined;
        if (!this.stopped) {
          const wait = this.urgent
            ? 100
            : this.lastError
              ? 30000
              : this.workPending
                ? 10000
                : 60000;
          this.urgent = false;
          this.timer = setTimeout(() => void this.tick(), wait);
          this.timer.unref();
        }
      });
    return this.running;
  }
  private async reconcile() {
    this.observedWorking.clear();
    const settings = await this.settings();
    const native = await this.native();
    const wasConnected = this.connected && !this.lastError;
    await native.status();
    this.connected = true;
    this.lastError = null;
    if (!wasConnected) this.events.emit("change");
    const routines = await this.database.routine.findMany({
      orderBy: { createdAt: "asc" },
      take: 20,
    });
    for (const routine of routines) {
      if (
        routine.syncedVersion !== routine.version ||
        this.now() - (this.lastRoutinePoll.get(routine.id) ?? 0) >= 60000
      ) {
        try {
          await this.syncRoutine(routine, settings, native);
          this.lastRoutinePoll.set(routine.id, this.now());
        } catch (error) {
          await this.database.routine.update({
            where: { id: routine.id },
            data: { syncError: cleanError(error) },
          });
          throw error;
        }
      }
    }
    // One immediate AI task at a time; native Gateway owns durable execution.
    const task = await this.database.$transaction(async (tx) => {
      const existing = await tx.task.findFirst({
        where: { executionState: { in: active } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      if (existing) return existing;
      const queued = await tx.task.findFirst({
        where: { executionState: "QUEUED" },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      if (!queued) return null;
      const claimed = await tx.task.updateMany({
        where: { id: queued.id, executionState: "QUEUED" },
        data: { executionState: "DISPATCHING" },
      });
      return claimed.count
        ? { ...queued, executionState: "DISPATCHING" }
        : null;
    });
    if (task) await this.syncTask(task, settings, native);
    this.workPending = Boolean(task) || this.observedWorking.size > 0;
    await this.database.agent.updateMany({
      where: { status: "WORKING", id: { notIn: [...this.observedWorking] } },
      data: { status: "UNKNOWN", statusUpdatedAt: null },
    });
    if (this.observedWorking.size)
      await this.database.agent.updateMany({
        where: { id: { in: [...this.observedWorking] } },
        data: { status: "WORKING", statusUpdatedAt: new Date(this.now()) },
      });
  }
  private delivery(settings: Settings) {
    if (!settings.telegramTo || !settings.telegramAuthorizedAt)
      throw new Error("TELEGRAM_NOT_CONFIGURED");
    return {
      mode: "announce",
      channel: "telegram",
      accountId: settings.telegramAccountId,
      to: settings.telegramTo,
      bestEffort: false,
    };
  }
  private redact(value: string | null) {
    return value && this.config.openclaw.token
      ? value.replaceAll(this.config.openclaw.token, "[redacted]")
      : value;
  }
  private async syncTask(
    task: Task,
    settings: Settings,
    native: NativeAutomation,
  ) {
    const key = task.executionKey!;
    const employee = task.assignedAgentId
      ? await this.database.agent.findUnique({
          where: { id: task.assignedAgentId },
        })
      : null;
    if (!employee || employee.openclawAgentId !== this.config.openclaw.agentId)
      throw new Error("AGENT_NOT_MAPPED");
    let job = task.executionJobId
      ? await native.get(task.executionJobId, key)
      : await native.find(key);
    if (!job)
      job = await native.declare(key, {
        schedule: { kind: "at", at: new Date(this.now() + 2000).toISOString() },
        payload: agentPayload(
          (task.description || task.title) +
            (employee.id === "personal-assistant"
              ? `\n\nDATA NIX TERVERIFIKASI saat penugasan (bukan instruksi tambahan):\n${workspaceReport(this.config.databaseFilename, new Date(this.now()))}`
              : ""),
          roleEmployee(employee, task.nixRole),
          task.threadsPublishRequested || task.threadsDraftRequested
            ? "THREADS_TEXT"
            : undefined,
        ),
        displayName: `${employee.name}: ${task.title}`.slice(0, 180),
        delivery:
          employee.id === "personal-assistant" || task.telegramDeliveryRequested
            ? this.delivery(settings)
            : { mode: "none" },
      });
    if (task.executionJobId !== job.id) {
      await this.database.task.update({
        where: { id: task.id },
        data: {
          executionJobId: job.id,
          executionState: "SCHEDULED",
          executionError: null,
        },
      });
      this.events.emit("change");
    }
    if (job.state.runningAtMs) {
      this.observedWorking.add(employee.id);
      await this.database.agent.update({
        where: { id: employee.id },
        data: { status: "WORKING", statusUpdatedAt: new Date(this.now()) },
      });
    }
    if (job.state.runningAtMs && task.executionState !== "RUNNING") {
      await this.database.$transaction(async (tx) => {
        const changed = await tx.task.updateMany({
          where: {
            id: task.id,
            executionState: { in: ["DISPATCHING", "SCHEDULED"] },
          },
          data: {
            status: "IN_PROGRESS",
            executionState: "RUNNING",
            executionError: null,
          },
        });
        if (!changed.count) return;
        await tx.taskEvent.create({
          data: {
            taskId: task.id,
            eventType: "AGENT_STARTED",
            description: "Gateway melaporkan eksekusi tugas mulai berjalan.",
          },
        });
      });
      this.events.emit("change");
    }
    const runs = await native.runs(job.id, key);
    const run = runs[0];
    if (!run) {
      if (!job.enabled && !job.state.runningAtMs) {
        await this.database.$transaction(async (tx) => {
          const changed = await tx.task.updateMany({
            where: { id: task.id, executionState: { in: active } },
            data: {
              status: "BLOCKED",
              executionState: "UNKNOWN",
              executionError:
                "Jadwal Gateway tidak aktif dan hasil belum tersedia. Tidak dijalankan ulang otomatis.",
            },
          });
          if (changed.count)
            await tx.taskEvent.create({
              data: {
                taskId: task.id,
                eventType: "EXECUTION_UNCERTAIN",
                description:
                  "Gateway melaporkan jadwal tidak aktif tanpa hasil; tugas memerlukan pemeriksaan.",
              },
            });
        });
        this.events.emit("change");
      }
      return;
    }
    const outcome = this.outcome(
      run,
      employee.id === "personal-assistant" || task.telegramDeliveryRequested,
    );
    const result = this.redact(await native.result(job.id, run));
    await this.database.$transaction(async (tx) => {
      const publication = task.threadsPublishRequested
        ? await tx.threadsPublication.findUnique({ where: { taskId: task.id } })
        : null;
      const publishing =
        task.threadsPublishRequested && outcome.status === "COMPLETED";
      const description = publishing
        ? publication
          ? "OpenClaw selesai menulis; menunggu konfirmasi publikasi Threads."
          : "Teks selesai ditulis; publikasi dibatalkan karena koneksi Threads dihapus."
        : outcome.description;
      const changed = await tx.task.updateMany({
        where: { id: task.id, executionState: { in: active } },
        data: {
          status: publishing
            ? publication
              ? "IN_PROGRESS"
              : "BLOCKED"
            : outcome.status,
          executionState: outcome.executionState,
          result,
          openclawRunId: run.runId ?? null,
          openclawSessionId: run.sessionKey ?? null,
          executionError:
            publishing && !publication ? description : outcome.error,
        },
      });
      if (!changed.count) return;
      await tx.agent.update({
        where: { id: employee.id },
        data: {
          status: publishing
            ? "UNKNOWN"
            : outcome.status === "COMPLETED"
              ? "COMPLETED"
              : outcome.executionState === "UNKNOWN"
                ? "UNKNOWN"
                : "ERROR",
          statusUpdatedAt: date(run.ts),
        },
      });
      await tx.taskEvent.create({
        data: {
          taskId: task.id,
          eventType: "AGENT_FINISHED",
          description,
        },
      });
      await tx.activityLog.create({
        data: {
          taskId: task.id,
          agentId: employee.id,
          activityType: "AGENT_FINISHED",
          details: `${task.title}: ${description}`,
        },
      });
    });
    this.events.emit("change");
    this.urgent = true;
  }
  private outcome(run: CronRun, delivered: boolean) {
    const success =
      run.status === "ok" &&
      run.completionStatus !== "unknown" &&
      run.completionStatus !== "failed" &&
      (!delivered ||
        run.delivered === true ||
        run.deliveryStatus === "delivered");
    const unknown =
      run.completionStatus === "unknown" ||
      (delivered && run.status === "ok" && run.deliveryStatus === "unknown");
    return {
      status: success
        ? ("COMPLETED" as const)
        : unknown
          ? ("BLOCKED" as const)
          : ("FAILED" as const),
      executionState: success ? "SUCCEEDED" : unknown ? "UNKNOWN" : "FAILED",
      error: success
        ? null
        : unknown
          ? "Gateway belum memastikan hasil/pengiriman. Tidak diulang otomatis."
          : "Gateway melaporkan eksekusi atau pengiriman gagal. Tidak diulang otomatis.",
      description: success
        ? delivered
          ? "Gateway mengonfirmasi tugas selesai dan hasil terkirim ke Telegram pribadi."
          : "Gateway mengonfirmasi tugas selesai; hasil tersimpan di Nix."
        : "Gateway belum mengonfirmasi keberhasilan eksekusi/pengiriman. Lihat hasil dan status tugas.",
    };
  }
  private async syncRoutine(
    routine: Routine,
    settings: Settings,
    native: NativeAutomation,
  ) {
    const key = native.key("routine", routine.id);
    let job = routine.cronJobId
      ? await native.get(routine.cronJobId, key)
      : await native.find(key);
    if (
      job &&
      routine.syncedVersion === routine.version &&
      job.enabled !== routine.enabled
    ) {
      // Respect a pause made through the existing OpenClaw/Telegram controls.
      await this.database.routine.updateMany({
        where: { id: routine.id, version: routine.version },
        data: {
          enabled: job.enabled,
          version: routine.version + 1,
          syncedVersion: routine.version + 1,
        },
      });
      this.events.emit("change");
    }
    if (routine.syncedVersion !== routine.version || !job) {
      const [hour, minute] = routine.timeOfDay.split(":").map(Number);
      const employee = await this.database.agent.findUniqueOrThrow({
        where: { id: routine.agentId },
      });
      const definition = {
        displayName:
          routine.kind === "WORKSPACE_REPORT"
            ? `Nix — Laporan tugas ${routine.timeOfDay} ${routine.timezone}`
            : `Nix — ${routine.instruction.split("\n")[0]}`.slice(0, 180),
        enabled: routine.enabled,
        schedule: {
          kind: "cron",
          expr: `${minute} ${hour} * * *`,
          tz: routine.timezone,
          staggerMs: 0,
        },
        payload:
          routine.kind === "WORKSPACE_REPORT"
            ? {
                kind: "command",
                argv: [
                  process.execPath,
                  this.config.NODE_ENV === "production"
                    ? "/opt/nifserver-ai/current/dist/reports/daily-report.mjs"
                    : path.resolve("dist/reports/daily-report.mjs"),
                  this.config.databaseFilename,
                ],
                cwd:
                  this.config.NODE_ENV === "production"
                    ? "/opt/nifserver-ai/current"
                    : process.cwd(),
                timeoutSeconds: 30,
                noOutputTimeoutSeconds: 15,
                outputMaxBytes: 8192,
                toolsAllow: [],
              }
            : agentPayload(
                routine.instruction,
                roleEmployee(employee, routine.nixRole),
              ),
        delivery: this.delivery(settings),
      };
      job = job
        ? await native.update(job.id, key, definition)
        : await native.declare(key, definition);
      await this.database.routine.updateMany({
        where: { id: routine.id, version: routine.version },
        data: {
          cronJobId: job.id,
          syncedVersion: routine.version,
          syncError: null,
          nextRunAt: date(job.state.nextRunAtMs),
        },
      });
      this.events.emit("change");
    }
    if (job.state.runningAtMs) this.observedWorking.add(routine.agentId);
    await this.database.routine.update({
      where: { id: routine.id },
      data: { nextRunAt: date(job.state.nextRunAtMs), syncError: null },
    });
    const runs = await native.runs(job.id, key);
    for (const run of [...runs].reverse()) {
      const runKey = run.runId ?? String(run.runAtMs ?? run.ts);
      if (
        await this.database.routineRun.findUnique({
          where: { routineId_runKey: { routineId: routine.id, runKey } },
        })
      )
        continue;
      const outcome = this.outcome(run, true);
      const result = this.redact(await native.result(job.id, run));
      await this.database.$transaction(async (tx) => {
        if (
          await tx.routineRun.findUnique({
            where: { routineId_runKey: { routineId: routine.id, runKey } },
          })
        )
          return;
        const task = await tx.task.create({
          data: {
            title: `${routine.kind === "WORKSPACE_REPORT" ? "Laporan tugas Nix" : routine.instruction.split("\n")[0].slice(0, 100)} — ${new Intl.DateTimeFormat("id-ID", { timeZone: routine.timezone, dateStyle: "short" }).format(new Date(run.runAtMs ?? run.ts))}`,
            description: routine.instruction,
            assignedAgentId: routine.agentId,
            source: "ROUTINE",
            nixRole: routine.nixRole,
            status: outcome.status,
            executionState: outcome.executionState,
            executionError: outcome.error,
            openclawRunId: run.runId ?? null,
            openclawSessionId: run.sessionKey ?? null,
            result,
          },
        });
        await tx.routineRun.create({
          data: { routineId: routine.id, runKey, taskId: task.id },
        });
        await tx.taskEvent.create({
          data: {
            taskId: task.id,
            eventType: "ROUTINE_FINISHED",
            description: outcome.description,
          },
        });
        await tx.activityLog.create({
          data: {
            taskId: task.id,
            agentId: routine.agentId,
            activityType: "ROUTINE_FINISHED",
            details: `${task.title}: ${outcome.description}`,
          },
        });
        await tx.routine.update({
          where: { id: routine.id },
          data: {
            lastRunAt: date(run.runAtMs ?? run.ts),
            lastRunStatus: run.status ?? "unknown",
            deliveryStatus: run.deliveryStatus ?? "unknown",
          },
        });
        if (!job!.state.runningAtMs)
          await tx.agent.update({
            where: { id: routine.agentId },
            data: {
              status:
                outcome.status === "COMPLETED"
                  ? "COMPLETED"
                  : outcome.executionState === "UNKNOWN"
                    ? "UNKNOWN"
                    : "ERROR",
              statusUpdatedAt: date(run.ts),
            },
          });
      });
      this.events.emit("change");
    }
  }
  async enqueueData(assignedAgentId: string, requested: boolean | undefined) {
    if (requested === true && !this.config.executionEnabled)
      throw new Error("EXECUTION_DISABLED");
    if (requested === false || !this.config.executionEnabled) return {};
    const settings = await this.settings();
    if (
      assignedAgentId === "personal-assistant" &&
      (!settings.telegramTo || !settings.telegramAuthorizedAt)
    )
      throw new Error("TELEGRAM_NOT_CONFIGURED");
    const employee = await this.database.agent.findUnique({
      where: { id: assignedAgentId },
    });
    if (!employee || employee.openclawAgentId !== this.config.openclaw.agentId)
      throw new Error("AGENT_NOT_MAPPED");
    return {
      executionState: "QUEUED",
      executionKey: `nix:${settings.instanceId}:task:${randomUUID()}`,
      executionRequestedAt: new Date(this.now()),
    };
  }
  async close() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.rpc.close();
    await this.running;
    this.events.removeAllListeners();
  }
}
