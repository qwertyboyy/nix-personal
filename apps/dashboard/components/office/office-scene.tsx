"use client";
import { Suspense, useCallback, useEffect, useRef, useMemo } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import type { WorkspaceSnapshot } from "@nix/shared";
import { MinimalOffice } from "./minimal-office";
import { SimpleAvatar } from "./simple-avatar";
import { OfficeMotionClock } from "./avatar-motion";
import { OfficeCamera, type CameraCommand } from "./office-camera";
import { ExecutiveOffice } from "./executive-office";
import { reportingStation, visualActivity } from "./activity-visuals";
import {
  overviewCamera,
  stationsForEmployees,
  stationActivity,
  meetingSeats,
} from "./layout";

function ContextLossHandler({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const lost = (event: Event) => {
      event.preventDefault();
      onLost();
    };
    canvas.addEventListener("webglcontextlost", lost);
    return () => canvas.removeEventListener("webglcontextlost", lost);
  }, [canvas, onLost]);
  return null;
}

export default function OfficeScene({
  snapshot,
  selectedId,
  command,
  reducedMotion,
  motionPaused,
  onSelect,
  onReady,
  onContextLost,
  onMeeting,
  focusMeeting,
  focusCEO,
  ownerName,
  onCEO,
  demoScenario,
}: {
  snapshot: Pick<WorkspaceSnapshot, "employees" | "office">;
  selectedId: string | null;
  command: CameraCommand;
  reducedMotion: boolean;
  motionPaused: boolean;
  onSelect: (id: string | null) => void;
  onReady: () => void;
  onContextLost: () => void;
  onMeeting: () => void;
  focusMeeting: boolean;
  focusCEO: boolean;
  ownerName: string;
  onCEO: () => void;
  demoScenario?: "working" | "meeting" | "reporting";
}) {
  const stations = useMemo(
    () => stationsForEmployees(snapshot.employees),
    [snapshot.employees],
  );
  const meeting = snapshot.office?.meetings.find((m) => m.live);
  const reportingId = demoScenario
    ? demoScenario === "reporting"
      ? "content-creator"
      : undefined
    : reportingStation(snapshot)?.station.id;
  const participants =
    demoScenario === "meeting"
      ? ["personal", "business", "social"]
      : meeting?.participants;
  const labelPortal = useRef<HTMLDivElement>(null!);
  const loaded = useRef(new Set<string>());
  const ready = useRef(false);
  const onLoaded = useCallback(
    (id: string) => {
      loaded.current.add(id);
      if (loaded.current.size >= stations.length && !ready.current) {
        ready.current = true;
        onReady();
      }
    },
    [stations.length, onReady],
  );
  return (
    <div className="office-render-surface">
      <Canvas
        shadows="percentage"
        frameloop="demand"
        dpr={[1, 1.25]}
        camera={{ position: overviewCamera, fov: 38, near: 0.1, far: 200 }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          gl.setClearColor("#d7dfd6");
          gl.domElement.setAttribute(
            "aria-label",
            demoScenario ? "Demo publik kantor 3D Nix" : "Kantor 3D Nix",
          );
        }}
        onPointerMissed={() => onSelect(null)}
      >
        <ContextLossHandler onLost={onContextLost} />
        <OfficeMotionClock enabled={!reducedMotion && !motionPaused} />
        <ambientLight intensity={0.3} />
        <hemisphereLight args={["#f2f5ec", "#68735f", 0.55]} />
        <directionalLight
          position={[-7, 17, 9]}
          intensity={2.1}
          color="#fff3d9"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-17}
          shadow-camera-right={17}
          shadow-camera-top={17}
          shadow-camera-bottom={-17}
          shadow-camera-near={1}
          shadow-camera-far={55}
          shadow-bias={-0.00015}
          shadow-normalBias={0.04}
        />
        <directionalLight
          position={[8, 8, -8]}
          intensity={0.55}
          color="#d3e8ef"
        />
        <Environment resolution={128} frames={1}>
          <Lightformer
            intensity={0.7}
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, 10, 0]}
            scale={[20, 20, 1]}
          />
          <Lightformer
            intensity={1}
            position={[-10, 5, -5]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[10, 6, 1]}
            color="#d8eef4"
          />
        </Environment>
        <Suspense fallback={null}>
          <MinimalOffice
            labelPortal={labelPortal}
            stations={stations}
            selectedId={selectedId}
            onSelect={onSelect}
            workingIds={
              demoScenario === "working"
                ? ["lead-researcher"]
                : stations
                    .filter(
                      (s) => stationActivity(s, snapshot).status === "WORKING",
                    )
                    .map((s) => s.id)
            }
            meetingActive={!!meeting || demoScenario === "meeting"}
            onMeeting={onMeeting}
          />
          <ExecutiveOffice
            name={ownerName}
            reports={snapshot.office?.reports?.length ?? 0}
            enabled={!reducedMotion && !motionPaused}
            onOpen={onCEO}
            labelPortal={labelPortal}
          />
          {stations.map((role) => {
            const employee = snapshot.employees.find(
              (employee) => employee.id === role.employeeId,
            );
            const activity = stationActivity(role, snapshot);
            // Explicit public demo poses; never stored or presented as live agent evidence.
            const poseStatus = demoScenario
              ? demoScenario === "working" && role.id === "lead-researcher"
                ? "WORKING"
                : demoScenario === "working" && role.id === "knowledge-manager"
                  ? "THINKING"
                  : "UNKNOWN"
              : activity.status;
            const seatIndex = role.command
              ? (participants?.indexOf(role.command) ?? -1)
              : -1;
            return employee ? (
              <SimpleAvatar
                labelPortal={labelPortal}
                key={role.id}
                employee={{
                  ...employee,
                  id: role.id,
                  status: poseStatus,
                  name:
                    role.id === employee.id ? employee.name : role.shortName,
                  role:
                    role.id === employee.id
                      ? employee.role
                      : (role.title ?? employee.role),
                }}
                role={role}
                demo={!!demoScenario}
                reporting={reportingId === role.id}
                activity={
                  seatIndex >= 0
                    ? seatIndex === 0
                      ? "presenting"
                      : "listening"
                    : reportingId === role.id
                      ? "reporting"
                      : visualActivity(poseStatus)
                }
                selected={selectedId === role.id}
                seat={seatIndex >= 0 ? meetingSeats[seatIndex] : undefined}
                motionEnabled={!reducedMotion && !motionPaused}
                onSelect={onSelect}
                onLoaded={onLoaded}
              />
            ) : null;
          })}
        </Suspense>
        <OfficeCamera
          selectedId={selectedId}
          stations={stations}
          focusMeeting={focusMeeting}
          focusCEO={focusCEO}
          reportingId={reportingId}
          command={command}
          reducedMotion={reducedMotion}
        />
      </Canvas>
      <div className="office-label-portal" ref={labelPortal} />
    </div>
  );
}
