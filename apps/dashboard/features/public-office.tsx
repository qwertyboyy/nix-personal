"use client";
import dynamic from "next/dynamic";
import {
  Component,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  Box,
  Crown,
  Focus,
  List,
  LoaderCircle,
  LockKeyhole,
  Minus,
  Pause,
  Play,
  Plus,
  Users,
  X,
} from "lucide-react";
import { Brand } from "../components/brand";
import { officeRoles, type OfficeRole } from "../components/office/layout";
import type { CameraCommand } from "../components/office/office-camera";
import { publicOfficeData, publicRoleDescriptions } from "./public-office-data";

const OfficeScene = dynamic(() => import("../components/office/office-scene"), {
  ssr: false,
});
type Scenario = "working" | "meeting" | "reporting";
const scenarios: { id: Scenario; title: string; description: string }[] = [
  {
    id: "working",
    title: "Bekerja",
    description: "Coba gestur mengetik dan berpikir di meja kerja.",
  },
  {
    id: "meeting",
    title: "Rapat",
    description: "Lihat ilustrasi presentasi dan menyimak di ruang rapat.",
  },
  {
    id: "reporting",
    title: "Lapor CEO",
    description: "Ikuti perjalanan avatar membawa berkas ke ruang pimpinan.",
  },
];

class PublicSceneBoundary extends Component<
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

export function PublicOffice() {
  const [view, setView] = useState<"loading" | "3d" | "list">("loading");
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [paused, setPaused] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("working");
  const [selected, setSelected] = useState<string | null>(null);
  const [zone, setZone] = useState<"office" | "meeting" | "ceo">("office");
  const [command, setCommand] = useState<CameraCommand>({
    kind: "reset",
    sequence: 0,
  });
  const onReady = useCallback(() => setReady(true), []);
  const onLost = useCallback(() => setView("list"), []);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(motion.matches);
    const timer = setTimeout(() => {
      update();
      try {
        const gl = document.createElement("canvas").getContext("webgl2");
        setView(gl ? "3d" : "list");
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
      } catch {
        setView("list");
      }
    }, 0);
    motion.addEventListener("change", update);
    return () => {
      clearTimeout(timer);
      motion.removeEventListener("change", update);
    };
  }, []);
  function camera(kind: CameraCommand["kind"]) {
    setCommand((current) => ({ kind, sequence: current.sequence + 1 }));
  }
  function choose(id: string | null) {
    setSelected(id);
    setZone("office");
  }
  function openMeeting() {
    setSelected(null);
    setZone("meeting");
    setScenario("meeting");
  }
  function openCEO() {
    setSelected(null);
    setZone("ceo");
    setScenario("reporting");
  }
  function simulate(next: Scenario) {
    setScenario(next);
    setSelected(null);
    setZone(
      next === "meeting" ? "meeting" : next === "reporting" ? "ceo" : "office",
    );
    if (next === "working") camera("reset");
  }
  const role = officeRoles.find((r) => r.id === selected);
  const activeScenario = scenarios.find((s) => s.id === scenario)!;
  return (
    <main className="office-app public-office">
      <header className="office-header">
        <div className="office-brand">
          <Brand compact />
          <strong>
            nix<span>.</span>
          </strong>
          <span className="office-header-divider" />
          <span>Public office</span>
        </div>
        <div className="public-header-actions">
          <span className="public-demo-label">DEMO VISUAL</span>
          <a href="/login" aria-label="Masuk ke workspace pribadi">
            <LockKeyhole size={14} />
            <span>Masuk workspace</span>
            <ArrowUpRight size={14} />
          </a>
        </div>
      </header>
      <section
        className="office-stage public-stage"
        aria-label="Demo publik kantor Nix"
        data-motion={reduced ? "reduced" : paused ? "paused" : "active"}
      >
        <nav className="office-zones" aria-label="Jelajahi ruang kantor">
          <button
            aria-label="Kantor"
            className={zone === "office" ? "active" : ""}
            onClick={() => {
              choose(null);
              camera("reset");
            }}
          >
            <Box size={15} />
            <span>Kantor</span>
          </button>
          <button
            aria-label="Ruang rapat"
            className={zone === "meeting" ? "active" : ""}
            onClick={openMeeting}
          >
            <Users size={15} />
            <span>Ruang rapat</span>
          </button>
          <button
            aria-label="Ruang CEO"
            className={zone === "ceo" ? "active" : ""}
            onClick={openCEO}
          >
            <Crown size={15} />
            <span>Ruang CEO</span>
          </button>
        </nav>
        <div className="office-scene-wrap">
          {view === "3d" && (
            <PublicSceneBoundary onError={onLost}>
              <OfficeScene
                snapshot={publicOfficeData}
                selectedId={selected}
                command={command}
                reducedMotion={reduced}
                motionPaused={paused}
                onSelect={choose}
                onReady={onReady}
                onContextLost={onLost}
                onMeeting={openMeeting}
                focusMeeting={zone === "meeting"}
                focusCEO={zone === "ceo"}
                ownerName="Pimpinan"
                onCEO={openCEO}
                demoScenario={scenario}
              />
            </PublicSceneBoundary>
          )}
        </div>
        <div className="office-stage-heading public-heading">
          <p>OPEN THE DOOR / MEET THE OFFICE</p>
          <h1>
            Satu kantor.
            <br />
            Banyak perspektif<span>.</span>
          </h1>
          <div>Jelajahi ruang kerja AI Nix.</div>
          <span className="public-truth-label">
            Simulasi visual · bukan aktivitas live
          </span>
        </div>
        <div className="public-scenarios" aria-label="Simulasi visual">
          <p>COBA SUASANA KANTOR</p>
          <div>
            {scenarios.map((s) => (
              <button
                key={s.id}
                aria-pressed={scenario === s.id}
                onClick={() => simulate(s.id)}
              >
                {s.title}
              </button>
            ))}
          </div>
          <small>{activeScenario.description}</small>
        </div>
        <div className="office-view-switch" aria-label="Tampilan kantor">
          <button
            aria-pressed={view === "3d"}
            className={view === "3d" ? "active" : ""}
            onClick={() => {
              if (view !== "3d") {
                setReady(false);
                setView("3d");
              }
            }}
          >
            <Box size={14} />
            3D Office
          </button>
          <button
            aria-pressed={view === "list"}
            className={view === "list" ? "active" : ""}
            onClick={() => setView("list")}
          >
            <List size={14} />
            Daftar
          </button>
        </div>
        {(view === "loading" || (view === "3d" && !ready)) && (
          <div className="scene-loading" role="status">
            <LoaderCircle size={22} className="spin" />
            <strong>Menyiapkan demo kantor</strong>
            <button onClick={() => setView("list")}>
              Gunakan daftar peran
            </button>
          </div>
        )}
        {view === "list" && (
          <div className="public-catalogue" aria-label="Peran dalam demo">
            <p>Tujuh perspektif dalam satu ruang kerja.</p>
            <div>
              {officeRoles.map((r) => (
                <RoleCard key={r.id} role={r} onChoose={choose} />
              ))}
            </div>
          </div>
        )}
        {(role || zone === "ceo" || zone === "meeting") && (
          <aside className="public-inspector" aria-label="Informasi ruang demo">
            <button
              className="public-close"
              aria-label="Tutup informasi"
              onClick={() => {
                setSelected(null);
                setZone("office");
              }}
            >
              <X size={15} />
            </button>
            <span>
              {role
                ? "MEET THE TEAM"
                : zone === "ceo"
                  ? "FOUNDER’S OFFICE"
                  : "THE COMMON ROOM"}
            </span>
            <h2>
              {role?.shortName ??
                (zone === "ceo" ? "Ruang pimpinan" : "Ruang rapat")}
            </h2>
            <p>
              {role
                ? publicRoleDescriptions[role.id]
                : zone === "ceo"
                  ? "Tempat meninjau hasil kerja dan menentukan arah tim. Avatar pada demo ini hanya memperagakan alur melapor."
                  : "Ruang untuk menyatukan perspektif. Gestur dalam demo ini memperagakan presentasi dan menyimak."}
            </p>
            <small>Demo tampilan · tanpa akses ke pekerjaan asli.</small>
          </aside>
        )}
        <div className="public-bottom-bar">
          <div className="public-role-dock" aria-label="Pilih peran demo">
            {officeRoles.map((r) => (
              <button
                key={r.id}
                aria-label={`Kenali ${r.shortName}`}
                aria-pressed={selected === r.id}
                onClick={() => choose(r.id)}
              >
                <i style={{ background: r.color }}>{r.initials}</i>
                <span>{r.shortName}</span>
              </button>
            ))}
          </div>
          <div className="public-camera-tools" aria-label="Kontrol kamera">
            <button
              aria-label="Perbesar"
              disabled={view !== "3d"}
              onClick={() => camera("in")}
            >
              <Plus size={16} />
            </button>
            <button
              aria-label="Perkecil"
              disabled={view !== "3d"}
              onClick={() => camera("out")}
            >
              <Minus size={16} />
            </button>
            <button
              aria-label="Reset kamera"
              disabled={view !== "3d"}
              onClick={() => {
                choose(null);
                camera("reset");
              }}
            >
              <Focus size={16} />
            </button>
            <button
              aria-label={
                paused || reduced ? "Aktifkan animasi" : "Jeda animasi"
              }
              aria-pressed={!paused && !reduced}
              disabled={view !== "3d" || reduced}
              onClick={() => setPaused((p) => !p)}
            >
              {paused || reduced ? <Play size={16} /> : <Pause size={16} />}
            </button>
          </div>
        </div>
        <footer className="office-stage-footer">
          <span>Putar kamera · Klik avatar · Coba suasana kantor</span>
          <span>Demo visual publik</span>
        </footer>
      </section>
    </main>
  );
}

function RoleCard({
  role,
  onChoose,
}: {
  role: OfficeRole;
  onChoose: (id: string) => void;
}) {
  return (
    <button onClick={() => onChoose(role.id)}>
      <i style={{ background: role.color }}>{role.initials}</i>
      <strong>{role.shortName}</strong>
      <span>{publicRoleDescriptions[role.id]}</span>
      <small>
        Kenali peran <ArrowUpRight size={12} />
      </small>
    </button>
  );
}
