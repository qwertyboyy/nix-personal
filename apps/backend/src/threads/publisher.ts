import { z } from "zod";
import type { Database } from "@nix/database";
import { ThreadsApi, ThreadsApiError } from "./client.ts";
import type { ThreadsService } from "./service.ts";
import { safeMetaDiagnostic } from "./diagnostics.ts";

type Publication = NonNullable<
  Awaited<ReturnType<Database["threadsPublication"]["findUnique"]>>
>;
const active = [
  "WAITING_FOR_TEXT",
  "READY",
  "CREATING",
  "CHECKING",
  "PUBLISHING",
];
const MAX_CHECKS = 10;
const messages: Record<string, string> = {
  TEXT_INVALID:
    "Hasil AI belum berupa satu posting teks yang valid. Tidak diterbitkan; periksa hasil tugas.",
  ACCOUNT_CHANGED:
    "Koneksi akun atau izin posting berubah. Publikasi dihentikan.",
  GENERATION_FAILED:
    "AI belum mengonfirmasi hasil yang berhasil. Tidak ada posting diterbitkan.",
  LIMIT_REACHED:
    "Kuota publikasi Threads telah tercapai. Tidak dicoba ulang otomatis.",
  CREATE_FAILED:
    "Container posting belum berhasil dibuat. Tidak ada percobaan publikasi otomatis berikutnya.",
  CONTAINER_FAILED:
    "Meta belum menyediakan container yang siap diterbitkan. Periksa hasil tugas.",
  PUBLISH_UNCERTAIN:
    "Hasil publikasi belum dapat dipastikan. Periksa akun Threads sebelum membuat tugas posting baru; Nix tidak mengirim ulang.",
};

export const threadsPostTextSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    // Conservative UTF-8 bound also accepts at most 500 Unicode characters.
    (value) =>
      Buffer.byteLength(value, "utf8") <= 500 && !value.includes("\u0000"),
  );

export function generatedThreadsText(value: string | null) {
  try {
    return z
      .object({ text: threadsPostTextSchema })
      .strict()
      .parse(JSON.parse(value ?? "")).text;
  } catch {
    return null;
  }
}

/** A durable outbox. Only the backend holds credentials and calls Meta writes. */
export class ThreadsPublisher {
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  private stopped = false;
  constructor(
    private database: Database,
    private threads: ThreadsService,
    private client: ThreadsApi,
    private changed: () => void = () => {},
    private now = () => Date.now(),
  ) {}
  start() {
    this.wake();
  }
  wake() {
    if (this.stopped || this.running) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.tick().catch(() => {
        // SQL/HTTP failures are never logged with raw parameters or credentials.
        // Persisted claims remain recoverable on the next tick.
      });
    }, 0);
    this.timer.unref();
  }
  async close() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
  }
  async tick() {
    if (this.stopped) return;
    if (this.running) return this.running;
    clearTimeout(this.timer);
    this.running = this.run().finally(() => {
      this.running = undefined;
      if (!this.stopped) {
        this.timer = setTimeout(() => this.wake(), 30000);
        this.timer.unref();
      }
    });
    return this.running;
  }
  private async run() {
    const rows = await this.database.threadsPublication.findMany({
      where: {
        OR: [
          {
            state: {
              in: active.filter((state) => state !== "WAITING_FOR_TEXT"),
            },
          },
          {
            state: "WAITING_FOR_TEXT",
            task: {
              executionState: {
                in: ["SUCCEEDED", "FAILED", "CANCELLED", "UNKNOWN"],
              },
            },
          },
          { state: "UNKNOWN", checks: { lt: MAX_CHECKS } },
        ],
      },
      orderBy: { updatedAt: "asc" },
      take: 10,
    });
    for (const row of rows) {
      if (this.stopped) break;
      await this.process(row);
    }
  }
  private async credentials(row: Publication) {
    if (this.stopped) throw new Error("STOPPED");
    const current = await this.database.threadsPublication.findUnique({
      where: { taskId: row.taskId },
    });
    if (
      !current ||
      current.accountGeneration !== row.accountGeneration ||
      ["FAILED", "PUBLISHED"].includes(current.state)
    )
      throw new Error("CONNECTION_CHANGED");
    return this.threads.publicationCredentials(
      row.userId,
      row.accountGeneration,
      row.threadsUserId,
    );
  }
  private async fail(
    row: Publication,
    code: string,
    uncertain = false,
    stopChecks = false,
    error?: unknown,
  ) {
    const diagnostic =
      error instanceof ThreadsApiError
        ? safeMetaDiagnostic(error.diagnostic)
        : {};
    const numericCodes = Object.entries(diagnostic)
      .map(([field, value]) => `${field}=${value}`)
      .join(", ");
    const message = `${messages[code]}${numericCodes ? ` (${numericCodes})` : ""}`;
    await this.database.$transaction(async (tx) => {
      const changed = await tx.threadsPublication.updateMany({
        where: {
          taskId: row.taskId,
          state: { notIn: ["PUBLISHED", "FAILED"] },
        },
        data: {
          state: uncertain ? "UNKNOWN" : "FAILED",
          error: message,
          ...(stopChecks ? { checks: MAX_CHECKS } : {}),
        },
      });
      if (!changed.count) return;
      const task = await tx.task.findUniqueOrThrow({
        where: { id: row.taskId },
      });
      await tx.task.update({
        where: { id: row.taskId },
        data: {
          status:
            task.executionState === "CANCELLED"
              ? "CANCELLED"
              : task.executionState === "FAILED"
                ? "FAILED"
                : "BLOCKED",
          executionError: message,
        },
      });
      await tx.taskEvent.create({
        data: {
          taskId: row.taskId,
          eventType: uncertain
            ? "THREADS_PUBLISH_UNCERTAIN"
            : "THREADS_PUBLISH_FAILED",
          description: message,
        },
      });
      await tx.activityLog.create({
        data: {
          taskId: row.taskId,
          agentId: "content-creator",
          activityType: uncertain
            ? "THREADS_PUBLISH_UNCERTAIN"
            : "THREADS_PUBLISH_FAILED",
          details: message,
        },
      });
      await tx.agent.updateMany({
        where: {
          id: "content-creator",
          tasks: {
            none: {
              OR: [
                {
                  executionState: {
                    in: ["DISPATCHING", "SCHEDULED", "RUNNING"],
                  },
                },
                { threadsPublication: { state: { in: active } } },
              ],
            },
          },
        },
        data: {
          status: uncertain ? "UNKNOWN" : "ERROR",
          statusUpdatedAt: new Date(this.now()),
        },
      });
    });
    this.changed();
  }
  private async complete(
    row: Publication,
    mediaId: string | null,
    permalink: string | null,
  ) {
    await this.database.$transaction(async (tx) => {
      const changed = await tx.threadsPublication.updateMany({
        where: {
          taskId: row.taskId,
          state: { in: ["PUBLISHING", "UNKNOWN", "CHECKING"] },
        },
        data: { state: "PUBLISHED", mediaId, permalink, error: null },
      });
      if (!changed.count) return;
      await tx.task.update({
        where: { id: row.taskId },
        data: {
          status: "COMPLETED",
          executionError: null,
        },
      });
      await tx.taskEvent.create({
        data: {
          taskId: row.taskId,
          eventType: "THREADS_PUBLISHED",
          description:
            "Meta mengonfirmasi posting telah diterbitkan ke akun Threads yang diotorisasi.",
        },
      });
      await tx.activityLog.create({
        data: {
          taskId: row.taskId,
          agentId: "content-creator",
          activityType: "THREADS_PUBLISHED",
          details:
            "Meta mengonfirmasi satu posting teks diterbitkan ke akun Threads yang diotorisasi.",
        },
      });
      await tx.agent.updateMany({
        where: {
          id: "content-creator",
          tasks: {
            none: {
              OR: [
                {
                  executionState: {
                    in: ["DISPATCHING", "SCHEDULED", "RUNNING"],
                  },
                },
                { threadsPublication: { state: { in: active } } },
              ],
            },
          },
        },
        data: {
          status: "COMPLETED",
          statusUpdatedAt: new Date(this.now()),
        },
      });
    });
    this.changed();
  }
  private async process(initial: Publication) {
    let row = initial;
    if (row.state === "WAITING_FOR_TEXT") {
      const task = await this.database.task.findUniqueOrThrow({
        where: { id: row.taskId },
      });
      if (["CANCELLED", "FAILED", "UNKNOWN"].includes(task.executionState)) {
        await this.fail(row, "GENERATION_FAILED");
        return;
      }
      if (task.executionState !== "SUCCEEDED") return;
      const text = generatedThreadsText(task.result);
      if (!text) {
        await this.fail(row, "TEXT_INVALID");
        return;
      }
      const changed = await this.database.threadsPublication.updateMany({
        where: { taskId: row.taskId, state: "WAITING_FOR_TEXT" },
        data: { text, state: "READY" },
      });
      if (!changed.count) return;
      row = await this.database.threadsPublication.findUniqueOrThrow({
        where: { taskId: row.taskId },
      });
      await this.database.task.update({
        where: { id: row.taskId },
        data: {
          result: text,
          status: "IN_PROGRESS",
          executionError: null,
        },
      });
      this.changed();
    }
    if (row.state === "CREATING") {
      if (this.now() - row.updatedAt.getTime() >= 60000)
        await this.fail(row, "CREATE_FAILED");
      return;
    }
    if (row.state === "PUBLISHING") {
      if (this.now() - row.updatedAt.getTime() < 60000) return;
      await this.fail(row, "PUBLISH_UNCERTAIN", true);
      row = { ...row, state: "UNKNOWN" };
    }
    let token: string;
    try {
      token = await this.credentials(row);
    } catch {
      await this.fail(
        row,
        row.state === "UNKNOWN" ? "PUBLISH_UNCERTAIN" : "ACCOUNT_CHANGED",
        row.state === "UNKNOWN",
        row.state === "UNKNOWN",
      );
      return;
    }
    if (row.state === "READY") {
      try {
        const quota = await this.client.publishingLimit(token);
        if (quota.quota_usage >= quota.config.quota_total) {
          await this.fail(row, "LIMIT_REACHED");
          return;
        }
        const claimed = await this.database.threadsPublication.updateMany({
          where: { taskId: row.taskId, state: "READY" },
          data: { state: "CREATING" },
        });
        if (!claimed.count) return;
        token = await this.credentials(row);
        const containerId = await this.client.createTextContainer(
          token,
          row.text!,
        );
        await this.database.threadsPublication.updateMany({
          where: { taskId: row.taskId, state: "CREATING" },
          data: { state: "CHECKING", containerId, checks: 0 },
        });
        this.changed();
      } catch (error) {
        if (error instanceof ThreadsApiError && error.kind === "AUTH")
          await this.database.threadsAccount.updateMany({
            where: {
              userId: row.userId,
              generation: row.accountGeneration,
            },
            data: { reconnectRequired: true },
          });
        await this.fail(row, "CREATE_FAILED", false, false, error);
      }
      return;
    }
    if (!["CHECKING", "UNKNOWN"].includes(row.state) || !row.containerId)
      return;
    if (
      row.state === "CHECKING" &&
      this.now() - row.updatedAt.getTime() < 30000
    )
      return;
    if (row.checks >= MAX_CHECKS) {
      if (row.state !== "UNKNOWN") await this.fail(row, "CONTAINER_FAILED");
      return;
    }
    const checked = await this.database.threadsPublication.updateMany({
      where: { taskId: row.taskId, state: row.state, checks: row.checks },
      data: { checks: { increment: 1 } },
    });
    if (!checked.count) return;
    let status: Awaited<ReturnType<ThreadsApi["containerStatus"]>>;
    try {
      status = await this.client.containerStatus(token, row.containerId);
    } catch (error) {
      if (
        error instanceof ThreadsApiError &&
        ["AUTH", "PERMISSION"].includes(error.kind)
      )
        await this.fail(
          row,
          row.state === "UNKNOWN" ? "PUBLISH_UNCERTAIN" : "CONTAINER_FAILED",
          row.state === "UNKNOWN",
          row.state === "UNKNOWN",
          error,
        );
      return;
    } // Read-only checks are bounded; never retry a publish POST.
    if (status === "PUBLISHED") {
      await this.complete(row, row.mediaId, row.permalink);
      return;
    }
    if (["ERROR", "EXPIRED"].includes(status)) {
      await this.fail(row, "CONTAINER_FAILED");
      return;
    }
    if (status !== "FINISHED" || row.state === "UNKNOWN" || this.stopped)
      return;
    const claimed = await this.database.threadsPublication.updateMany({
      where: { taskId: row.taskId, state: "CHECKING" },
      data: { state: "PUBLISHING" },
    });
    if (!claimed.count) return;
    try {
      token = await this.credentials(row);
    } catch {
      await this.fail(row, "ACCOUNT_CHANGED");
      return;
    }
    let mediaId: string;
    try {
      mediaId = await this.client.publishContainer(token, row.containerId);
    } catch (error) {
      await this.fail(row, "PUBLISH_UNCERTAIN", true, false, error);
      return;
    }
    let permalink: string | null = null;
    try {
      permalink = await this.client.publishedPermalink(token, mediaId);
    } catch {
      /* The publish response is evidence even if fetching the link fails. */
    }
    await this.complete(row, mediaId, permalink);
  }
}
