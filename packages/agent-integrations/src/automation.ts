import { z } from "zod";
import type { AutomationRpc } from "./rpc.ts";

const state = z.object({
  runningAtMs: z.number().optional(),
  nextRunAtMs: z.number().optional(),
  lastRunAtMs: z.number().optional(),
  lastRunStatus: z.string().optional(),
});
export const cronJobSchema = z.object({
  id: z.string().min(1).max(200),
  declarationKey: z.string(),
  configRevision: z.string().optional(),
  enabled: z.boolean(),
  state: state.default({}),
});
export const cronRunSchema = z.object({
  ts: z.number(),
  jobId: z.string(),
  action: z.literal("finished"),
  status: z.enum(["ok", "error", "skipped"]).optional(),
  completionStatus: z.enum(["succeeded", "failed", "unknown"]).optional(),
  summary: z.string().optional(),
  delivered: z.boolean().optional(),
  deliveryStatus: z.string().optional(),
  sessionKey: z.string().optional(),
  runId: z.string().optional(),
  runAtMs: z.number().optional(),
});
export type CronJob = z.infer<typeof cronJobSchema>;
export type CronRun = z.infer<typeof cronRunSchema>;
export type TelegramDestination = {
  target: string;
  accountId: string;
  label: string;
};
export const telegramTarget = z.string().regex(/^[1-9]\d{3,19}$/);

/** Every job is namespaced to one persisted Nix installation. No unowned mutations. */
export class NativeAutomation {
  constructor(
    private rpc: AutomationRpc,
    private instanceId: string,
    private agentId: string,
  ) {}
  key(kind: "task" | "routine", id: string) {
    return `nix:${this.instanceId}:${kind}:${id}`;
  }
  async destinations(): Promise<TelegramDestination[]> {
    const result = z
      .object({
        conversations: z.array(
          z.object({
            kind: z.string(),
            channel: z.string(),
            accountId: z.string(),
            target: z.string(),
            label: z.string().optional(),
          }),
        ),
      })
      .parse(
        await this.rpc.call("conversations.list", {
          agentId: this.agentId,
          channel: "telegram",
          limit: 100,
        }),
      );
    return result.conversations
      .filter(
        (v) =>
          v.kind === "direct" &&
          v.channel === "telegram" &&
          v.accountId === "default",
      )
      .flatMap((v) => {
        const target = v.target.replace(/^telegram:/, "");
        return telegramTarget.safeParse(target).success
          ? [
              {
                target,
                accountId: v.accountId,
                label:
                  v.label?.slice(0, 120) ??
                  `Telegram pribadi …${target.slice(-4)}`,
              },
            ]
          : [];
      })
      .filter(
        (v, i, values) =>
          values.findIndex((other) => other.target === v.target) === i,
      );
  }
  async status() {
    return this.rpc.call("cron.status", {});
  }
  async find(key: string) {
    const result = z.object({ jobs: z.array(z.unknown()) }).parse(
      await this.rpc.call("cron.list", {
        includeDisabled: true,
        query: key,
        limit: 100,
      }),
    );
    for (const candidate of result.jobs) {
      const parsed = cronJobSchema.safeParse(candidate);
      if (parsed.success && parsed.data.declarationKey === key)
        return parsed.data;
    }
    return null;
  }
  async get(id: string, key: string) {
    const result = await this.rpc.call("cron.get", { id });
    const envelope = z.object({ job: z.unknown() }).safeParse(result);
    const job = cronJobSchema.parse(
      envelope.success ? envelope.data.job : result,
    );
    if (
      job.declarationKey !== key ||
      !key.startsWith(`nix:${this.instanceId}:`)
    )
      throw new Error("UNOWNED_JOB");
    return job;
  }
  async declare(key: string, definition: Record<string, unknown>) {
    if (!key.startsWith(`nix:${this.instanceId}:`))
      throw new Error("UNOWNED_JOB");
    const result = await this.rpc.call("cron.add", {
      ...definition,
      name: key,
      declarationKey: key,
      agentId: this.agentId,
      sessionTarget: "isolated",
      wakeMode: "now",
      deleteAfterRun: false,
    });
    const envelope = z.object({ job: z.unknown() }).safeParse(result);
    const job = cronJobSchema.parse(
      envelope.success ? envelope.data.job : result,
    );
    if (job.declarationKey !== key) throw new Error("INVALID_JOB");
    return job;
  }
  async update(id: string, key: string, patch: Record<string, unknown>) {
    const job = await this.get(id, key);
    if (!job.configRevision) throw new Error("JOB_REVISION_UNAVAILABLE");
    const result = await this.rpc.call("cron.update", {
      id,
      expectedConfigRevision: job.configRevision,
      patch,
    });
    const updated = cronJobSchema.parse(result);
    if (updated.declarationKey !== key) throw new Error("INVALID_JOB");
    return updated;
  }
  async runs(id: string, key: string) {
    await this.get(id, key);
    const result = z
      .object({ entries: z.array(cronRunSchema) })
      .parse(
        await this.rpc.call("cron.runs", { id, limit: 50, sortDir: "desc" }),
      );
    return result.entries.filter((v) => v.jobId === id);
  }
  async result(id: string, run: CronRun) {
    try {
      if (run.runId || run.runAtMs) {
        const value = z
          .object({
            messages: z.array(
              z.object({
                role: z.string().optional(),
                content: z
                  .union([
                    z.string(),
                    z.array(
                      z.object({
                        type: z.string(),
                        text: z.string().optional(),
                      }),
                    ),
                  ])
                  .optional(),
              }),
            ),
          })
          .parse(
            await this.rpc.call("cron.history", {
              id,
              ...(run.runId ? { runId: run.runId } : { runAtMs: run.runAtMs }),
              limit: 100,
            }),
          );
        const texts = value.messages
          .filter((m) => m.role === "assistant")
          .map((m) =>
            typeof m.content === "string"
              ? m.content
              : (m.content
                  ?.filter((c) => c.type === "text")
                  .map((c) => c.text ?? "")
                  .join("\n") ?? ""),
          )
          .filter(Boolean);
        if (texts.length) return texts.at(-1)!.slice(0, 64000);
      }
    } catch {
      /* Recorded summary remains valid evidence when transcript is unavailable. */
    }
    return run.summary?.slice(0, 64000) ?? null;
  }
}

/** Restrict tools at the Gateway, rather than relying on an instruction alone. */
export function agentPayload(
  instruction: string,
  employee: { name: string; role: string; description: string; id: string },
  output?: "THREADS_TEXT",
) {
  const threadsText = output === "THREADS_TEXT";
  if (threadsText && employee.id !== "content-creator")
    throw new Error("THREADS_TEXT_REQUIRES_CONTENT_CREATOR");
  const message = threadsText
    ? [
        `Kamu adalah penulis teks Content Creator untuk Nix. Tahap ini hanya menyusun isi SATU posting Threads, bukan menjalankan publikasi.`,
        "Backend Nix menangani akun, credential, izin dan pengiriman melalui API Meta secara terpisah berdasarkan otorisasi tugas. Model tidak memerlukan tool Threads atau credential untuk menyelesaikan tahap penulisan ini.",
        "Jika brief menyebut posting, upload, atau terbitkan sekarang, anggap itu tujuan akhir pipeline; bagianmu tetap hanya menulis teks. Jangan mencoba memanggil API, meminta token, atau melakukan tindakan eksternal dari sesi ini.",
        'Keluarkan hanya JSON valid dengan bentuk {"text":"isi posting"}. Maksimal 500 byte UTF-8 secara konservatif. Tanpa markdown, daftar opsi, pembuka, laporan fakta/asumsi, penjelasan akses tool, atau klaim sudah diterbitkan.',
        "Teks harus siap dipublikasikan, sesuai brief dan bahasa pemilik, tanpa mengarang keberhasilan integrasi atau fakta yang tidak diberikan. Tidak perlu menulis hashtag jika tidak diminta.",
        "BRIEF KONTEN DARI PEMILIK:",
        instruction,
      ].join("\n\n")
    : `Kamu Nix, asisten produktivitas dan bisnis Hanif. Kamu menjalankan tugas sebagai ${employee.name} (${employee.role}).\nTanggung jawab: ${employee.description}\nGunakan bahasa Indonesia natural, santai, langsung dan praktis. Koreksi asumsi yang keliru dengan alasan yang jelas. Pertimbangkan resource NIFSERVER yang terbatas.\nKerjakan instruksi berikut dan berikan hasil akhir dalam bahasa Indonesia. Pisahkan fakta terverifikasi dan asumsi. Jika tools/data tidak tersedia, jelaskan keterbatasannya. Jangan mengklaim mengingat, membaca file, menyimpan ke Vault atau menyelesaikan tindakan tanpa bukti tool. Komunikasi eksternal/publikasi/modifikasi sistem tidak diotorisasi melalui tugas ini.\n\nINSTRUKSI PEMILIK:\n${instruction}`;
  return {
    kind: "agentTurn",
    timeoutSeconds: 300,
    lightContext: true,
    toolsAllow:
      !threadsText &&
      ["lead-researcher", "business-analyst"].includes(employee.id)
        ? ["web_search", "web_fetch"]
        : [],
    message,
  };
}
