"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Clock3,
  LoaderCircle,
  Send,
  X,
} from "lucide-react";
import type { Employee, EmployeeWorkspace as EmployeeData } from "@nix/shared";
import { api } from "./api";
import {
  displayName,
  officeRole,
  stateInfo,
} from "../components/office/layout";
import { formatDate, taskLabels } from "./labels";
import { EmployeeEditor } from "./employee-editor";
import { ApprovalsPanel } from "./approvals";
import type { AutomationStatus, ThreadsStatus } from "@nix/shared";
import { suggestDailyRoutine, nixRole } from "@nix/shared";
import { RoutineList } from "./routine-list";
import { ThreadsPanel } from "./threads-panel";

export function EmployeeWorkspace({
  employee,
  refreshKey,
  onClose,
  onChanged,
  onTask,
  onAllTasks,
  roleCommand,
  stationId,
}: {
  employee: Employee;
  refreshKey: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onTask: (id: string) => void;
  onAllTasks: () => void;
  roleCommand?: string;
  stationId?: string;
}) {
  const [loaded, setLoaded] = useState<{
    key: string;
    data: EmployeeData;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [automation, setAutomation] = useState<AutomationStatus | null>(null);
  const [threads, setThreads] = useState<ThreadsStatus | null>(null);
  const [publish, setPublish] = useState(false);
  const [mode, setMode] = useState<"ONCE" | "DAILY">("ONCE");
  const [timeOfDay, setTimeOfDay] = useState("08:00");
  const [routineKind, setRoutineKind] = useState<
    "AGENT_TASK" | "WORKSPACE_REPORT"
  >(
    roleCommand && roleCommand !== "personal"
      ? "AGENT_TASK"
      : "WORKSPACE_REPORT",
  );
  const requestIdentity = useRef<{ key: string; id: string } | null>(null);
  const explicitMode = useRef(false);
  const key = `${employee.id}:${roleCommand ?? "all"}:${refreshKey}:${retry}`;
  useEffect(() => {
    const controller = new AbortController();
    void api<AutomationStatus>("/automation", { signal: controller.signal })
      .then(setAutomation)
      .catch(() => {
        /* A failed status read must not claim execution is ready. */
      });
    void api<EmployeeData>(
      `/employees/${employee.id}/workspace${roleCommand ? `?role=${encodeURIComponent(roleCommand)}` : ""}`,
      {
        signal: controller.signal,
      },
    )
      .then((data) => {
        setLoaded({ key, data });
        setError("");
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error
              ? error.message
              : "Data employee gagal dimuat.",
          );
      });
    return () => controller.abort();
  }, [employee.id, roleCommand, key]);
  const data = loaded?.key === key ? loaded.data : null;
  const role = officeRole(stationId ?? employee.id);
  const capability = nixRole(roleCommand);
  const state = stateInfo(employee.status);
  const name =
    stationId && stationId !== employee.id
      ? role.shortName
      : displayName(employee.id, employee.name, employee.role);
  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = instruction.trim();
    if (!text || busy) return;
    const posting =
      employee.id === "content-creator" && publish && mode === "ONCE";
    if (
      posting &&
      (!threads?.connected ||
        !threads.connectionVersion ||
        !threads.grantedScopes.includes("threads_content_publish") ||
        !automation?.enabled)
    ) {
      setError(
        "Aktifkan eksekusi OpenClaw dan koneksi Threads dengan izin posting terlebih dahulu.",
      );
      return;
    }
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const identityKey = JSON.stringify([
        employee.id,
        roleCommand,
        text,
        form.get("priority"),
        mode,
        timeOfDay,
        routineKind,
        posting ? threads?.connectionVersion : null,
      ]);
      if (requestIdentity.current?.key !== identityKey)
        requestIdentity.current = { key: identityKey, id: crypto.randomUUID() };
      const response = await api<{ task?: { executionState?: string } }>(
        mode === "DAILY" ? "/automation/routines" : "/tasks",
        {
          method: "POST",
          body: JSON.stringify(
            mode === "DAILY"
              ? {
                  clientRequestId: requestIdentity.current.id,
                  ...(roleCommand ? { nixRole: roleCommand } : {}),
                  kind: routineKind,
                  instruction: text,
                  timeOfDay,
                  timezone: "Asia/Jakarta",
                }
              : {
                  clientRequestId: requestIdentity.current.id,
                  title: text.split("\n")[0].slice(0, 160),
                  description: text,
                  assignedAgentId: employee.id,
                  ...(roleCommand ? { nixRole: roleCommand } : {}),
                  priority: form.get("priority"),
                  ...(posting
                    ? {
                        execute: true,
                        publishToThreads: {
                          connectionVersion: threads!.connectionVersion,
                        },
                      }
                    : {}),
                },
          ),
        },
      );
      setInstruction("");
      requestIdentity.current = null;
      setNotice(
        posting
          ? "Tugas diterima. Content Creator akan membuat satu posting dan langsung menerbitkannya ke akun Threads yang dipilih. Lihat detail tugas untuk hasil publikasi."
          : mode === "DAILY"
            ? "Rutinitas tersimpan. Menunggu konfirmasi scheduler OpenClaw; hasil akan dikirim ke Telegram pribadi."
            : response.task?.executionState &&
                response.task.executionState !== "NONE"
              ? employee.id === "content-creator"
                ? "Tugas draf masuk antrean. Hasil akan disimpan di Nix; tidak ada posting yang dikirim ke Threads."
                : "Tugas masuk antrean otomatis. Hasil akan muncul setelah OpenClaw mengonfirmasi eksekusi."
              : "Tugas tersimpan. Eksekusi otomatis belum diaktifkan pada server.",
      );
      await onChanged();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Tugas gagal disimpan.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="employee-drawer" aria-label={`Ruang kerja ${name}`}>
      <div className="drawer-top">
        <span>EMPLOYEE WORKSPACE</span>
        <button
          className="icon-button"
          aria-label="Tutup employee"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <div className="drawer-scroll">
        <div className="drawer-profile">
          <span
            className="profile-monogram"
            style={{ background: `${role.color}25`, color: role.color }}
          >
            {role.initials}
          </span>
          <div>
            <h2>{name}</h2>
            <p>{employee.role}</p>
            <span className="operational-status">
              <i style={{ background: state.color }} />
              {state.label}
            </span>
          </div>
        </div>
        <div className="employee-location">
          <span>{role.department}</span>
          <span>AI employee</span>
        </div>
        <p className="drawer-description">{employee.description}</p>
        {capability && (
          <div className="active-role-card">
            <span>
              ROLE AKTIF <code>/{capability.command}</code>
            </span>
            <strong>{capability.name}</strong>
            <p>{capability.responsibilities}</p>
          </div>
        )}
        {employee.id === "lead-researcher" && <ThreadsPanel />}
        {employee.id === "content-creator" && (
          <ThreadsPanel publishing onStatus={setThreads} />
        )}
        <div className="employee-stats">
          <div>
            <strong>{data?.stats.activeTasks ?? "-"}</strong>
            <span>Tugas aktif</span>
          </div>
          <div>
            <strong>{data?.stats.completedTasks ?? "-"}</strong>
            <span>Selesai</span>
          </div>
          <div>
            <strong>{data?.stats.pendingApprovals ?? "-"}</strong>
            <span>Approval</span>
          </div>
        </div>
        <form className="instruction-form" onSubmit={assign}>
          {automation?.lastError && employee.id !== "personal-assistant" && (
            <p className="alert" role="alert">
              {automation.lastError}
            </p>
          )}
          {automation?.enabled && (
            <p className="muted">
              {employee.id === "personal-assistant"
                ? "Eksekusi otomatis · hasil ke Telegram pribadi"
                : "Eksekusi otomatis · hasil di panel tugas"}
            </p>
          )}
          {
            <div className="routine-controls">
              <label>
                Pelaksanaan
                <select
                  aria-label="Pelaksanaan tugas"
                  value={mode}
                  onChange={(event) => {
                    const value = event.target.value as "ONCE" | "DAILY";
                    explicitMode.current = true;
                    setMode(value);
                    if (value === "DAILY") setPublish(false);
                    if (
                      value === "DAILY" &&
                      routineKind === "WORKSPACE_REPORT" &&
                      !instruction.trim()
                    )
                      setInstruction(
                        "Kirim laporan ringkasan tugas selesai, tugas tertunda, dan approval ke Telegram pribadi.",
                      );
                  }}
                >
                  <option value="ONCE">Sekali, jalankan langsung</option>
                  <option value="DAILY">Rutin setiap hari</option>
                </select>
              </label>
              {mode === "DAILY" && (
                <>
                  <label>
                    Jenis laporan
                    <select
                      aria-label="Jenis rutinitas"
                      value={routineKind}
                      onChange={(event) => {
                        const value = event.target.value as
                          "AGENT_TASK" | "WORKSPACE_REPORT";
                        setRoutineKind(value);
                        if (value === "WORKSPACE_REPORT")
                          setInstruction(
                            "Kirim laporan ringkasan tugas selesai, tugas tertunda, dan approval ke Telegram pribadi.",
                          );
                      }}
                    >
                      <option value="AGENT_TASK">
                        Kerjakan instruksi rutin
                      </option>
                      {(!roleCommand || roleCommand === "personal") && (
                        <option value="WORKSPACE_REPORT">
                          Laporan ringkasan tugas Nix
                        </option>
                      )}
                    </select>
                  </label>
                  <label>
                    Jam (WIB)
                    <input
                      type="time"
                      aria-label="Jam rutinitas WIB"
                      required
                      value={timeOfDay}
                      onChange={(event) => setTimeOfDay(event.target.value)}
                    />
                  </label>
                  <p className="muted">
                    Setiap hari {timeOfDay} WIB · Asia/Jakarta. Menyimpan
                    rutinitas mengizinkan pengiriman hasil ke Telegram pribadi
                    secara otomatis.
                  </p>
                </>
              )}
            </div>
          }
          <label htmlFor={`instruction-${employee.id}`}>
            Mau {name} kerjakan apa?
          </label>
          <textarea
            id={`instruction-${employee.id}`}
            value={instruction}
            onChange={(e) => {
              const value = e.target.value;
              setInstruction(value);
              if (
                employee.id === "personal-assistant" &&
                !explicitMode.current
              ) {
                const suggestion = suggestDailyRoutine(value);
                if (suggestion) {
                  setMode("DAILY");
                  setTimeOfDay(suggestion.timeOfDay);
                  setRoutineKind(suggestion.kind);
                }
              }
            }}
            placeholder={
              employee.id === "content-creator"
                ? "Contoh: Buat satu posting santai tentang manfaat website untuk UMKM."
                : "Contoh: Riset 10 bisnis yang membutuhkan website. Sertakan sumber publiknya..."
            }
            maxLength={10000}
            required
            rows={4}
          />
          {employee.id === "content-creator" && (
            <label>
              <input
                type="checkbox"
                checked={publish}
                disabled={
                  busy ||
                  mode === "DAILY" ||
                  (!publish &&
                    (!automation?.enabled ||
                      !threads?.connected ||
                      !threads.connectionVersion ||
                      !threads.grantedScopes.includes(
                        "threads_content_publish",
                      )))
                }
                onChange={(event) => setPublish(event.target.checked)}
              />
              {threads?.username
                ? `Posting langsung ke @${threads.username}`
                : "Posting langsung ke Threads"}
            </label>
          )}
          {employee.id === "content-creator" && (
            <small>
              {publish
                ? "Satu hasil teks akan langsung diterbitkan ke akun yang dipilih setelah selesai ditulis."
                : "Mode draf: hasil disimpan di Nix. Pilih Posting langsung untuk menerbitkan ke Threads."}
            </small>
          )}
          <div>
            <label className="instruction-priority">
              Prioritas
              <select
                name="priority"
                aria-label="Prioritas tugas"
                defaultValue="MEDIUM"
              >
                <option value="LOW">Rendah</option>
                <option value="MEDIUM">Normal</option>
                <option value="HIGH">Tinggi</option>
                <option value="URGENT">Mendesak</option>
              </select>
            </label>
            <button
              className="button primary"
              disabled={busy || !instruction.trim()}
            >
              {busy ? (
                <LoaderCircle size={15} className="spin" />
              ) : (
                <Send size={14} />
              )}
              {employee.id === "content-creator"
                ? publish
                  ? "Buat & posting"
                  : "Buat draf"
                : "Beri tugas"}
            </button>
          </div>
          <small>
            {automation?.enabled
              ? "Tugas dijalankan di server; dashboard boleh ditutup. Status dan hasil mengikuti konfirmasi OpenClaw."
              : "Tugas tersimpan di Nix. Eksekusi otomatis belum diaktifkan pada server."}
          </small>
        </form>
        <RoutineList
          automation={
            automation
              ? {
                  ...automation,
                  routines: automation.routines.filter(
                    (r) =>
                      (r.agentId ?? "personal-assistant") === employee.id &&
                      (!roleCommand ||
                        (r.nixRole
                          ? r.nixRole === roleCommand
                          : !["knowledge", "growth"].includes(roleCommand))),
                  ),
                }
              : null
          }
          onChanged={onChanged}
        />
        {error && (
          <div className="form-error" role="alert">
            {error}
            <button
              className="text-button"
              onClick={() => setRetry((n) => n + 1)}
            >
              Coba lagi
            </button>
          </div>
        )}
        {notice && (
          <p className="form-notice" role="status">
            {notice}
          </p>
        )}
        <section className="drawer-section">
          <div className="drawer-section-heading">
            <h3>Pekerjaan</h3>
            <button onClick={onAllTasks}>
              Lihat semua <ArrowUpRight size={13} />
            </button>
          </div>
          {!data && !error && (
            <p className="drawer-empty">
              <LoaderCircle size={14} className="spin" /> Memuat pekerjaan...
            </p>
          )}
          {data?.tasks.length === 0 && (
            <div className="drawer-empty">
              <Clock3 size={18} />
              <p>
                Belum ada tugas.
                <small>Mulai dengan memberi instruksi di atas.</small>
              </p>
            </div>
          )}
          {data?.tasks.slice(0, 6).map((task) => (
            <button
              className="office-task"
              key={task.id}
              onClick={() => onTask(task.id)}
            >
              <span className={`task-state-dot ${task.status.toLowerCase()}`} />
              <span>
                <strong>{task.title}</strong>
                <small>
                  {taskLabels[task.status]}
                  {task.deadline ? ` - ${formatDate(task.deadline)}` : ""}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
        </section>
        <details className="drawer-details">
          <summary>
            Aktivitas terbaru <span>{data?.activity.length ?? "-"}</span>
          </summary>
          <div>
            {data?.activity.length === 0 && (
              <p className="drawer-empty">Belum ada aktivitas tercatat.</p>
            )}
            {data?.activity.map((item) => (
              <div className="office-activity" key={item.id}>
                <time>{formatDate(item.createdAt)}</time>
                <p>{item.details}</p>
              </div>
            ))}
          </div>
        </details>
        <details className="drawer-details">
          <summary>
            Persetujuan <span>{data?.stats.pendingApprovals ?? "-"}</span>
          </summary>
          <ApprovalsPanel
            employeeId={employee.id}
            refreshKey={refreshKey}
            onChanged={onChanged}
          />
        </details>
        <details className="drawer-details">
          <summary>
            Proyek <span>{data?.projects.length ?? "-"}</span>
          </summary>
          {data?.projects.length === 0 && (
            <p className="drawer-empty">Belum ada proyek yang ditugaskan.</p>
          )}
          {data?.projects.map((project) => (
            <p className="office-project" key={project.id}>
              {project.name}
              <small>{project.status}</small>
            </p>
          ))}
        </details>
        <details className="drawer-details">
          <summary>Profil & tanggung jawab</summary>
          <p className="drawer-description">{employee.description}</p>
          <EmployeeEditor employee={employee} onChanged={onChanged} />
        </details>
        <p className="employee-truth">
          Status mengikuti data agent yang terverifikasi. Belum ada telemetri
          OpenClaw di aplikasi ini.
        </p>
      </div>
    </aside>
  );
}
