import { request } from "node:http";
import { randomUUID } from "node:crypto";
import path from "node:path";

export const commandMenu = [
  ["nix", "Menu Nix, status, antrean dan rutinitas semua peran"],
  ["personal", "Personal Assistant: prioritas, agenda dan tugas"],
  ["knowledge", "Second Brain: pengetahuan, dokumentasi dan keputusan"],
  ["business", "Business Development: layanan, proposal dan peluang"],
  ["social", "Social Media & Marketing: ide, draft dan strategi"],
  ["research", "Research: riset bersumber dan perbandingan"],
  ["work", "Work & Data: analisis, dokumen dan laporan"],
  ["growth", "Personal Development: karier, belajar dan interview"],
  ["employees", "Lihat employee dan status berdasarkan catatan Nix"],
  ["tasks", "Daftar tugas: /tasks [peran] [halaman]"],
  ["assign", "Beri tugas: /assign <peran> <instruksi>"],
  ["result", "Hasil: /result <id-tugas> [halaman]"],
  ["today", "Tugas yang dibuat hari ini (WIB)"],
  ["activity", "Aktivitas Nix terbaru"],
  ["approvals", "Daftar approval yang perlu ditinjau"],
  ["report", "Ringkasan catatan tugas dan approval"],
  ["findclients", "Riset prospek dari sumber publik yang diizinkan"],
  ["leads", "Daftar prospek tersimpan di CRM"],
  ["pipeline", "Jumlah prospek per tahap CRM"],
  ["threads", "Akun Threads, draft dan persetujuan publikasi"],
];

/** HTTP over an owner-only Unix socket; no new TCP listener, bot token or polling. */
export function callBridge(socketPath, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = request(
      {
        socketPath,
        path: "/command",
        method: "POST",
        timeout: 10000,
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(data),
        },
      },
      (res) => {
        let bytes = 0;
        const chunks = [];
        res.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes > 64 * 1024) {
            res.destroy();
            reject(new Error("BRIDGE_RESPONSE_TOO_LARGE"));
          } else chunks.push(chunk);
        });
        res.on("error", reject);
        res.on("end", () => {
          try {
            const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            if (typeof value.text !== "string" || value.text.length > 4000)
              throw new Error("INVALID_REPLY");
            resolve({ text: value.text });
          } catch {
            reject(new Error("INVALID_REPLY"));
          }
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("BRIDGE_TIMEOUT")));
    req.on("error", reject);
    req.end(data);
  });
}

export function registerCommands(api, transport = callBridge) {
  const socketPath =
    api.pluginConfig?.socketPath ??
    "/opt/nifserver-ai/shared/data/telegram-bridge/commands.sock";
  if (typeof socketPath !== "string" || !path.isAbsolute(socketPath))
    throw new Error("Nix requires an absolute local socket path.");
  for (const [name, description] of commandMenu)
    api.registerCommand({
      name,
      description,
      channels: ["telegram"],
      acceptsArgs: true,
      requireAuth: true,
      handler: async (ctx) => {
        // Fail closed without a verified private source. Group/topic messages never reach the bridge.
        if (
          ctx.channel !== "telegram" ||
          ctx.accountId !== "default" ||
          ctx.isAuthorizedSender !== true ||
          !/^[1-9]\d{3,19}$/.test(ctx.senderId ?? "") ||
          ctx.from !== `telegram:${ctx.senderId}` ||
          ctx.messageThreadId !== undefined ||
          ctx.threadParentId !== undefined
        )
          return {
            text: "Command Nix hanya untuk chat pribadi pemilik pada bot Telegram existing.",
          };
        const body = {
          requestId: randomUUID(),
          channel: "telegram",
          accountId: ctx.accountId,
          senderId: ctx.senderId,
          from: ctx.from,
          isAuthorizedSender: true,
          command: name,
          args: ctx.args ?? "",
        };
        // A lost ACK may be retried with this SAME request id. Never generate another id on retry.
        try {
          return await transport(socketPath, body);
        } catch {
          try {
            return await transport(socketPath, body);
          } catch {
            return {
              text: "Backend Nix belum dapat dikonfirmasi. Cek /tasks sebelum mengulang penugasan. Chat OpenClaw existing tetap terpisah dari command Nix.",
            };
          }
        }
      },
    });
}

const plugin = {
  id: "nix-telegram-commands",
  name: "Nix Telegram Commands",
  register: registerCommands,
};
export default plugin;
