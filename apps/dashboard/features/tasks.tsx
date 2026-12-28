"use client";
import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  LayoutList,
  ListTodo,
  LoaderCircle,
  Search,
  X,
} from "lucide-react";
import type { Employee, TaskBoard, TaskPage, WorkspaceTask } from "@nix/shared";
import { api, ApiError } from "./api";
import { formatDate, priorityLabels, taskLabels } from "./labels";
import { Modal } from "../components/modal";
import { TaskDetail } from "./task-detail";

export function TasksPanel({
  employees,
  refreshKey,
  onChanged,
  employeeId,
}: {
  employees: Employee[];
  refreshKey: string;
  onChanged: () => Promise<void>;
  employeeId?: string;
}) {
  const [mode, setMode] = useState<"list" | "board">("list");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [priority, setPriority] = useState("ALL");
  const [employee, setEmployee] = useState(employeeId ?? "ALL");
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState<{
    key: string;
    data: TaskPage | TaskBoard;
  } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const close = useCallback(() => setSelectedId(null), []);
  const query = new URLSearchParams({
    search,
    status,
    priority,
    employee,
    page: String(page),
  }).toString();
  const path = `${mode === "board" ? "/tasks/board" : "/tasks"}?${query}`;
  const key = `${path}:${refreshKey}:${retry}`;
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void api<TaskPage | TaskBoard>(path, { signal: controller.signal })
        .then((data) => {
          setLoaded({ key, data });
          setError("");
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setError(
            error instanceof Error ? error.message : "Tugas gagal dimuat.",
          );
          if (error instanceof ApiError && error.status === 401)
            void onChanged();
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, key, onChanged]);
  async function quickStatus(
    task: WorkspaceTask,
    status: "COMPLETED" | "CANCELLED",
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/tasks/${task.id}/status`, {
        method: "POST",
        body: JSON.stringify({ status, expectedUpdatedAt: task.updatedAt }),
      });
      await onChanged();
      setRetry((value) => value + 1);
      setNotice(
        status === "COMPLETED"
          ? "Tugas ditandai selesai oleh lo. Perubahan tercatat di aktivitas."
          : "Tugas dibatalkan. Perubahan tercatat di aktivitas.",
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : "Status gagal diubah.");
    } finally {
      setBusy(false);
    }
  }
  const data = loaded?.key === key ? loaded.data : null;
  return (
    <>
      <div className="info-strip">
        Tugas tersimpan di workspace. Pengiriman ke OpenClaw belum tersedia.
      </div>
      <div className="task-controls">
        <label className="search">
          <Search size={15} />
          <input
            aria-label="Cari tugas"
            placeholder="Cari judul atau deskripsi…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <div className="view-switch" aria-label="Tampilan tugas">
          <button
            className={mode === "list" ? "selected" : ""}
            aria-pressed={mode === "list"}
            onClick={() => setMode("list")}
          >
            <LayoutList size={15} />
            Daftar
          </button>
          <button
            className={mode === "board" ? "selected" : ""}
            aria-pressed={mode === "board"}
            onClick={() => setMode("board")}
          >
            <Columns3 size={15} />
            Kanban
          </button>
        </div>
      </div>
      <div className="task-filters">
        <label>
          Status tugas
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">Semua status</option>
            {Object.entries(taskLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Prioritas tugas
          <select
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">Semua prioritas</option>
            {Object.entries(priorityLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Employee tugas
          <select
            value={employee}
            onChange={(event) => {
              setEmployee(event.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">Semua employee</option>
            <option value="UNASSIGNED">Belum ditugaskan</option>
            {employees.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <div className="alert error" role="alert">
          {error}
          <button onClick={() => setRetry((value) => value + 1)}>
            Muat ulang
          </button>
        </div>
      )}
      {notice && (
        <div className="alert notice" role="status">
          {notice}
          <button aria-label="Tutup pesan tugas" onClick={() => setNotice("")}>
            <X size={15} />
          </button>
        </div>
      )}
      {!data && !error && (
        <div className="panel detail-loading">
          <LoaderCircle className="spin" />
          <span>Memuat pekerjaan…</span>
        </div>
      )}
      {data && "tasks" in data && (
        <>
          <section className="panel task-panel">
            {data.tasks.length ? (
              <div className="task-table">
                <div className="task-table-head">
                  <span>PEKERJAAN</span>
                  <span>PRIORITAS</span>
                  <span>STATUS</span>
                  <span>AKSI</span>
                </div>
                {data.tasks.map((task) => (
                  <div className="task-row" key={task.id}>
                    <button
                      className="task-description task-open"
                      aria-label={`Detail tugas: ${task.title}`}
                      onClick={() => setSelectedId(task.id)}
                    >
                      <strong>{task.title}</strong>
                      {task.description && <p>{task.description}</p>}
                      <small>
                        {task.assignedAgent?.name ?? "Belum ditugaskan"}
                        {task.deadline
                          ? ` · Deadline ${formatDate(task.deadline)}`
                          : ""}
                      </small>
                    </button>
                    <span
                      className={`priority priority-${task.priority.toLowerCase()}`}
                    >
                      <i />
                      {priorityLabels[task.priority]}
                    </span>
                    <span className="status task-status">
                      {taskLabels[task.status]}
                    </span>
                    <div className="task-actions">
                      {!["COMPLETED", "CANCELLED", "IN_PROGRESS"].includes(
                        task.status,
                      ) && !task.openclawRunId ? (
                        <>
                          <button
                            className="icon-button"
                            title="Tandai selesai oleh pemilik"
                            aria-label={`Tandai selesai: ${task.title}`}
                            disabled={busy}
                            onClick={() => void quickStatus(task, "COMPLETED")}
                          >
                            <Check size={17} />
                          </button>
                          <button
                            className="icon-button"
                            title="Batalkan tugas"
                            aria-label={`Batalkan: ${task.title}`}
                            disabled={busy}
                            onClick={() => void quickStatus(task, "CANCELLED")}
                          >
                            <X size={17} />
                          </button>
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty">
                <span className="empty-icon">
                  <ListTodo size={24} />
                </span>
                <h3>Tidak ada tugas pada filter ini</h3>
                <p>Buat tugas baru atau sesuaikan filter.</p>
              </div>
            )}
          </section>
          <div className="pagination">
            <span>
              {data.total} tugas · halaman {data.page} /{" "}
              {Math.max(1, Math.ceil(data.total / data.pageSize))}
            </span>
            <div>
              <button
                className="icon-button"
                aria-label="Halaman tugas sebelumnya"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                className="icon-button"
                aria-label="Halaman tugas berikutnya"
                disabled={page * data.pageSize >= data.total}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </>
      )}
      {data && "columns" in data && (
        <div className="kanban" aria-label="Papan kanban">
          {data.columns
            .filter((column) => status === "ALL" || column.status === status)
            .map((column) => (
              <section
                className={`kanban-column column-${column.status.toLowerCase()}`}
                key={column.status}
                aria-label={`Kolom ${taskLabels[column.status]}`}
              >
                <div className="kanban-heading">
                  <span>
                    <i />
                    {taskLabels[column.status]}
                  </span>
                  <span className="count-pill">{column.total}</span>
                </div>
                <div className="kanban-cards">
                  {column.tasks.map((task) => (
                    <button
                      className="kanban-card"
                      key={task.id}
                      aria-label={`Detail tugas: ${task.title}`}
                      onClick={() => setSelectedId(task.id)}
                    >
                      <span
                        className={`priority priority-${task.priority.toLowerCase()}`}
                      >
                        <i />
                        {priorityLabels[task.priority]}
                      </span>
                      <h3>{task.title}</h3>
                      <p>{task.description || "Belum ada deskripsi."}</p>
                      <div>
                        <span>
                          {task.assignedAgent?.name ?? "Belum ditugaskan"}
                        </span>
                        {task.deadline && (
                          <small>{formatDate(task.deadline)}</small>
                        )}
                      </div>
                    </button>
                  ))}
                  {!column.tasks.length && (
                    <p className="kanban-empty">Belum ada tugas</p>
                  )}
                  {column.total > column.tasks.length && (
                    <button
                      className="text-button"
                      onClick={() => {
                        setStatus(column.status);
                        setMode("list");
                        setPage(1);
                      }}
                    >
                      Lihat semua {column.total} tugas
                      <ChevronRight size={14} />
                    </button>
                  )}
                </div>
              </section>
            ))}
        </div>
      )}
      <p className="result-note">
        Status diperbarui secara manual dan dicatat atas nama pemilik. Status
        kerja agent menunggu integrasi OpenClaw.
      </p>
      {selectedId && (
        <Modal title="Detail tugas" onClose={close}>
          <TaskDetail
            key={selectedId}
            id={selectedId}
            employees={employees}
            onChanged={async () => {
              await onChanged();
              setRetry((value) => value + 1);
            }}
          />
        </Modal>
      )}
    </>
  );
}
