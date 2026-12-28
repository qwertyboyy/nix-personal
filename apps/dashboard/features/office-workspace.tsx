"use client";
import dynamic from "next/dynamic";
import {
  Component,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Box,
  ChevronDown,
  Focus,
  List,
  LoaderCircle,
  LogOut,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Users,
  BookOpen,
  ArrowUpRight,
  Crown,
} from "lucide-react";
import type { WorkspaceSnapshot } from "@nix/shared";
import type { CameraCommand } from "../components/office/office-camera";
import {
  displayName,
  stateInfo,
  stationsForEmployees,
  stationActivity,
} from "../components/office/layout";
import { Brand } from "../components/brand";
import { Modal } from "../components/modal";
import { api, ApiError } from "./api";
import { EmployeeWorkspace } from "./employee-workspace";
import { TaskDetail } from "./task-detail";
import { TasksPanel } from "./tasks";
import { ApprovalsPanel } from "./approvals";
import { GatewayConnection } from "./gateway-connection";
import { MeetingRoomPanel } from "./meeting-room";
import { KnowledgeCenter } from "./knowledge-center";
import { ExecutiveDesk } from "./executive-desk";

const OfficeScene = dynamic(() => import("../components/office/office-scene"), {
  ssr: false,
});
type User = { id: string; name: string; email: string };
class SceneBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function canRender3D() {
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    if (!context) return false;
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
export function OfficeWorkspace() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [allTasks, setAllTasks] = useState(false);
  const [approvals, setApprovals] = useState(false);
  const [account, setAccount] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const [focusMeeting, setFocusMeeting] = useState(false);
  const [ceoOpen, setCEOOpen] = useState(false);
  const [focusCEO, setFocusCEO] = useState(false);
  const [view, setView] = useState<"loading" | "3d" | "list">("loading");
  const [sceneError, setSceneError] = useState(false);
  const [ready, setReady] = useState(false);
  const [sceneKey, setSceneKey] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [motionPaused, setMotionPaused] = useState(false);
  const [command, setCommand] = useState<CameraCommand>({
    kind: "reset",
    sequence: 0,
  });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const [auth, data] = await Promise.all([
        api<{ user: User }>("/auth/me"),
        api<WorkspaceSnapshot>("/workspace"),
      ]);
      setUser(auth.user);
      setSnapshot(data);
      setError("");
      setRevision((n) => n + 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401)
        router.replace("/login");
      else
        setError(
          error instanceof Error ? error.message : "Workspace gagal dimuat.",
        );
    } finally {
      setRefreshing(false);
    }
  }, [router]);
  useEffect(() => {
    const deadlines = [
      ...(snapshot?.office?.roles
        .filter((r) => ["WORKING", "THINKING"].includes(r.status))
        .map((r) => r.evidenceExpiresAt) ?? []),
      ...(snapshot?.office?.meetings
        .filter((m) => m.live)
        .map((m) => m.evidenceExpiresAt) ?? []),
    ]
      .filter((v): v is string => !!v)
      .map(Date.parse)
      .filter(Number.isFinite);
    if (!deadlines.length) return;
    const timer = setTimeout(
      () =>
        setSnapshot((current) =>
          current?.office
            ? {
                ...current,
                office: {
                  ...current.office,
                  roles: current.office.roles.map((r) =>
                    r.evidenceExpiresAt &&
                    Date.parse(r.evidenceExpiresAt) <= Date.now() &&
                    ["WORKING", "THINKING"].includes(r.status)
                      ? { ...r, status: "UNKNOWN" }
                      : r,
                  ),
                  meetings: current.office.meetings.map((m) =>
                    m.evidenceExpiresAt &&
                    Date.parse(m.evidenceExpiresAt) <= Date.now()
                      ? { ...m, live: false }
                      : m,
                  ),
                },
              }
            : current,
        ),
      Math.max(0, Math.min(...deadlines) - Date.now()) + 25,
    );
    return () => clearTimeout(timer);
  }, [snapshot]);
  useEffect(() => {
    const events = new EventSource("/api/automation/events");
    let debounce: ReturnType<typeof setTimeout>;
    const change = () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => void refresh(), 200);
    };
    events.addEventListener("change", change);
    let opened = false;
    events.onopen = () => {
      if (opened) change();
      opened = true;
    };
    events.onerror = () =>
      setSnapshot((current) =>
        current
          ? {
              ...current,
              employees: current.employees.map((employee) =>
                ["WORKING", "THINKING"].includes(employee.status)
                  ? { ...employee, status: "UNKNOWN" }
                  : employee,
              ),
              office: current.office
                ? {
                    ...current.office,
                    roles: current.office.roles.map((r) =>
                      ["WORKING", "THINKING"].includes(r.status)
                        ? { ...r, status: "UNKNOWN" }
                        : r,
                    ),
                    meetings: current.office.meetings.map((m) => ({
                      ...m,
                      live: false,
                    })),
                  }
                : undefined,
            }
          : current,
      );
    return () => {
      clearTimeout(debounce);
      events.close();
    };
  }, [refresh]);
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    const focus = () => {
      void refresh();
    };
    window.addEventListener("focus", focus);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", focus);
    };
  }, [refresh]);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(motion.matches);
    const timer = setTimeout(() => {
      setView(canRender3D() ? "3d" : "list");
      if (window.location.hash === "#threads") setSelectedId("lead-researcher");
      update();
    }, 0);
    motion.addEventListener("change", update);
    return () => {
      clearTimeout(timer);
      motion.removeEventListener("change", update);
    };
  }, []);
  const failScene = useCallback(() => {
    setSceneError(true);
    setView("list");
    setReady(false);
  }, []);
  const sceneReady = useCallback(() => setReady(true), []);
  const closeTask = useCallback(() => setTaskId(null), []);
  const closeAllTasks = useCallback(() => setAllTasks(false), []);
  const closeApprovals = useCallback(() => setApprovals(false), []);
  useEffect(() => {
    if (view !== "3d" || ready || !snapshot) return;
    const timer = setTimeout(failScene, 60000);
    return () => clearTimeout(timer);
  }, [view, ready, snapshot, failScene]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !taskId && !allTasks && !approvals) {
        setSelectedId(null);
        setAccount(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [taskId, allTasks, approvals]);
  function camera(kind: CameraCommand["kind"]) {
    setCommand((value) => ({ kind, sequence: value.sequence + 1 }));
  }
  function show3D() {
    if (view === "3d") return;
    if (!canRender3D()) {
      failScene();
      return;
    }
    setSceneError(false);
    setReady(false);
    setSceneKey((n) => n + 1);
    setView("3d");
  }
  async function logout() {
    try {
      await api("/auth/logout", { method: "POST", body: "{}" });
      router.replace("/login");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Gagal keluar.");
    }
  }
  if (!snapshot || !user)
    return (
      <main className="office-boot">
        <Brand />
        <p>{error || "Menyiapkan ruang kerja…"}</p>
        {error ? (
          <button className="button secondary" onClick={() => void refresh()}>
            Coba lagi
          </button>
        ) : (
          <LoaderCircle className="spin" size={20} />
        )}
      </main>
    );
  const stations = stationsForEmployees(snapshot.employees);
  const selectedStation = stations.find((s) => s.id === selectedId);
  const selected = snapshot.employees.find(
    (employee) => employee.id === selectedStation?.employeeId,
  );
  const working =
    snapshot.office?.roles.filter((r) => r.status === "WORKING") ?? [];
  const liveMeeting = snapshot.office?.meetings.find((m) => m.live);
  const openMeeting = () => {
    setSelectedId(null);
    setFocusCEO(false);
    setFocusMeeting(true);
    setMeetingOpen(true);
  };
  const choose = (id: string | null) => {
    setFocusMeeting(false);
    setFocusCEO(false);
    setSelectedId(id);
  };
  const closeMeeting = () => setMeetingOpen(false);
  const openCEO = () => {
    setSelectedId(null);
    setFocusMeeting(false);
    setFocusCEO(true);
    setCEOOpen(true);
  };
  const closeKnowledge = () => setKnowledgeOpen(false);
  return (
    <main className="office-app">
      <header className="office-header">
        <div className="office-brand">
          <Brand compact />
          <strong>
            nix<span>.</span>
          </strong>
          <span className="office-header-divider" />
          <span>Your AI office</span>
        </div>
        <div className="office-header-actions">
          <GatewayConnection initial={snapshot.integration} />
          <button
            className="icon-button notification-button"
            aria-label={`Persetujuan, ${snapshot.metrics.pendingApprovals} menunggu`}
            onClick={() => setApprovals(true)}
          >
            <Bell size={18} />
            {snapshot.metrics.pendingApprovals > 0 && (
              <b>{snapshot.metrics.pendingApprovals}</b>
            )}
          </button>
          <div className="account-wrap">
            <button
              className="office-account"
              aria-label="Akun"
              aria-expanded={account}
              onClick={() => setAccount(!account)}
            >
              <span>{user.name.slice(0, 1).toUpperCase()}</span>
              <ChevronDown size={13} />
            </button>
            {account && (
              <div className="account-menu">
                <strong>{user.name}</strong>
                <small>{user.email}</small>
                <button onClick={() => void logout()}>
                  <LogOut size={15} />
                  Keluar
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      {error && (
        <div className="office-error" role="alert">
          {error}
          <button onClick={() => void refresh()}>Coba lagi</button>
        </div>
      )}
      <div className={`office-body ${selected ? "with-employee" : ""}`}>
        <section
          className="office-stage"
          aria-label="Kantor virtual"
          data-motion={
            reducedMotion ? "reduced" : motionPaused ? "paused" : "active"
          }
        >
          <nav className="office-zones" aria-label="Ruang di kantor">
            <button
              className={!focusMeeting && !focusCEO ? "active" : ""}
              aria-label="Kantor"
              onClick={() => {
                choose(null);
                camera("reset");
              }}
            >
              <Box size={15} />
              <span>Kantor</span>
            </button>
            <button
              className={focusMeeting ? "active" : ""}
              aria-label="Ruang rapat"
              onClick={openMeeting}
            >
              <Users size={15} />
              <span>Ruang rapat</span>
              {liveMeeting && <i className="live-dot" />}
            </button>
            <button
              className={focusCEO ? "active" : ""}
              aria-label="Ruang CEO"
              onClick={openCEO}
            >
              <Crown size={15} />
              <span>Ruang CEO</span>
              {!!snapshot.office?.reports?.length && (
                <b className="zone-count">{snapshot.office.reports.length}</b>
              )}
            </button>
            <button
              onClick={() => setKnowledgeOpen(true)}
              aria-label="Knowledge"
            >
              <BookOpen size={15} />
              <span>Knowledge</span>
            </button>
          </nav>
          <div className="office-scene-wrap">
            {view === "3d" && (
              <SceneBoundary key={sceneKey} onError={failScene}>
                <OfficeScene
                  snapshot={snapshot}
                  selectedId={selectedId}
                  onSelect={choose}
                  onMeeting={openMeeting}
                  focusMeeting={focusMeeting}
                  focusCEO={focusCEO}
                  ownerName={user.name}
                  onCEO={openCEO}
                  command={command}
                  reducedMotion={reducedMotion}
                  motionPaused={motionPaused}
                  onReady={sceneReady}
                  onContextLost={failScene}
                />
              </SceneBoundary>
            )}
          </div>
          <div className="office-stage-heading">
            <p>WORKSPACE / ONE OFFICE, MANY PERSPECTIVES</p>
            <h1>
              Tempat ide mulai bekerja<span>.</span>
            </h1>
            <div>
              <span>
                {stations.length} ruang peran · {snapshot.employees.length}{" "}
                profil employee
              </span>
              <i />
              {snapshot.metrics.queuedTasks} tugas dalam antrean
            </div>
          </div>
          <div className="office-pulse" aria-label="Aktivitas kantor">
            <div>
              <span className={working.length ? "live-dot" : "quiet-dot"} />
              <strong>
                {working.length
                  ? `${working.length} peran sedang bekerja`
                  : "Ruang untuk ide berikutnya"}
              </strong>
              <span>{snapshot.metrics.queuedTasks} antrean</span>
            </div>
            {working[0]?.task ? (
              <button onClick={() => setTaskId(working[0].task!.id)}>
                {working[0].task.title}
                <ArrowUpRight size={14} />
              </button>
            ) : (
              <p>
                Pilih orang atau meja untuk mulai. Status mengikuti aktivitas
                yang tercatat.
              </p>
            )}
            {liveMeeting && (
              <button onClick={openMeeting}>
                <Users size={14} />
                {liveMeeting.topic}
                <ArrowUpRight size={14} />
              </button>
            )}
            {!!snapshot.office?.reports?.length && (
              <button onClick={openCEO}>
                <Crown size={14} />
                {snapshot.office.reports.length} laporan untuk pimpinan
                <ArrowUpRight size={14} />
              </button>
            )}
            {liveMeeting && (
              <small className="meeting-visual-note">
                Gestur ilustrasi satu sintesis briefing.
              </small>
            )}
          </div>
          <div className="office-view-switch" aria-label="Tampilan kantor">
            <button
              className={view === "3d" ? "active" : ""}
              onClick={show3D}
              aria-pressed={view === "3d"}
            >
              <Box size={14} />
              3D Office
            </button>
            <button
              className={view === "list" ? "active" : ""}
              onClick={() => setView("list")}
              aria-pressed={view === "list"}
            >
              <List size={15} />
              Daftar
            </button>
          </div>
          {(view === "loading" || (view === "3d" && !ready)) && (
            <div className="scene-loading" role="status">
              <LoaderCircle size={24} className="spin" />
              <strong>Menyiapkan kantor 3D</strong>
              <span>Memuat ruang kerja dan avatar…</span>
              <button onClick={() => setView("list")}>
                Gunakan daftar employee
              </button>
            </div>
          )}
          {view === "list" && (
            <div className="office-fallback">
              <p>
                {sceneError
                  ? "Tampilan 3D gagal dimuat. Semua pekerjaan tetap bisa diakses di sini."
                  : "Pilih employee untuk melihat pekerjaan dan memberi tugas."}
              </p>
              <div>
                {stations.map((role) => {
                  const employee = snapshot.employees.find(
                    (e) => e.id === role.employeeId,
                  )!;
                  const state = stateInfo(
                    stationActivity(role, snapshot).status,
                  );
                  const name = displayName(
                    role.id,
                    role.id === employee.id ? employee.name : role.shortName,
                    employee.role,
                  );
                  return (
                    <button
                      className={`fallback-employee ${role.id === selectedId ? "selected" : ""}`}
                      key={role.id}
                      onClick={() => choose(role.id)}
                      aria-label={`Buka ${name}`}
                    >
                      <span
                        style={{
                          color: role.color,
                          background: `${role.color}22`,
                        }}
                      >
                        {role.initials}
                      </span>
                      <strong>{name}</strong>
                      <small>{role.title ?? employee.role}</small>
                      <p>
                        <i style={{ background: state.color }} />
                        {state.label}
                      </p>
                    </button>
                  );
                })}
              </div>
              <button className="text-button" onClick={show3D}>
                Coba tampilan 3D
              </button>
            </div>
          )}
          <div className="office-bottom">
            <div className="office-team-dock" aria-label="Pilih employee">
              {stations.map((role) => {
                const employee = snapshot.employees.find(
                  (e) => e.id === role.employeeId,
                )!;
                const name = displayName(
                  role.id,
                  role.id === employee.id ? employee.name : role.shortName,
                  employee.role,
                );
                return (
                  <button
                    key={role.id}
                    className={selectedId === role.id ? "selected" : ""}
                    style={
                      { "--employee-color": role.color } as React.CSSProperties
                    }
                    aria-label={`Buka ruang kerja ${name}`}
                    aria-pressed={selectedId === role.id}
                    title={role.title ?? employee.role}
                    onClick={() => choose(role.id)}
                  >
                    <span>
                      {role.initials}
                      <i
                        style={{
                          background: stateInfo(
                            stationActivity(role, snapshot).status,
                          ).color,
                        }}
                      />
                    </span>
                    <small>{name}</small>
                  </button>
                );
              })}
            </div>
            <div className="office-camera-controls">
              <button
                aria-label="Perkecil kantor"
                onClick={() => camera("out")}
                disabled={view !== "3d"}
              >
                <Minus size={17} />
              </button>
              <button
                aria-label="Perbesar kantor"
                onClick={() => camera("in")}
                disabled={view !== "3d"}
              >
                <Plus size={17} />
              </button>
              <span />
              <button
                aria-label="Reset kamera"
                onClick={() => {
                  choose(null);
                  camera("reset");
                }}
                disabled={view !== "3d"}
              >
                <Focus size={17} />
              </button>
              <button
                aria-label="Perbarui data"
                onClick={() => void refresh()}
                disabled={refreshing}
              >
                <RefreshCw size={15} className={refreshing ? "spin" : ""} />
              </button>
              <button
                aria-label={
                  motionPaused || reducedMotion
                    ? "Aktifkan gerakan avatar"
                    : "Jeda gerakan avatar"
                }
                title={
                  reducedMotion
                    ? "Mengikuti preferensi kurangi gerakan perangkat"
                    : "Gerakan visual avatar"
                }
                aria-pressed={!motionPaused && !reducedMotion}
                disabled={view !== "3d" || reducedMotion}
                onClick={() => setMotionPaused((paused) => !paused)}
              >
                {motionPaused || reducedMotion ? (
                  <Play size={15} />
                ) : (
                  <Pause size={15} />
                )}
              </button>
            </div>
          </div>
          <div className="office-stage-footer">
            <span>
              {view === "3d"
                ? "Klik orang atau meja · Geser untuk putar · Scroll untuk zoom"
                : "Ruang kerja yang sama, dalam tampilan sederhana"}
            </span>
            <span>Gerakan visual · Status mengikuti tugas</span>
          </div>
        </section>
        {selected && (
          <EmployeeWorkspace
            key={selectedStation!.id}
            employee={{
              ...selected,
              status: stationActivity(selectedStation!, snapshot).status,
            }}
            roleCommand={selectedStation?.command}
            stationId={selectedStation?.id}
            refreshKey={String(revision)}
            onClose={() => setSelectedId(null)}
            onChanged={refresh}
            onTask={setTaskId}
            onAllTasks={() => setAllTasks(true)}
          />
        )}
      </div>
      {meetingOpen && (
        <Modal title="Ruang rapat" onClose={closeMeeting}>
          <MeetingRoomPanel
            meetings={snapshot.office?.meetings ?? []}
            onChanged={refresh}
            onTask={setTaskId}
          />
        </Modal>
      )}
      {knowledgeOpen && (
        <Modal title="Knowledge Center" onClose={closeKnowledge}>
          <KnowledgeCenter />
        </Modal>
      )}
      {ceoOpen && (
        <Modal title="Ruang CEO" onClose={() => setCEOOpen(false)}>
          <ExecutiveDesk
            name={user.name}
            reports={snapshot.office?.reports ?? []}
            onChanged={refresh}
            onTask={setTaskId}
          />
        </Modal>
      )}
      {taskId && (
        <Modal title="Detail pekerjaan" onClose={closeTask}>
          <TaskDetail
            id={taskId}
            employees={snapshot.employees}
            onChanged={refresh}
          />
        </Modal>
      )}
      {allTasks && selected && (
        <Modal title="Daftar pekerjaan" onClose={closeAllTasks}>
          <TasksPanel
            employees={snapshot.employees}
            employeeId={selected.id}
            refreshKey={String(revision)}
            onChanged={refresh}
          />
        </Modal>
      )}
      {approvals && (
        <Modal title="Persetujuan" onClose={closeApprovals}>
          <p className="muted">
            Tinjau draft sebelum tindakan eksternal diizinkan.
          </p>
          <ApprovalsPanel refreshKey={String(revision)} onChanged={refresh} />
        </Modal>
      )}
    </main>
  );
}
