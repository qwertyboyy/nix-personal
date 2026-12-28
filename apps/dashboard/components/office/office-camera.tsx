"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Vector3 } from "three";
import type { OrbitControls as OrbitControlsType } from "three-stdlib";
import {
  overviewCamera,
  overviewTarget,
  ceoPosition,
  ceoReportPosition,
  meetingPosition,
  type OfficeRole,
} from "./layout";

export type CameraCommand = { kind: "reset" | "in" | "out"; sequence: number };
export function OfficeCamera({
  selectedId,
  command,
  reducedMotion,
  stations,
  focusMeeting,
  focusCEO,
  reportingId,
}: {
  selectedId: string | null;
  command: CameraCommand;
  reducedMotion: boolean;
  stations: OfficeRole[];
  focusMeeting: boolean;
  focusCEO: boolean;
  reportingId?: string;
}) {
  const controls = useRef<OrbitControlsType | null>(null);
  const lastCommand = useRef(command.sequence);
  const { camera, invalidate, size } = useThree();
  const selectedStation = stations.find((s) => s.id === selectedId);
  const focusX =
    selectedId && selectedId === reportingId
      ? ceoReportPosition[0]
      : selectedStation?.position[0];
  const focusZ =
    selectedId && selectedId === reportingId
      ? ceoReportPosition[2]
      : selectedStation?.position[2];
  const transition = useRef(false);
  const goal = useMemo(
    () => ({ position: new Vector3(), target: new Vector3() }),
    [],
  );
  useEffect(() => {
    if (!controls.current) return;
    const hasStation = focusX !== undefined && focusZ !== undefined;
    goal.target.set(
      hasStation
        ? focusX + 0.25
        : focusCEO
          ? ceoPosition[0]
          : focusMeeting
            ? meetingPosition[0]
            : overviewTarget[0],
      hasStation ? 1.1 : 0,
      hasStation
        ? focusZ + 0.8
        : focusCEO
          ? ceoPosition[2]
          : focusMeeting
            ? meetingPosition[2]
            : overviewTarget[2],
    );
    const overview = size.width < 650 ? 1.4 : 1;
    goal.position
      .copy(goal.target)
      .add(
        hasStation || focusMeeting || focusCEO
          ? new Vector3(7, 7, 9)
          : new Vector3(...overviewCamera)
              .sub(new Vector3(...overviewTarget))
              .multiplyScalar(overview),
      );
    transition.current = true;
    invalidate();
  }, [
    focusX,
    focusZ,
    focusMeeting,
    focusCEO,
    camera,
    goal,
    invalidate,
    size.width,
  ]);
  useEffect(() => {
    if (!controls.current || command.sequence === lastCommand.current) return;
    lastCommand.current = command.sequence;
    if (command.kind === "reset") {
      const overview = size.width < 650 ? 1.4 : 1;
      goal.position.set(...overviewCamera).multiplyScalar(overview);
      goal.target.set(...overviewTarget);
    } else {
      goal.target.copy(controls.current.target);
      goal.position
        .copy(camera.position)
        .sub(goal.target)
        .multiplyScalar(command.kind === "in" ? 0.78 : 1.28)
        .clampLength(5, 70)
        .add(goal.target);
    }
    transition.current = true;
    invalidate();
  }, [command, camera, goal, invalidate, size.width]);
  useFrame((_, delta) => {
    if (!transition.current || !controls.current) return;
    const step = reducedMotion ? 1 : 1 - Math.exp(-5 * Math.min(delta, 0.1));
    camera.position.lerp(goal.position, step);
    controls.current.target.lerp(goal.target, step);
    controls.current.update();
    if (
      camera.position.distanceTo(goal.position) < 0.03 &&
      controls.current.target.distanceTo(goal.target) < 0.03
    )
      transition.current = false;
    else invalidate();
  });
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      minDistance={5}
      maxDistance={70}
      minPolarAngle={0.18}
      maxPolarAngle={Math.PI / 2.15}
      target={overviewTarget}
      onStart={() => {
        transition.current = false;
      }}
      onChange={() => invalidate()}
    />
  );
}
