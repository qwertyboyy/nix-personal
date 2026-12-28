import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Database, Transaction } from "@nix/database";
import { nixRole, nixRoles, roleEmployee } from "@nix/shared";
import type { AutomationService } from "../automation/service.ts";
import { verifiedEmployee } from "../automation/status.ts";
import { generatedThreadsText } from "../threads/publisher.ts";
import {
  WorkspaceError,
  approvalHash,
  decideWorkspaceApproval,
} from "../routes/core.ts";

export const telegramCommandSchema = z
  .object({
    requestId: z.uuid(),
    channel: z.literal("telegram"),
    accountId: z.literal("default"),
    senderId: z.string().regex(/^[1-9]\d{3,19}$/),
    from: z.string().regex(/^telegram:[1-9]\d{3,19}$/),
    isAuthorizedSender: z.literal(true),
    command: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/),
    args: z.string().max(4096).default(""),
  })
  .strict();
type Input = z.infer<typeof telegramCommandSchema>;
const fail = (message: string): never => {
  throw new WorkspaceError(409, message);
};
const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const clean = (value: string, max = 100) =>
  value.replace(/[\p{Cc}]/gu, " ").slice(0, max);
const help = [
  "Nix — pilih peran, lalu tulis instruksi:",
  ...nixRoles.map((role) => `/${role.command} <instruksi> — ${role.name}`),
  "",
  "/assign <peran> <instruksi> — sama dengan command peran",
  "/employees · /tasks [peran] [halaman] · /result <id> [halaman]",
  "/today · /activity · /approvals [id] · /report · /nix status",
  "/nix approve|reject <id-approval> <kode-review>",
  "/findclients <kriteria> · /leads · /pipeline",
  "/threads — akun; /threads draft <brief>; /threads publish <id> <kode-review>",
  "/nix routines · /nix daily <peran> <HH:mm> <instruksi> (WIB)",
  "/nix pause|resume <id-rutin> <versi> · /nix cancel <id-tugas>",
  "Tugas biasa menghasilkan draft/analisis. Reminder, Vault, file dan kontak eksternal hanya tersedia sesuai integrasi yang terverifikasi.",
].join("\n");

/** Only called by the local Unix socket bridge, never a browser/public API. */
export class TelegramCommands {
  constructor(
    private database: Database,
    private automation: AutomationService,
  ) {}

  async execute(value: unknown): Promise<{ text: string }> {
    const input = telegramCommandSchema.parse(value);
    const fingerprint = digest(input);
    const response = await this.database.$transaction(async (tx) => {
      const settings = await tx.automationSettings.findUnique({
        where: { id: "workspace" },
      });
      if (
        !settings?.telegramAuthorizedAt ||
        settings.telegramAccountId !== input.accountId ||
        settings.telegramTo !== input.senderId ||
        input.from !== `telegram:${input.senderId}`
      )
        throw new WorkspaceError(
          403,
          "Command Nix hanya tersedia di chat pribadi pemilik yang dikonfirmasi saat setup automation.",
        );
      const receipt = await tx.telegramCommandReceipt.findUnique({
        where: { requestId: input.requestId },
      });
      if (receipt) {
        if (receipt.fingerprint !== fingerprint)
          fail("Identitas permintaan sudah digunakan untuk command lain.");
        return { text: receipt.response };
      }
      const result = await this.dispatch(tx, input, settings.instanceId);
      // One response and its writes commit together. Replaying the same request cannot repeat an effect.
      if (result.changed)
        await tx.telegramCommandReceipt.create({
          data: {
            requestId: input.requestId,
            fingerprint,
            response: result.text,
          },
        });
      return { text: result.text };
    });
    this.automation.events.emit("change");
    this.automation.wake();
    return response;
  }

  private requireExecution() {
    if (!this.automation.config.executionEnabled)
      fail(
        "Eksekusi belum aktif. Jalankan setup automation di server sebelum memberi tugas.",
      );
  }
  private async employee(tx: Transaction, command: string) {
    const role = nixRole(command);
    if (!role)
      return fail("Peran tidak dikenal. Ketik /nix untuk daftar tujuh peran.");
    const employee = await tx.agent.findUnique({
      where: { id: role.employeeId },
    });
    if (
      !employee ||
      employee.openclawAgentId !== this.automation.config.openclaw.agentId
    )
      return fail("Mapping employee ke agent existing belum siap.");
    return roleEmployee(employee, command);
  }
  private async createTask(
    tx: Transaction,
    input: Input,
    instanceId: string,
    command: string,
    instruction: string,
    threadsDraft = false,
  ) {
    this.requireExecution();
    const employee = await this.employee(tx, command);
    if (instruction.trim().length < 3)
      return {
        text: `Gunakan /${command} <instruksi minimal 3 karakter>.`,
        changed: false,
      };
    const task = await tx.task.create({
      data: {
        clientRequestId: input.requestId,
        title: clean(instruction.trim(), 140),
        description: instruction.trim(),
        assignedAgentId: employee.id,
        nixRole: command,
        source: "TELEGRAM",
        status: "ASSIGNED",
        telegramDeliveryRequested: true,
        threadsDraftRequested: threadsDraft,
        executionState: "QUEUED",
        executionKey: `nix:${instanceId}:task:${randomUUID()}`,
        executionRequestedAt: new Date(),
      },
    });
    await tx.taskEvent.create({
      data: {
        taskId: task.id,
        eventType: "TELEGRAM_ASSIGNED",
        description: `Pemilik memberi tugas melalui Telegram sebagai ${employee.role}; menunggu eksekusi OpenClaw.`,
      },
    });
    await tx.activityLog.create({
      data: {
        taskId: task.id,
        agentId: employee.id,
        activityType: "TELEGRAM_ASSIGNED",
        details: `Telegram /${command}: ${task.title}`,
      },
    });
    return {
      text: `Masuk antrean ${employee.role}.\nID: ${task.id}\n${task.title}\nHasil akan dikirim ke Telegram pribadi. Cek /result ${task.id}\n${threadsDraft ? "Draft Threads belum diotorisasi untuk terbit. Tinjau hasil sebelum /threads publish." : "Belum selesai dieksekusi; publikasi/outreach tidak diotorisasi."}`,
      changed: true,
    };
  }

  private async dispatch(
    tx: Transaction,
    input: Input,
    instanceId: string,
  ): Promise<{ text: string; changed: boolean }> {
    let command = input.command;
    let args = input.args.trim();
    if (command === "nix") {
      const match = /^(\S+)\s*([\s\S]*)$/.exec(args);
      command = match?.[1].toLowerCase() ?? "help";
      args = match?.[2].trim() ?? "";
    }
    const reply = (text: string) => ({ text, changed: false });
    if (command === "help" || command === "start" || command === "roles")
      return reply(help);
    if (command === "assign") {
      const match = /^(\S+)\s+([\s\S]+)$/.exec(args);
      if (!match)
        return reply(
          "Gunakan /assign <peran> <instruksi>. Ketik /nix untuk daftar peran.",
        );
      return this.createTask(
        tx,
        input,
        instanceId,
        match[1].toLowerCase(),
        match[2],
      );
    }
    if (nixRole(command)) {
      if (!args)
        return reply(
          `/${command} <instruksi> — ${nixRole(command)!.name}\n${nixRole(command)!.responsibilities}`,
        );
      return this.createTask(tx, input, instanceId, command, args);
    }
    if (command === "findclients") {
      if (!args)
        return reply(
          "Gunakan /findclients <pasar, layanan, dan kriteria>. Hasil berupa riset bersumber, tanpa menghubungi prospek otomatis.",
        );
      return this.createTask(
        tx,
        input,
        instanceId,
        "research",
        `Cari prospek dari sumber publik yang diizinkan sesuai kriteria: ${args}\nSertakan sumber URL, fakta, asumsi dan alasan kualifikasi. Jangan mengarang kontak atau intent membeli. Hasil riset tidak otomatis dimasukkan ke CRM atau dihubungi.`,
      );
    }
    if (command === "employees") {
      const employees = await tx.agent.findMany({ orderBy: { id: "asc" } });
      return reply(
        [
          "Employee Nix (profil logis pada agent existing):",
          ...employees.map(
            (e) => `${clean(e.name)}: ${verifiedEmployee(e).status}`,
          ),
          "",
          ...nixRoles.map((r) => `/${r.command} → ${r.employeeId}`),
        ].join("\n"),
      );
    }
    if (command === "tasks" || command === "today") {
      const match = /^(?:(\S+?)(?:\s+(\d+))?)?$/.exec(args);
      if (!match) return reply("Gunakan /tasks [peran] [halaman].");
      const role = nixRole(match[1]);
      const page = Number(
        match[2] ?? (/^\d+$/.test(match[1] ?? "") ? match[1] : 1),
      );
      if (
        (match[1] && !role && !/^\d+$/.test(match[1])) ||
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > 10000
      )
        return reply("Gunakan /tasks [peran] [halaman 1–10000].");
      // WIB day boundaries are explicit; execution host timezone is irrelevant.
      const day = new Date(
        new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }) +
          "T00:00:00+07:00",
      );
      const rows = await tx.task.findMany({
        where: {
          ...(role
            ? {
                assignedAgentId: role.employeeId,
                OR: [{ nixRole: role.command }, { nixRole: null }],
              }
            : {}),
          ...(command === "today"
            ? {
                createdAt: { gte: day, lt: new Date(day.getTime() + 86400000) },
              }
            : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * 8,
        take: 8,
      });
      return reply(
        [
          `${command === "today" ? "Tugas dibuat hari ini (WIB)" : "Tugas Nix"}, halaman ${page}:`,
          ...rows.map(
            (t) =>
              `${t.id}\n${clean(t.title, 100)} — ${t.status} / ${t.executionState}${t.nixRole ? ` (${t.nixRole})` : ""}`,
          ),
          ...(rows.length
            ? ["Cek /result <id>. Halaman berikut: /tasks [peran] <halaman>."]
            : ["Tidak ada catatan pada halaman ini."]),
        ].join("\n\n"),
      );
    }
    if (command === "result") {
      const match = /^(\S+)(?:\s+(\d+))?$/.exec(args);
      const page = Number(match?.[2] ?? 1);
      if (!match || !Number.isSafeInteger(page) || page < 1 || page > 10000)
        return reply("Gunakan /result <id-tugas> [halaman].");
      const task = await tx.task.findUnique({
        where: { id: match[1] },
        include: { threadsPublication: true },
      });
      if (!task) return reply("Tugas tidak ditemukan.");
      const text =
        generatedThreadsText(task.result) ??
        task.result ??
        "Belum ada hasil eksekusi yang tersimpan.";
      const chunks = text.match(/[\s\S]{1,1200}/gu) ?? [""];
      let preview = "";
      if (
        task.threadsDraftRequested &&
        task.executionState === "SUCCEEDED" &&
        !task.threadsPublishRequested
      ) {
        const account = await tx.threadsAccount.findFirst();
        const draft = generatedThreadsText(task.result);
        if (account?.username && draft)
          preview = `\nDraft untuk @${clean(account.username)}:\n/threads publish ${task.id} ${this.publishHash(task, account.generation, draft)}`;
      }
      return reply(
        `${task.id} — ${task.status} / ${task.executionState}\n${clean(task.title, 120)}\nHalaman ${page}/${chunks.length}\n\n${chunks[page - 1] ?? "Halaman tidak tersedia."}${task.executionError ? `\n${clean(task.executionError, 250)}` : ""}${task.threadsPublication ? `\nThreads: ${task.threadsPublication.state}\n${task.threadsPublication.permalink ?? "Belum ada URL publikasi terkonfirmasi."}` : ""}${preview}`,
      );
    }
    if (command === "report" || command === "status") {
      const counts = await tx.task.groupBy({ by: ["status"], _count: true });
      const pending = await tx.approval.count({ where: { status: "PENDING" } });
      return reply(
        [
          "Catatan Nix saat ini:",
          ...counts.map((c) => `${c.status}: ${c._count}`),
          `Approval pending: ${pending}`,
          `Eksekusi: ${this.automation.config.executionEnabled ? "diaktifkan" : "nonaktif"}.`,
          `Koneksi worker terakhir: ${this.automation.connected ? "terverifikasi pada siklus worker terakhir" : "Unknown"}.`,
          "Status berasal dari database/worker; bukan klaim live health bot.",
        ].join("\n"),
      );
    }
    if (command === "activity") {
      const rows = await tx.activityLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
      });
      return reply(
        rows
          .map(
            (r) =>
              `${r.createdAt.toISOString()} ${r.activityType}\n${clean(r.details, 150)}`,
          )
          .join("\n\n") || "Belum ada aktivitas tercatat.",
      );
    }
    if (command === "approvals") {
      if (args) {
        const approval = await tx.approval.findUnique({ where: { id: args } });
        if (!approval) return reply("Approval tidak ditemukan.");
        if (approval.payload.length > 1800)
          return reply(
            `Payload terlalu panjang untuk ditinjau utuh di Telegram. Tinjau di ${this.automation.config.origin}. Tidak ada kode approval parsial yang diterbitkan.`,
          );
        return reply(
          `${approval.id} — ${approval.status}\n${clean(approval.actionType)}\nPayload lengkap:\n${approval.payload}\n\nSetuju: /nix approve ${approval.id} ${approvalHash(approval)}\nTolak: /nix reject ${approval.id} ${approvalHash(approval)}\nKeputusan hanya dicatat; tidak mengirim outreach.`,
        );
      }
      const rows = await tx.approval.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 10,
      });
      return reply(
        [
          "Approval pending:",
          ...rows.map((r) => `${r.id} — ${clean(r.actionType)}`),
          "Tinjau /approvals <id>. Keputusan approval tidak otomatis mengirim outreach.",
        ].join("\n"),
      );
    }
    if (command === "approve" || command === "reject") {
      const match = /^(\S+) ([a-f0-9]{64})$/.exec(args);
      if (!match)
        return reply(
          "Tinjau /approvals <id>, lalu gunakan /nix approve|reject <id> <kode-review>.",
        );
      const outcome = await decideWorkspaceApproval(tx, match[1], {
        expectedPayloadHash: match[2],
        decision: command === "approve" ? "APPROVED" : "REJECTED",
      });
      return {
        text: `${outcome.status}. ${outcome.expired ? "Konteks berubah; siapkan draft baru." : "Keputusan dicatat."} Tindakan eksternal belum dieksekusi.`,
        changed: true,
      };
    }
    if (command === "leads") {
      const rows = await tx.lead.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
      });
      return reply(
        rows
          .map(
            (r) =>
              `${clean(r.businessName)} — ${r.status}\nSumber: ${clean(r.sourceUrl, 200)}\nSkor: ${r.leadScore ?? "Unknown"}`,
          )
          .join("\n\n") || "Belum ada lead tersimpan di CRM.",
      );
    }
    if (command === "pipeline") {
      const rows = await tx.lead.groupBy({ by: ["status"], _count: true });
      return reply(
        [
          "Pipeline CRM:",
          ...[
            "NEW",
            "QUALIFIED",
            "DRAFT_READY",
            "CONTACTED",
            "RESPONDED",
            "NEGOTIATION",
            "WON",
            "LOST",
          ].map(
            (s) => `${s}: ${rows.find((r) => r.status === s)?._count ?? 0}`,
          ),
        ].join("\n"),
      );
    }
    if (command === "routines") {
      const rows = await tx.routine.findMany({
        orderBy: { createdAt: "desc" },
        take: 20,
      });
      return reply(
        rows
          .map(
            (r) =>
              `${r.id} v${r.version}\n${r.nixRole ?? r.agentId} ${r.timeOfDay} ${r.timezone}: ${r.enabled ? "enabled" : "paused"}, ${r.syncedVersion === r.version && r.cronJobId ? "tersinkron" : "menunggu scheduler"}`,
          )
          .join("\n\n") || "Belum ada rutinitas.",
      );
    }
    if (command === "daily") {
      const match = /^(\S+)\s+((?:[01]\d|2[0-3]):[0-5]\d)\s+([\s\S]{3,})$/.exec(
        args,
      );
      if (!match)
        return reply(
          "Gunakan /nix daily <peran> <HH:mm> <instruksi>. Jadwal setiap hari WIB, hasil ke Telegram pribadi; tidak memublikasikan konten.",
        );
      this.requireExecution();
      const employee = await this.employee(tx, match[1]);
      if ((await tx.routine.count()) >= 20)
        fail(
          "Maksimal 20 rutinitas. Tinjau rutinitas existing terlebih dahulu.",
        );
      const routine = await tx.routine.create({
        data: {
          clientRequestId: input.requestId,
          agentId: employee.id,
          nixRole: match[1],
          instruction: match[3],
          timeOfDay: match[2],
          timezone: "Asia/Jakarta",
        },
      });
      await tx.activityLog.create({
        data: {
          agentId: employee.id,
          activityType: "TELEGRAM_ROUTINE_CREATED",
          details: `Pemilik mengotorisasi rutinitas ${routine.id} /${match[1]} ${match[2]} WIB ke Telegram pribadi; menunggu scheduler.`,
        },
      });
      return {
        text: `Rutinitas ${routine.id} v${routine.version} disimpan, setiap ${match[2]} WIB. Menunggu konfirmasi scheduler; cek /nix routines.`,
        changed: true,
      };
    }
    if (command === "pause" || command === "resume") {
      const match = /^(\S+)\s+(\d+)$/.exec(args);
      if (!match)
        return reply(
          "Gunakan /nix pause|resume <id-rutin> <versi dari /nix routines>.",
        );
      this.requireExecution();
      const changed = await tx.routine.updateMany({
        where: { id: match[1], version: Number(match[2]) },
        data: { enabled: command === "resume", version: { increment: 1 } },
      });
      if (!changed.count)
        fail(
          "Rutinitas tidak ditemukan atau versinya berubah. Cek /nix routines.",
        );
      await tx.activityLog.create({
        data: {
          activityType: "TELEGRAM_ROUTINE_UPDATED",
          details: `Pemilik meminta ${command} rutinitas ${match[1]}; menunggu scheduler. Run yang sudah berjalan tidak dibatalkan.`,
        },
      });
      return {
        text: "Perubahan disimpan; tunggu konfirmasi /nix routines. Run yang sedang berjalan tetap berjalan.",
        changed: true,
      };
    }
    if (command === "cancel") {
      const changed = await tx.task.updateMany({
        where: { id: args, executionState: "QUEUED" },
        data: { status: "CANCELLED", executionState: "CANCELLED" },
      });
      if (!changed.count)
        fail(
          "Tugas tidak ditemukan atau sudah dikirim ke Gateway. Pembatalan belum dikonfirmasi.",
        );
      await tx.taskEvent.create({
        data: {
          taskId: args,
          eventType: "QUEUE_CANCELLED",
          description:
            "Pemilik membatalkan antrean melalui Telegram sebelum dispatch.",
        },
      });
      await tx.activityLog.create({
        data: {
          taskId: args,
          activityType: "TELEGRAM_QUEUE_CANCELLED",
          details: "Pemilik membatalkan tugas sebelum dikirim ke Gateway.",
        },
      });
      return {
        text: "Tugas dibatalkan sebelum dikirim ke Gateway.",
        changed: true,
      };
    }
    if (command === "threads")
      return this.threadsCommand(tx, input, instanceId, args);
    return reply("Command Nix tidak dikenal. Ketik /nix untuk bantuan.");
  }

  private publishHash(
    task: { id: string; updatedAt: Date },
    generation: string,
    text: string,
  ) {
    return digest([task.id, task.updatedAt.toISOString(), generation, text]);
  }
  private async threadsCommand(
    tx: Transaction,
    input: Input,
    instanceId: string,
    args: string,
  ) {
    const reply = (text: string) => ({ text, changed: false });
    if (args.startsWith("draft "))
      return this.createTask(
        tx,
        input,
        instanceId,
        "social",
        args.slice(6),
        true,
      );
    const owner = await tx.user.findFirstOrThrow();
    const account = await tx.threadsAccount.findUnique({
      where: { userId: owner.id },
    });
    if (!args || args === "account")
      return reply(
        `Akun Threads: ${account?.username ? `@${clean(account.username)}` : "belum terhubung"}.\nStatus berdasarkan koneksi tersimpan, bukan pembacaan live Meta.\n/threads draft <brief> untuk satu draft teks; tinjau /result sebelum /threads publish <id> <kode-review>.`,
      );
    const match = /^publish (\S+) ([a-f0-9]{64})$/.exec(args);
    if (!match)
      return reply(
        "Gunakan /threads, /threads draft <brief>, atau /threads publish <id> <kode-review dari /result>.",
      );
    this.requireExecution();
    const task = await tx.task.findUnique({ where: { id: match[1] } });
    const text = generatedThreadsText(task?.result ?? null);
    if (
      !task ||
      !task.threadsDraftRequested ||
      task.assignedAgentId !== "content-creator" ||
      task.executionState !== "SUCCEEDED" ||
      !text
    )
      return fail(
        "Draft Threads belum siap. Cek hasil tugas; buat draft baru bila formatnya tidak valid.",
      );
    if (
      !this.automation.config.threads.enabled ||
      !account?.encryptedToken ||
      !account.threadsUserId ||
      !account.username ||
      account.reconnectRequired ||
      !account.expiresAt ||
      account.expiresAt.getTime() <= Date.now() ||
      !JSON.parse(account.grantedScopes).includes("threads_content_publish")
    )
      return fail(
        "Koneksi Threads atau izin posting belum aktif. Perbarui melalui setup existing.",
      );
    if (task.threadsPublishRequested)
      return reply(
        "Publikasi tugas ini sudah diminta. Cek /result; tidak dikirim ulang.",
      );
    if (this.publishHash(task, account.generation, text) !== match[2])
      return fail(
        "Draft atau akun berubah. Tinjau ulang /result sebelum menyetujui publikasi.",
      );
    await tx.threadsPublication.create({
      data: {
        taskId: task.id,
        userId: owner.id,
        accountGeneration: account.generation,
        threadsUserId: account.threadsUserId,
        username: account.username,
        text,
      },
    });
    await tx.task.update({
      where: { id: task.id },
      data: { threadsPublishRequested: true, status: "IN_PROGRESS" },
    });
    await tx.taskEvent.create({
      data: {
        taskId: task.id,
        eventType: "THREADS_PUBLISH_AUTHORIZED",
        description: `Pemilik menyetujui draft persis hasil review untuk @${account.username} melalui Telegram.`,
      },
    });
    await tx.activityLog.create({
      data: {
        taskId: task.id,
        agentId: task.assignedAgentId,
        activityType: "THREADS_PUBLISH_AUTHORIZED",
        details:
          "Otorisasi eksplisit Telegram terikat draft dan generation akun; menunggu bukti Meta.",
      },
    });
    return {
      text: `Satu publikasi ke @${clean(account.username)} diotorisasi. Belum dinyatakan terbit; cek /result ${task.id} untuk status dan URL dari Meta.`,
      changed: true,
    };
  }
}
