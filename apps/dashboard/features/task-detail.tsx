"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Clock3, LoaderCircle, Pencil, ShieldCheck } from "lucide-react";
import type { Employee, TaskDetail as TaskDetailData } from "@nix/shared";
import { api } from "./api";
import { TaskFields, taskInput } from "../components/task-fields";
import { actionLabels, formatDate, priorityLabels, taskLabels } from "./labels";

export function TaskDetail({
  id,
  employees,
  onChanged,
}: {
  id: string;
  employees: Employee[];
  onChanged: () => Promise<void>;
}) {
  const [task, setTask] = useState<TaskDetailData | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState("");
  const [action, setAction] = useState("SEND_EMAIL");
  useEffect(() => {
    let cancelled = false;
    void api<{ task: TaskDetailData }>(`/tasks/${id}`)
      .then((data) => {
        if (!cancelled) setTask(data.task);
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setError(
            error instanceof Error ? error.message : "Detail gagal dimuat.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [id]);
  useEffect(() => {
    if (editing || draft || status) return;
    const events = new EventSource("/api/automation/events");
    const update = () => {
      void api<{ task: TaskDetailData }>(`/tasks/${id}`)
        .then((data) => setTask(data.task))
        .catch(() => {});
    };
    events.addEventListener("change", update);
    return () => events.close();
  }, [id, editing, draft, status]);
  async function reload() {
    try {
      setTask((await api<{ task: TaskDetailData }>(`/tasks/${id}`)).task);
      setError("");
      setEditing(false);
      setStatus("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Detail gagal dimuat.");
    }
  }
  async function mutate(
    path: string,
    method: string,
    body: unknown,
    message: string,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(path, { method, body: JSON.stringify(body) });
      setEditing(false);
      setDraft(false);
      setStatus("");
      await reload();
      await onChanged();
      setNotice(message);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Perubahan gagal disimpan.",
      );
    } finally {
      setBusy(false);
    }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (task)
      void mutate(
        `/tasks/${id}`,
        "PATCH",
        {
          ...taskInput(new FormData(event.currentTarget)),
          expectedUpdatedAt: task.updatedAt,
        },
        "Perubahan tugas tersimpan.",
      );
  }
  function requestApproval(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (task)
      void mutate(
        `/tasks/${id}/approvals`,
        "POST",
        {
          actionType: action,
          target: data.get("target"),
          content: data.get("content"),
          expectedUpdatedAt: task.updatedAt,
        },
        "Draft masuk Approval Center. Belum ada tindakan yang dikirim atau dipublikasikan.",
      );
  }
  if (!task)
    return (
      <div className="detail-loading">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="button secondary" onClick={() => void reload()}>
              Coba lagi
            </button>
          </>
        ) : (
          <LoaderCircle className="spin" />
        )}
      </div>
    );
  const locked =
    Boolean(task.executionState && task.executionState !== "NONE") ||
    ["COMPLETED", "CANCELLED", "IN_PROGRESS"].includes(task.status) ||
    Boolean(task.openclawRunId);
  const manualStatuses = [
    task.assignedAgentId ? "ASSIGNED" : "BACKLOG",
    "REVIEW",
    "BLOCKED",
    "COMPLETED",
    "CANCELLED",
  ].filter((value) => value !== task.status);
  return (
    <div className="task-detail">
      {error && (
        <div className="form-error" role="alert">
          {error}
          <button
            className="text-button"
            onClick={() => void reload()}
            disabled={busy}
          >
            Muat ulang detail
          </button>
        </div>
      )}
      {notice && (
        <p className="alert notice" role="status">
          {notice}
        </p>
      )}
      <div className="detail-title">
        <span className="status">{taskLabels[task.status]}</span>
        <h3>{task.title}</h3>
        <span className={`priority priority-${task.priority.toLowerCase()}`}>
          <i />
          {priorityLabels[task.priority]}
        </span>
      </div>
      {task.executionState && task.executionState !== "NONE" && (
        <p className="alert notice" role="status">
          {(
            {
              QUEUED: "Menunggu giliran eksekusi",
              DISPATCHING: "Mengirim tugas ke OpenClaw",
              SCHEDULED: "Menunggu eksekusi OpenClaw",
              RUNNING: "Sedang dikerjakan OpenClaw",
              SUCCEEDED: "Eksekusi selesai",
              UNKNOWN: "Hasil eksekusi perlu diperiksa",
              FAILED: "Eksekusi atau pengiriman gagal",
              CANCELLED: "Antrean dibatalkan",
            } as Record<string, string>
          )[task.executionState] ?? "Status eksekusi belum diketahui"}
        </p>
      )}
      {task.executionError && (
        <p className="alert" role="alert">
          {task.executionError}
        </p>
      )}
      {task.assignedAgentId === "content-creator" &&
        !task.threadsPublishRequested && (
          <p className="alert notice" role="status">
            Tugas ini tidak mengotorisasi publikasi ke Threads. Untuk
            menerbitkan, buat tugas baru dengan Posting langsung dan tombol Buat
            &amp; posting.
          </p>
        )}
      {task.threadsPublishRequested && (
        <div className="alert notice" role="status">
          <p>
            {task.threadsPublication
              ? `${({ WAITING_FOR_TEXT: "Menunggu teks dari Content Creator", READY: "Menyiapkan posting", CREATING: "Membuat container posting", CHECKING: "Menunggu kesiapan posting di Meta", PUBLISHING: "Mengirim publikasi ke Meta", PUBLISHED: "Posting telah diterbitkan", UNKNOWN: "Hasil publikasi perlu diperiksa; tidak dikirim ulang", FAILED: "Publikasi dihentikan" } as Record<string, string>)[task.threadsPublication.state] ?? "Status publikasi belum diketahui"} · @${task.threadsPublication.username}`
              : "Metadata publikasi sudah dihapus bersama koneksi Threads."}
          </p>
          {task.threadsPublication?.permalink && (
            <a
              href={task.threadsPublication.permalink}
              target="_blank"
              rel="noopener noreferrer"
            >
              Buka posting di Threads
            </a>
          )}
        </div>
      )}
      {task.executionState === "NONE" && task.assignedAgentId && !locked && (
        <button
          className="button primary"
          disabled={busy}
          onClick={() =>
            void mutate(
              `/tasks/${id}/execute`,
              "POST",
              { expectedUpdatedAt: task.updatedAt },
              "Tugas masuk antrean eksekusi.",
            )
          }
        >
          Jalankan tugas
        </button>
      )}
      {task.executionState === "QUEUED" && (
        <button
          className="button secondary"
          disabled={busy}
          onClick={() =>
            void mutate(
              `/tasks/${id}/cancel-queue`,
              "POST",
              {},
              "Tugas dibatalkan sebelum dikirim.",
            )
          }
        >
          Batalkan antrean
        </button>
      )}
      <dl className="detail-meta">
        <div>
          <dt>Employee</dt>
          <dd>{task.assignedAgent?.name ?? "Belum ditugaskan"}</dd>
        </div>
        <div>
          <dt>Deadline</dt>
          <dd>
            {task.deadline ? formatDate(task.deadline) : "Belum ditentukan"}
          </dd>
        </div>
        <div>
          <dt>Dibuat</dt>
          <dd>{formatDate(task.createdAt)}</dd>
        </div>
        <div>
          <dt>Diperbarui</dt>
          <dd>{formatDate(task.updatedAt)}</dd>
        </div>
      </dl>
      {editing ? (
        <form className="task-form" onSubmit={save}>
          <TaskFields employees={employees} task={task} />
          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              Batal edit
            </button>
            <button className="button primary" disabled={busy}>
              {busy && <LoaderCircle className="spin" size={15} />}Simpan
              perubahan
            </button>
          </div>
        </form>
      ) : (
        <>
          <h4>Instruksi pekerjaan</h4>
          <p className="detail-description">
            {task.description || "Belum ada deskripsi."}
          </p>
          {!locked && (
            <div className="detail-actions">
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => {
                  setDraft(false);
                  setEditing(true);
                }}
              >
                <Pencil size={14} />
                Edit tugas
              </button>
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => setDraft(!draft)}
              >
                <ShieldCheck size={15} />
                Siapkan draft tindakan
              </button>
            </div>
          )}
        </>
      )}
      {!locked && !editing && (
        <form
          className="manual-status-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (status)
              void mutate(
                `/tasks/${id}/status`,
                "POST",
                { status, expectedUpdatedAt: task.updatedAt },
                "Status diperbarui oleh pemilik dan dicatat di riwayat.",
              );
          }}
        >
          <label htmlFor="manual-task-status">Status baru (manual)</label>
          <div>
            <select
              id="manual-task-status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              required
            >
              <option value="">Pilih status</option>
              {manualStatuses.map((value) => (
                <option key={value} value={value}>
                  {taskLabels[value]}
                </option>
              ))}
            </select>
            <button className="button secondary" disabled={busy || !status}>
              Terapkan status
            </button>
          </div>
          <small>
            Perubahan ini tidak menjalankan atau menghentikan agent.
          </small>
        </form>
      )}
      {draft && !locked && !editing && (
        <form
          className="task-form approval-draft-form"
          onSubmit={requestApproval}
        >
          <h4>Draft untuk persetujuan</h4>
          <p className="muted">
            Siapkan isi dan tujuan yang akan ditinjau. Pengiriman belum
            tersedia.
          </p>
          <label>
            Jenis tindakan
            <select
              value={action}
              onChange={(event) => setAction(event.target.value)}
            >
              {Object.entries(actionLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            {action === "SEND_EMAIL" ? "Email tujuan" : "Akun atau tujuan"}
            <input
              name="target"
              type={action === "SEND_EMAIL" ? "email" : "text"}
              minLength={2}
              maxLength={500}
              required
            />
          </label>
          <label>
            Isi draft
            <textarea
              name="content"
              rows={6}
              minLength={10}
              maxLength={10000}
              defaultValue={task.result ?? ""}
              required
            />
          </label>
          <div className="modal-actions">
            <button
              className="button secondary"
              type="button"
              onClick={() => setDraft(false)}
              disabled={busy}
            >
              Batal draft
            </button>
            <button className="button primary" disabled={busy}>
              Ajukan persetujuan
            </button>
          </div>
        </form>
      )}
      <h4>Hasil pekerjaan</h4>
      {task.result ? (
        <pre className="result-content">{task.result}</pre>
      ) : (
        <p className="muted detail-empty-result">Belum ada hasil pekerjaan.</p>
      )}
      <div className="history-heading">
        <h4>
          <Clock3 size={14} />
          Riwayat tugas
        </h4>
        <small>{task.eventCount} event · hingga 100 terbaru</small>
      </div>
      <ol className="task-history">
        {task.events.map((event) => (
          <li key={event.id}>
            <p>{event.description}</p>
            <time dateTime={event.createdAt}>
              {formatDate(event.createdAt)}
            </time>
          </li>
        ))}
      </ol>
    </div>
  );
}
