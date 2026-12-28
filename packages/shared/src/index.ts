import { z } from "zod";
import { nixRoleCommands } from "./nix-roles.ts";

export const taskStatuses = [
  "BACKLOG",
  "ASSIGNED",
  "IN_PROGRESS",
  "REVIEW",
  "COMPLETED",
  "BLOCKED",
  "FAILED",
  "CANCELLED",
] as const;
export const priorities = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const loginSchema = z
  .object({
    email: z
      .email()
      .max(254)
      .transform((value) => value.toLowerCase()),
    password: z.string().min(1).max(256),
  })
  .strict();
const taskFields = {
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(10000),
  assignedAgentId: z.string().min(1).max(80).nullable(),
  priority: z.enum(priorities),
  deadline: z.iso.datetime({ offset: true }).nullable(),
};
export const createTaskSchema = z
  .object({
    execute: z.boolean().optional(),
    publishToThreads: z
      .object({ connectionVersion: z.uuid() })
      .strict()
      .optional(),
    clientRequestId: z.uuid().optional(),
    nixRole: z.enum(nixRoleCommands).optional(),
    ...taskFields,
    description: taskFields.description.default(""),
    assignedAgentId: taskFields.assignedAgentId.default(null),
    priority: taskFields.priority.default("MEDIUM"),
    deadline: taskFields.deadline.default(null),
  })
  .strict();
export const routineSchema = z
  .object({
    clientRequestId: z.uuid().optional(),
    nixRole: z.enum(nixRoleCommands).optional(),
    kind: z.enum(["WORKSPACE_REPORT", "AGENT_TASK"]).default("AGENT_TASK"),
    instruction: z.string().trim().min(3).max(10000),
    timeOfDay: z
      .string()
      .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
      .default("08:00"),
    timezone: z
      .string()
      .max(80)
      .refine((value) => {
        try {
          new Intl.DateTimeFormat("id", { timeZone: value });
          return true;
        } catch {
          return false;
        }
      }, "Zona waktu tidak valid.")
      .default("Asia/Jakarta"),
  })
  .strict();
/** A visible daily-form suggestion; never activates a job without submitting it. */
export function suggestDailyRoutine(
  text: string,
): { timeOfDay: string; kind: "WORKSPACE_REPORT" | "AGENT_TASK" } | null {
  if (
    !/(?:setiap|tiap)\s+(?:hari|pagi)\b|\bharian\b|(?:setiap|tiap)\s+(?:jam|pukul)\s+\d{1,2}(?:[.:]\d{2})?\s+pagi\b/i.test(
      text,
    )
  )
    return null;
  if (/\bWITA\b|\bWIT\b/i.test(text)) return null;
  const times = [
    ...text.matchAll(
      /(?:jam|pukul)\s*(\d{1,2})(?:[.:](\d{2}))?\s*(pagi|siang|sore|malam)?/gi,
    ),
  ];
  if (times.length > 1) return null;
  let hour = times.length ? Number(times[0][1]) : 8;
  const minute = times.length ? Number(times[0][2] ?? 0) : 0;
  const period = times[0]?.[3]?.toLowerCase();
  if (hour > 23 || minute > 59 || (period && (hour < 1 || hour > 12)))
    return null;
  if (["siang", "sore", "malam"].includes(period ?? "") && hour < 12)
    hour += 12;
  if ((period === "pagi" || period === "malam") && hour === 12) hour = 0;
  return {
    timeOfDay: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    kind:
      /laporan|ringkasan/i.test(text) &&
      /tugas|task|approval|persetujuan/i.test(text)
        ? "WORKSPACE_REPORT"
        : "AGENT_TASK",
  };
}
export const updateRoutineSchema = z
  .object({
    enabled: z.boolean(),
    expectedVersion: z.number().int().positive(),
  })
  .strict();
export type RoutineItem = {
  agentId?: string;
  nixRole?: string | null;
  id: string;
  kind: string;
  instruction: string;
  timeOfDay: string;
  timezone: string;
  enabled: boolean;
  version: number;
  syncedVersion: number;
  syncError: string | null;
  cronJobId: string | null;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastRunStatus: string | null;
  deliveryStatus: string | null;
};
export type AutomationStatus = {
  enabled: boolean;
  connected: boolean;
  telegramConfigured: boolean;
  lastError: string | null;
  tools: "PUBLIC_RESEARCH_AND_TEXT";
  routines: RoutineItem[];
};
export const manualTaskStatusSchema = z
  .object({
    status: z.enum([
      "BACKLOG",
      "ASSIGNED",
      "REVIEW",
      "BLOCKED",
      "COMPLETED",
      "CANCELLED",
    ]),
    expectedUpdatedAt: z.iso.datetime({ offset: true }),
  })
  .strict();

export const updateTaskSchema = z
  .object(taskFields)
  .strict()
  .partial()
  .extend({
    expectedUpdatedAt: z.iso.datetime({ offset: true }),
  })
  .refine(
    (input) => Object.keys(input).length > 1,
    "Provide at least one change.",
  );
export const updateEmployeeSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    role: z.string().trim().min(2).max(80),
    description: z.string().trim().min(10).max(2000),
    department: z.enum([
      "Personal",
      "Executive",
      "Research",
      "Sales",
      "Creative",
      "Analysis",
    ]),
    expectedVersion: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export const taskQuerySchema = z
  .object({
    search: z.string().trim().max(200).default(""),
    status: z.enum(["ALL", ...taskStatuses]).default("ALL"),
    priority: z.enum(["ALL", ...priorities]).default("ALL"),
    employee: z.string().max(80).default("ALL"),
    page: z.coerce.number().int().min(1).max(10000).default(1),
  })
  .strict();
export const approvalStatuses = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "EXPIRED",
] as const;
export const approvalActions = [
  "SEND_EMAIL",
  "SEND_DM",
  "PUBLISH_CONTENT",
] as const;
export const approvalPayloadSchema = z
  .object({
    version: z.literal(1),
    target: z.string().trim().min(2).max(500),
    content: z.string().trim().min(10).max(10000),
    taskTitle: z.string(),
    taskUpdatedAt: z.iso.datetime({ offset: true }),
  })
  .strict();
export const requestApprovalSchema = approvalPayloadSchema
  .pick({ target: true, content: true })
  .extend({
    actionType: z.enum(approvalActions),
    expectedUpdatedAt: z.iso.datetime({ offset: true }),
  })
  .refine(
    (input) =>
      input.actionType !== "SEND_EMAIL" ||
      z.email().safeParse(input.target).success,
    "Invalid email target.",
  );
export const decideApprovalSchema = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    expectedPayloadHash: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export const approvalQuerySchema = z
  .object({
    status: z.enum(["ALL", ...approvalStatuses]).default("PENDING"),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    employee: z.string().min(1).max(80).optional(),
  })
  .strict();

export type Employee = {
  id: string;
  name: string;
  role: string;
  description: string;
  department: string;
  status: string;
  openclawAgentId: string | null;
  version: string;
  _count: { tasks: number };
};
export type WorkspaceTask = {
  nixRole?: string | null;
  threadsPublishRequested?: boolean;
  threadsPublication?: {
    state: string;
    username: string;
    text: string | null;
    permalink: string | null;
    error: string | null;
  } | null;
  executionState?: string;
  executionError?: string | null;
  id: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  deadline: string | null;
  createdAt: string;
  updatedAt: string;
  assignedAgentId: string | null;
  result: string | null;
  openclawRunId: string | null;
  assignedAgent: { id: string; name: string; role: string } | null;
};
export type TaskDetail = WorkspaceTask & {
  events: {
    id: string;
    eventType: string;
    description: string;
    createdAt: string;
  }[];
  eventCount: number;
};
export type TaskPage = {
  tasks: WorkspaceTask[];
  total: number;
  page: number;
  pageSize: number;
};
export type TaskBoard = {
  columns: {
    status: (typeof taskStatuses)[number];
    tasks: WorkspaceTask[];
    total: number;
  }[];
};
export type ApprovalItem = {
  id: string;
  actionType: string;
  status: (typeof approvalStatuses)[number];
  payload: z.infer<typeof approvalPayloadSchema> | null;
  payloadHash: string;
  createdAt: string;
  approvedAt: string | null;
  task: { id: string; title: string } | null;
  agent: { id: string; name: string } | null;
};
export type ApprovalPage = {
  approvals: ApprovalItem[];
  total: number;
  page: number;
  pageSize: number;
};
export type GatewayStatus = {
  status:
    | "NOT_CONFIGURED"
    | "UNVERIFIED"
    | "CHECKING"
    | "CONNECTED"
    | "STALE"
    | "UNREACHABLE"
    | "AUTH_FAILED"
    | "PAIRING_REQUIRED"
    | "UNSUPPORTED_PROTOCOL"
    | "READ_ACCESS_DENIED"
    | "AGENT_NOT_FOUND"
    | "IDENTITY_ERROR"
    | "ERROR";
  note: string;
  agentId: string;
  checkedAt: string | null;
  validUntil: string | null;
  serverVersion?: string;
  protocol?: number;
  deviceId?: string;
  pairingRequestId?: string;
  failedMethod?: "connect" | "health" | "agents.list";
  executionEnabled: boolean;
};
export type WorkspaceSnapshot = {
  office?: OfficeActivity;
  employees: Employee[];
  tasks: WorkspaceTask[];
  metrics: {
    employees: number;
    queuedTasks: number;
    completedTasks: number;
    pendingApprovals: number;
    leads: number;
  };
  activity: {
    id: string;
    activityType: string;
    details: string;
    createdAt: string;
  }[];
  approvals: {
    id: string;
    agentId: string | null;
    actionType: string;
    status: string;
    createdAt: string;
  }[];
  integration: GatewayStatus;
};

export type EmployeeWorkspace = {
  employee: Employee;
  tasks: WorkspaceTask[];
  stats: {
    totalTasks: number;
    activeTasks: number;
    completedTasks: number;
    pendingApprovals: number;
  };
  activity: WorkspaceSnapshot["activity"];
  projects: { id: string; name: string; status: string }[];
  lastActivityAt: string | null;
};

export const threadsPrivacyContact = "hanifsalmizah0@gmail.com";
export const threadsOAuthFailures = {
  INVALID_CALLBACK:
    "Callback Meta tidak lengkap atau tidak valid. Mulai login baru dari Lead Researcher.",
  COOKIE_MISSING:
    "Cookie login Threads tidak ditemukan. Buka Nix dan selesaikan login Meta pada browser serta domain yang sama; izinkan cookie situs, lalu mulai lagi.",
  STATE_INVALID:
    "Permintaan login sudah kedaluwarsa, digunakan, atau diganti login yang lebih baru. Mulai sekali lagi dari Lead Researcher dan jangan memuat ulang callback lama.",
  SESSION_EXPIRED:
    "Sesi Nix asal sudah berakhir. Masuk kembali ke Nix, lalu hubungkan Threads dari sesi tersebut.",
  NOT_CONFIGURED:
    "Integrasi Threads belum aktif pada backend. Periksa konfigurasi server dan restart backend setelah setup.",
  STATE_STORAGE_FAILED:
    "Backend gagal membaca data login Threads. Periksa migrasi database dan izin akses database server.",
  CODE_EXCHANGE_FAILED:
    "Backend gagal menukar kode login dengan token. Periksa pasangan Threads App ID/App Secret dan callback URL, lalu mulai login baru; kode lama tidak dapat dipakai ulang.",
  TOKEN_EXTENSION_FAILED:
    "Kode login sudah ditukar, tetapi backend gagal memperoleh token jangka panjang. Periksa log aman backend untuk kode respons Meta dan coba login baru.",
  APP_TOKEN_FAILED:
    "Backend gagal memperoleh token aplikasi untuk verifikasi. Periksa Threads App ID dan Threads App Secret dari use case Threads yang sama.",
  TOKEN_DEBUG_FAILED:
    "Backend gagal memeriksa token di Meta. Periksa izin aplikasi, konektivitas server, dan kode respons Meta di log aman backend.",
  TOKEN_INVALID:
    "Meta mengembalikan token yang tidak valid atau sudah kedaluwarsa. Mulai login Threads baru.",
  APP_ID_MISMATCH:
    "Token terdaftar untuk App ID yang berbeda dari konfigurasi Nix. Periksa ID dan secret khusus Threads dari aplikasi yang sama.",
  BASIC_SCOPE_MISSING:
    "Token belum memiliki izin threads_basic. Periksa izin aplikasi, akun tester, dan persetujuan akses, lalu hubungkan ulang.",
  PROFILE_READ_FAILED:
    "Token sudah diperiksa, tetapi profil akun gagal dibaca. Periksa izin threads_basic dan kode respons Meta di log aman backend.",
  ACCOUNT_ID_MISMATCH:
    "Identitas akun pada token berbeda dari profil yang dikembalikan Meta. Koneksi ditolak; periksa aplikasi dan akun yang digunakan.",
  SAVE_CONNECTION_FAILED:
    "Verifikasi Meta selesai, tetapi penyimpanan koneksi gagal. Periksa migrasi, izin tulis database, dan apakah akun sudah terhubung pada pemilik lain.",
  CONNECTION_CANCELLED:
    "Koneksi dibatalkan atau akses dicabut selama proses login. Mulai lagi setelah memeriksa izin akun.",
  PROVIDER_DENIED:
    "Meta mengembalikan penolakan otorisasi. Periksa akun tester serta izin aplikasi sebelum memulai login baru.",
  UNKNOWN:
    "Koneksi gagal dan penyebabnya belum dikenali. Periksa log aman backend, lalu mulai login baru dari kantor.",
} as const;
export type ThreadsOAuthFailureCode = keyof typeof threadsOAuthFailures;
export function isThreadsOAuthFailureCode(
  value: unknown,
): value is ThreadsOAuthFailureCode {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(threadsOAuthFailures, value)
  );
}
export type ThreadsStatus = {
  connectionVersion?: string | null;
  configured: boolean;
  connected: boolean;
  username: string | null;
  expiresAt: string | null;
  verifiedAt: string | null;
  reconnectRequired: boolean;
  grantedScopes: string[];
  publicSearchApproval: "NOT_VERIFIED";
};
export type ThreadsPost = {
  id: string;
  username: string | null;
  text: string;
  permalink: string | null;
  timestamp: string | null;
};
export type ThreadsResults = {
  posts: ThreadsPost[];
  after: string | null;
  mode: "OWN_POSTS" | "KEYWORD";
  notice: string;
};
export { nixRoles, nixRole, roleEmployee } from "./nix-roles.ts";

export const meetingSchema = z
  .object({
    clientRequestId: z.uuid(),
    topic: z.string().trim().min(3).max(140),
    agenda: z.string().trim().min(10).max(6000),
    participants: z
      .array(z.enum(nixRoleCommands))
      .min(2)
      .max(7)
      .refine(
        (items) => new Set(items).size === items.length,
        "Peran harus unik.",
      ),
  })
  .strict();
export type OfficeRoleActivity = {
  evidenceExpiresAt?: string | null;
  key: string;
  employeeId: string;
  status: string;
  queued: number;
  completed: number;
  task: {
    id: string;
    title: string;
    status: string;
    executionState: string;
  } | null;
};
export type MeetingSummary = {
  evidenceExpiresAt?: string | null;
  id: string;
  topic: string;
  agenda: string;
  participants: string[];
  taskId: string;
  status: string;
  executionState: string;
  live: boolean;
  createdAt: string;
};
export type OfficeActivity = {
  roles: OfficeRoleActivity[];
  meetings: MeetingSummary[];
  reports?: CEOReport[];
};
export type CEOReport = {
  taskId: string;
  revision: string;
  employeeId: string;
  roleKey: string;
  title: string;
  excerpt: string;
  completedAt: string;
};
