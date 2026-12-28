export const taskLabels: Record<string, string> = {
  BACKLOG: "Backlog",
  ASSIGNED: "Ditugaskan",
  IN_PROGRESS: "Dikerjakan",
  REVIEW: "Review",
  COMPLETED: "Selesai",
  BLOCKED: "Terhambat",
  FAILED: "Gagal",
  CANCELLED: "Dibatalkan",
};
export const priorityLabels: Record<string, string> = {
  LOW: "Rendah",
  MEDIUM: "Sedang",
  HIGH: "Tinggi",
  URGENT: "Mendesak",
};
export const approvalLabels: Record<string, string> = {
  PENDING: "Menunggu",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  EXPIRED: "Kedaluwarsa",
};
export const actionLabels: Record<string, string> = {
  SEND_EMAIL: "Kirim email",
  SEND_DM: "Kirim pesan langsung",
  PUBLISH_CONTENT: "Publikasikan konten",
};
export function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
export function localDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
