import SQLite from "better-sqlite3";

/** Deterministic report: no invented activity, private account fields, or model call. */
export function workspaceReport(filename: string, now = new Date()) {
  const database = new SQLite(filename, {
    readonly: true,
    fileMustExist: true,
    timeout: 5000,
  });
  try {
    const counts = database
      .prepare("SELECT status, COUNT(*) AS count FROM Task GROUP BY status")
      .all() as { status: string; count: number }[];
    const count = (statuses: string[]) =>
      counts
        .filter((v) => statuses.includes(v.status))
        .reduce((total, v) => total + v.count, 0);
    const approvals = database
      .prepare(
        "SELECT COUNT(*) AS count FROM Approval WHERE status = 'PENDING'",
      )
      .get() as { count: number };
    const latest = database
      .prepare(
        "SELECT title FROM Task WHERE status NOT IN ('COMPLETED','CANCELLED','FAILED') ORDER BY createdAt DESC LIMIT 5",
      )
      .all() as { title: string }[];
    const finished = database
      .prepare(
        "SELECT title FROM Task WHERE status = 'COMPLETED' ORDER BY updatedAt DESC LIMIT 5",
      )
      .all() as { title: string }[];
    const title = (value: string) =>
      value.replace(/\p{Cc}+/gu, " ").slice(0, 160);
    const date = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "full",
    }).format(now);
    return [
      `Laporan Nix — ${date} (WIB)`,
      "Ringkasan database saat laporan dibuat:",
      `Selesai: ${count(["COMPLETED"])} tugas (total).`,
      `Sedang dikerjakan: ${count(["IN_PROGRESS"])}.`,
      `Tertunda/antrean: ${count(["BACKLOG", "ASSIGNED", "REVIEW", "BLOCKED"])}.`,
      `Gagal: ${count(["FAILED"])}.`,
      `Menunggu approval: ${approvals.count}.`,
      "",
      "Tugas aktif/tertunda terbaru:",
      ...(latest.length
        ? latest.map((t) => `• ${title(t.title)}`)
        : ["Tidak ada."]),
      "",
      "Tugas selesai terbaru:",
      ...(finished.length
        ? finished.map((t) => `• ${title(t.title)}`)
        : ["Belum ada."]),
      "",
      "Status berasal dari catatan tugas Nix; aktivitas Telegram di luar Nix belum termasuk.",
    ].join("\n");
  } finally {
    database.close();
  }
}
