"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  CheckCheck,
  ChevronDown,
  Circle,
  CircleCheck,
  Command,
  FileText,
  LayoutDashboard,
  ListTodo,
  LoaderCircle,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Employee, WorkspaceSnapshot } from "@nix/shared";
import { Brand } from "../components/brand";
import { api, ApiError } from "./api";
import { Modal } from "../components/modal";
import { TaskFields, taskInput } from "../components/task-fields";
import { TasksPanel } from "./tasks";
import { ApprovalsPanel } from "./approvals";
import { EmployeeEditor } from "./employee-editor";

type View = "overview" | "employees" | "tasks" | "activity" | "approvals";
type User = { id: string; name: string; email: string };
const navigation: { id: View; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "employees", label: "AI Employees", icon: Users },
  { id: "tasks", label: "Workspace", icon: BriefcaseBusiness },
  { id: "activity", label: "Activity", icon: Activity },
  { id: "approvals", label: "Approval Center", icon: ShieldCheck },
];
const employeeIcons: Record<string, LucideIcon> = {
  "personal-assistant": Sparkles,
  "lead-researcher": Search,
  "sales-assistant": BriefcaseBusiness,
  "content-creator": FileText,
  "business-analyst": Activity,
};
const taskLabels: Record<string, string> = {
  BACKLOG: "Backlog",
  ASSIGNED: "Ditugaskan",
  IN_PROGRESS: "Dikerjakan",
  REVIEW: "Review",
  COMPLETED: "Selesai",
  BLOCKED: "Terhambat",
  FAILED: "Gagal",
  CANCELLED: "Dibatalkan",
};
function date(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
async function loadWorkspace() {
  const { user } = await api<{ user: User }>("/auth/me");
  const snapshot = await api<WorkspaceSnapshot>("/workspace");
  return { user, snapshot };
}

function Avatar({
  employee,
  small = false,
}: {
  employee: Employee;
  small?: boolean;
}) {
  const Icon = employeeIcons[employee.id] ?? Users;
  return (
    <span className={`employee-avatar ${employee.id} ${small ? "small" : ""}`}>
      <Icon size={small ? 18 : 23} strokeWidth={1.7} />
    </span>
  );
}

function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={25} strokeWidth={1.4} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

export function Workspace() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [view, setView] = useState<View>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [taskModal, setTaskModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("Semua");
  const closeTask = useCallback(() => {
    if (!busy) setTaskModal(false);
  }, [busy]);
  const closeEmployee = useCallback(() => setSelectedEmployee(null), []);

  const refresh = useCallback(async () => {
    try {
      const data = await loadWorkspace();
      setError("");
      setUser(data.user);
      setSnapshot(data.snapshot);
      setSelectedEmployee((current) =>
        current
          ? (data.snapshot.employees.find(
              (employee) => employee.id === current.id,
            ) ?? null)
          : null,
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSnapshot(null);
        setUser(null);
        router.replace("/login");
      } else
        setError(
          error instanceof Error ? error.message : "Workspace gagal dimuat.",
        );
    } finally {
      setLoading(false);
    }
  }, [router]);
  useEffect(() => {
    let cancelled = false;
    void loadWorkspace()
      .then((data) => {
        if (!cancelled) {
          setUser(data.user);
          setSnapshot(data.snapshot);
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401)
          router.replace("/login");
        else
          setError(
            error instanceof Error ? error.message : "Workspace gagal dimuat.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function logout() {
    setBusy(true);
    setError("");
    try {
      await api("/auth/logout", { method: "POST", body: "{}" });
      setSnapshot(null);
      setUser(null);
      router.replace("/login");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSnapshot(null);
        setUser(null);
        router.replace("/login");
      } else setError(error instanceof Error ? error.message : "Gagal keluar.");
    } finally {
      setBusy(false);
    }
  }

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const data = new FormData(event.currentTarget);
    try {
      await api("/tasks", {
        method: "POST",
        body: JSON.stringify(taskInput(data)),
      });
      setTaskModal(false);
      setNotice("Tugas tersimpan. Tugas belum dikirim ke OpenClaw.");
      await refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Tugas gagal disimpan.",
      );
    } finally {
      setBusy(false);
    }
  }

  function navigate(next: View) {
    setView(next);
    setQuery("");
    setSidebarOpen(false);
    setNotice("");
  }
  const filteredEmployees =
    snapshot?.employees.filter(
      (employee) =>
        (department === "Semua" || employee.department === department) &&
        `${employee.name} ${employee.department}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    ) ?? [];
  const today = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  if (!user || !snapshot)
    return (
      <main className="loading-screen">
        <Brand />
        <p>{error || "Menyiapkan workspace…"}</p>
        {error ? (
          <button className="button secondary" onClick={() => void refresh()}>
            Coba lagi
          </button>
        ) : (
          <LoaderCircle className="spin" />
        )}
      </main>
    );

  const employeeGrid = (
    <div className="employee-grid">
      {filteredEmployees.map((employee) => (
        <button
          key={employee.id}
          className="employee-card"
          onClick={() => setSelectedEmployee(employee)}
        >
          <div className="employee-card-top">
            <Avatar employee={employee} />
            <ArrowUpRight size={16} />
          </div>
          <span className="department">{employee.department}</span>
          <h3>{employee.name}</h3>
          <p>{employee.description}</p>
          <div className="employee-card-footer">
            <span
              className={`status ${employee.status === "UNKNOWN" ? "" : "known"}`}
            >
              <Circle size={7} fill="currentColor" />
              {employee.status === "UNKNOWN"
                ? "Unknown"
                : employee.status.replaceAll("_", " ")}
            </span>
            <span>{employee._count.tasks} tugas</span>
          </div>
        </button>
      ))}
    </div>
  );

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          className="sidebar-shade"
          aria-label="Tutup navigasi"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={`sidebar ${sidebarOpen ? "is-open" : ""}`}>
        <Brand />
        <button
          className="workspace-switch"
          onClick={() => navigate("overview")}
        >
          <span className="workspace-avatar">N</span>
          <span>
            Nix Office<small>Personal workspace</small>
          </span>
          <ChevronDown size={14} />
        </button>
        <span className="nav-label">WORKSPACE</span>
        <nav aria-label="Navigasi utama">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${view === id ? "active" : ""}`}
              aria-current={view === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={18} strokeWidth={1.7} />
              <span>{label}</span>
              {id === "approvals" && snapshot.metrics.pendingApprovals > 0 && (
                <span className="nav-count">
                  {snapshot.metrics.pendingApprovals}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="connection-card">
            <span className="connection-symbol">
              <Command size={17} />
            </span>
            <strong>OpenClaw</strong>
            <span className="connection-label">Belum diverifikasi</span>
            <p>Tugas belum dikirim ke agent.</p>
          </div>
          <div className="sidebar-user">
            <span className="user-avatar">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="user-name">
              {user.name}
              <small>Workspace owner</small>
            </span>
            <button
              className="icon-button"
              aria-label="Keluar"
              onClick={() => void logout()}
              disabled={busy}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="icon-button mobile-menu"
              aria-label="Buka navigasi"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <strong>
              {navigation.find((item) => item.id === view)?.label}
            </strong>
          </div>
          <div className="topbar-right">
            <span className="private-badge">
              <LockIcon />
              Private workspace
            </span>
            <button
              className="icon-button refresh-button"
              aria-label="Muat ulang data"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw size={16} className={loading ? "spin" : ""} />
            </button>
            <button
              className="icon-button notification-button"
              aria-label="Lihat approval"
              onClick={() => navigate("approvals")}
            >
              <Bell size={18} />
              {snapshot.metrics.pendingApprovals > 0 && <i />}
            </button>
            <span className="user-avatar topbar-avatar">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
          </div>
        </header>
        <main className="workspace-main">
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {view === "overview" ? today : "NIX AI EMPLOYEE WORKSPACE"}
              </span>
              <h1>
                {view === "overview"
                  ? `Halo, ${user.name.split(" ")[0]}.`
                  : navigation.find((item) => item.id === view)?.label}
                <span className="heading-dot">
                  {view === "overview" ? "✳" : ""}
                </span>
              </h1>
              <p>
                {view === "overview"
                  ? "Ruang kerja lo. Tim AI lo. Semua ada di sini."
                  : view === "employees"
                    ? "Kenali spesialis yang akan membantu pekerjaan lo."
                    : view === "tasks"
                      ? "Susun prioritas dan kelola pekerjaan dalam satu tempat."
                      : view === "activity"
                        ? "Jejak aktivitas yang benar-benar terjadi di workspace."
                        : "Tinjau tindakan yang membutuhkan persetujuan lo."}
              </p>
            </div>
            <button
              className="button primary"
              onClick={() => {
                setError("");
                setTaskModal(true);
              }}
            >
              <Plus size={17} />
              Tugas baru
            </button>
          </div>
          {error && (
            <div className="alert error" role="alert">
              {error}
              <button aria-label="Tutup pesan" onClick={() => setError("")}>
                <X size={15} />
              </button>
            </div>
          )}
          {notice && (
            <div className="alert notice" role="status">
              <CircleCheck size={17} />
              {notice}
              <button aria-label="Tutup pesan" onClick={() => setNotice("")}>
                <X size={15} />
              </button>
            </div>
          )}

          {view === "overview" && (
            <>
              <section className="welcome-banner">
                <div className="welcome-content">
                  <span className="banner-kicker">
                    <span />
                    MEET YOUR NEXT CHAPTER
                  </span>
                  <h2>
                    Satu ruang.
                    <br />
                    Seluruh <em>pekerjaan.</em>
                  </h2>
                  <p>
                    Dari ide pertama sampai langkah berikutnya.
                    <br />
                    Mulai dengan memberi tim lo satu tugas.
                  </p>
                  <button
                    className="banner-link"
                    onClick={() => navigate("employees")}
                  >
                    Kenali AI Employee
                    <ArrowUpRight size={16} />
                  </button>
                </div>
                <div className="office-art" aria-hidden="true">
                  <div className="art-grid" />
                  <div className="art-ring ring-one" />
                  <div className="art-ring ring-two" />
                  <div className="art-core">
                    n<span>↗</span>
                  </div>
                  <div className="art-float float-one">
                    <Search size={23} />
                  </div>
                  <div className="art-float float-two">
                    <Sparkles size={22} />
                  </div>
                  <div className="art-float float-three">
                    <BriefcaseBusiness size={23} />
                  </div>
                  <div className="art-caption">
                    A LITTLE INTELLIGENCE. A LOT OF POSSIBILITY.
                  </div>
                </div>
                <span className="banner-index">N / 01</span>
              </section>
              <section className="metrics" aria-label="Ringkasan workspace">
                {[
                  {
                    label: "AI Employee",
                    value: snapshot.metrics.employees,
                    icon: Users,
                    caption: "Spesialis dalam workspace",
                    tone: "orange",
                  },
                  {
                    label: "Dalam antrean",
                    value: snapshot.metrics.queuedTasks,
                    icon: ListTodo,
                    caption: "Menunggu langkah berikutnya",
                    tone: "blue",
                  },
                  {
                    label: "Tugas selesai",
                    value: snapshot.metrics.completedTasks,
                    icon: CheckCheck,
                    caption: "Tercatat di workspace",
                    tone: "green",
                  },
                  {
                    label: "Perlu approval",
                    value: snapshot.metrics.pendingApprovals,
                    icon: ShieldCheck,
                    caption: "Keputusan ada di tangan lo",
                    tone: "purple",
                  },
                ].map(({ label, value, icon: Icon, caption, tone }) => (
                  <div className="metric-card" key={label}>
                    <div className="metric-top">
                      <span>{label}</span>
                      <Icon className={tone} size={18} strokeWidth={1.5} />
                    </div>
                    <strong>{String(value).padStart(2, "0")}</strong>
                    <small>{caption}</small>
                  </div>
                ))}
              </section>
              <div className="section-heading">
                <div>
                  <h2>
                    Your AI team{" "}
                    <span className="count-pill">
                      {snapshot.metrics.employees}
                    </span>
                  </h2>
                  <p>Lima spesialis. Satu tujuan: bantu lo maju.</p>
                </div>
                <button
                  className="text-button"
                  onClick={() => navigate("employees")}
                >
                  Lihat semua
                  <ArrowRight size={15} />
                </button>
              </div>
              {employeeGrid}
              <div className="overview-bottom">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Antrean pekerjaan</h2>
                    <button
                      className="text-button"
                      onClick={() => navigate("tasks")}
                    >
                      Buka workspace
                      <ArrowUpRight size={15} />
                    </button>
                  </div>
                  {snapshot.tasks.filter(
                    (task) => !["COMPLETED", "CANCELLED"].includes(task.status),
                  ).length ? (
                    <div className="compact-tasks">
                      {snapshot.tasks
                        .filter(
                          (task) =>
                            !["COMPLETED", "CANCELLED"].includes(task.status),
                        )
                        .slice(0, 4)
                        .map((task) => (
                          <button
                            key={task.id}
                            onClick={() => navigate("tasks")}
                          >
                            <span className="task-square">
                              <ListTodo size={16} />
                            </span>
                            <span>
                              <strong>{task.title}</strong>
                              <small>
                                {task.assignedAgent?.name ?? "Belum ditugaskan"}
                              </small>
                            </span>
                            <span className="status task-status">
                              {taskLabels[task.status]}
                            </span>
                          </button>
                        ))}
                    </div>
                  ) : (
                    <Empty icon={ListTodo} title="Ruang untuk ide berikutnya">
                      Belum ada tugas dalam antrean.
                      <br />
                      Tambahkan pekerjaan pertama lo.
                    </Empty>
                  )}
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Aktivitas terbaru</h2>
                    <button
                      className="icon-button"
                      aria-label="Lihat semua aktivitas"
                      onClick={() => navigate("activity")}
                    >
                      <ArrowUpRight size={17} />
                    </button>
                  </div>
                  {snapshot.activity.length ? (
                    <ActivityList activity={snapshot.activity.slice(0, 3)} />
                  ) : (
                    <Empty icon={Activity} title="Belum ada aktivitas">
                      Aktivitas workspace akan tercatat di sini.
                    </Empty>
                  )}
                </section>
              </div>
            </>
          )}

          {view === "employees" && (
            <>
              <div className="toolbar">
                <div className="filter-tabs" aria-label="Departemen">
                  {["Semua", "Personal", "Research", "Sales", "Creative"].map(
                    (name) => (
                      <button
                        key={name}
                        aria-pressed={department === name}
                        className={department === name ? "selected" : ""}
                        onClick={() => setDepartment(name)}
                      >
                        {name}
                      </button>
                    ),
                  )}
                </div>
                <label className="search">
                  <Search size={15} />
                  <input
                    aria-label="Cari employee"
                    placeholder="Cari employee…"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
              </div>
              {employeeGrid}
              {!filteredEmployees.length && (
                <Empty icon={Users} title="Employee tidak ditemukan">
                  Coba kata kunci atau departemen lain.
                </Empty>
              )}
              <div className="info-strip">
                <Circle size={12} />
                Status ditampilkan saat aktivitas agent dapat diverifikasi.
                Unknown berarti status belum diketahui.
              </div>
            </>
          )}

          {view === "tasks" && (
            <TasksPanel
              employees={snapshot.employees}
              refreshKey={snapshot.activity[0]?.id ?? ""}
              onChanged={refresh}
            />
          )}

          {view === "activity" && (
            <section className="panel activity-panel">
              <div className="panel-heading">
                <h2>Riwayat workspace</h2>
                <span className="muted">30 aktivitas terbaru</span>
              </div>
              {snapshot.activity.length ? (
                <ActivityList activity={snapshot.activity} />
              ) : (
                <Empty icon={Activity} title="Belum ada aktivitas">
                  Jejak pekerjaan dan perubahan akan muncul di sini.
                </Empty>
              )}
            </section>
          )}
          {view === "approvals" && (
            <ApprovalsPanel
              refreshKey={snapshot.activity[0]?.id ?? ""}
              onChanged={refresh}
            />
          )}
          <footer className="workspace-footer">
            <span>
              <span className="footer-dot" />
              Nix Workspace
            </span>
            <span>
              Make room for what matters.
              <ArrowDownLeft size={12} />
            </span>
          </footer>
        </main>
      </div>

      {taskModal && (
        <Modal title="Buat tugas baru" onClose={closeTask}>
          <p className="modal-description">
            Berikan pekerjaan konteks yang jelas. Tugas disimpan dulu di
            workspace.
          </p>
          <form className="task-form" onSubmit={createTask}>
            <TaskFields
              employees={snapshot.employees}
              defaultEmployeeId={selectedEmployee?.id ?? ""}
            />
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={closeTask}
              >
                Batal
              </button>
              <button className="button primary" disabled={busy} type="submit">
                {busy ? (
                  <LoaderCircle className="spin" size={17} />
                ) : (
                  <Plus size={17} />
                )}
                Simpan tugas
              </button>
            </div>
          </form>
        </Modal>
      )}
      {selectedEmployee && !taskModal && (
        <Modal title="Profil employee" onClose={closeEmployee}>
          <div className="profile-heading">
            <Avatar employee={selectedEmployee} />
            <div>
              <span className="department">{selectedEmployee.department}</span>
              <h3>{selectedEmployee.name}</h3>
            </div>
            <span className="status">
              {selectedEmployee.status === "UNKNOWN"
                ? "Unknown"
                : selectedEmployee.status}
            </span>
          </div>
          <p className="profile-description">{selectedEmployee.description}</p>
          <div className="profile-callout">
            <Circle size={12} />
            Status operasional belum diketahui. Profil ini mewakili spesialisasi
            pekerjaan Nix.
          </div>
          <EmployeeEditor
            key={`${selectedEmployee.id}:${selectedEmployee.version}`}
            employee={selectedEmployee}
            onChanged={refresh}
          />
          <h4>Pekerjaan terbaru</h4>
          <div className="profile-tasks">
            {snapshot.tasks
              .filter((task) => task.assignedAgentId === selectedEmployee.id)
              .slice(0, 5)
              .map((task) => (
                <div key={task.id}>
                  <strong>{task.title}</strong>
                  <span className="status">{taskLabels[task.status]}</span>
                </div>
              ))}
            {!snapshot.tasks.some(
              (task) => task.assignedAgentId === selectedEmployee.id,
            ) && (
              <p className="muted">
                Belum ada pekerjaan pada daftar tugas terbaru.
              </p>
            )}
          </div>
          <button
            className="button primary profile-task-button"
            onClick={() => {
              setError("");
              setTaskModal(true);
            }}
          >
            <Plus size={16} />
            Buat tugas untuk employee ini
          </button>
        </Modal>
      )}
    </div>
  );
}

function LockIcon() {
  return <ShieldCheck size={13} />;
}
function ActivityList({
  activity,
}: {
  activity: WorkspaceSnapshot["activity"];
}) {
  return (
    <div className="activity-list">
      {activity.map((item) => (
        <div className="activity-item" key={item.id}>
          <span className="activity-dot">
            <Activity size={13} />
          </span>
          <div>
            <p>{item.details}</p>
            <time dateTime={item.createdAt}>{date(item.createdAt)}</time>
          </div>
        </div>
      ))}
    </div>
  );
}
