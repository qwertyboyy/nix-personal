"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Group } from "three";
import { ceoReportPosition } from "./layout";

/** A visual walk along the open front corridor; never creates agent events. */
export function AvatarTravel({
  home,
  reporting,
  enabled,
  onMoving,
  children,
}: {
  home: [number, number, number];
  reporting: boolean;
  enabled: boolean;
  onMoving: (moving: boolean) => void;
  children: ReactNode;
}) {
  const root = useRef<Group>(null);
  const path = useRef<Vector3[]>([]);
  const wasReporting = useRef(false);
  const [x, y, z] = home;
  useEffect(() => {
    if (!reporting && !wasReporting.current) {
      root.current?.position.set(x, y, z);
      path.current = [];
      onMoving(false);
      return;
    }
    wasReporting.current = reporting;
    const points = [
      new Vector3(x, y, z),
      new Vector3(x + 0.75, y, z + 0.8),
      new Vector3(x + 0.75, y, Math.max(7.8, z + 1)),
      new Vector3(12.3, y, Math.max(7.8, z + 1)),
      new Vector3(12.3, y, 4.6),
      new Vector3(17, y, 4.6),
      new Vector3(...ceoReportPosition),
    ];
    path.current = reporting ? points.slice(1) : points.reverse().slice(1);
    onMoving(path.current.length > 0);
  }, [reporting, x, y, z, onMoving]);
  useEffect(() => {
    if (!enabled && path.current.length && root.current) {
      root.current.position.copy(path.current.at(-1)!);
      root.current.rotation.y = 0;
      path.current = [];
      onMoving(false);
    }
  }, [enabled, reporting, x, y, z, onMoving]);
  useFrame((_, delta) => {
    if (!enabled || !root.current || !path.current.length) return;
    const goal = path.current[0];
    root.current.rotation.y = Math.atan2(
      goal.x - root.current.position.x,
      goal.z - root.current.position.z,
    );
    const distance = root.current.position.distanceTo(goal);
    // Preserve elapsed-time speed on slow GPUs; cap long hidden-tab gaps.
    const step = Math.min(delta, 0.5) * 5;
    if (distance <= step) {
      root.current.position.copy(goal);
      path.current.shift();
      if (!path.current.length) {
        root.current.rotation.y = 0;
        onMoving(false);
      }
    } else root.current.position.lerp(goal, step / distance);
  });
  return (
    <group ref={root} position={home}>
      {children}
    </group>
  );
}
