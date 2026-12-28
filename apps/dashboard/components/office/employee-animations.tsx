"use client";
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Object3D, Quaternion, Euler } from "three";

// Unknown/offline models retain their authored neutral pose. Motion never
// assigns status or invents task progress; the caller supplies observed state.
export function EmployeeAnimations({
  root,
  status,
  reducedMotion,
}: {
  root: Object3D;
  status: string;
  reducedMotion: boolean;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const bones = useMemo(() => {
    const head = root.getObjectByName("Head");
    const arm = root.getObjectByName("lowerarm_r");
    return {
      head,
      arm,
      headBase: head?.quaternion.clone(),
      armBase: arm?.quaternion.clone(),
      scale: root.scale.clone(),
    };
  }, [root]);
  const active =
    !reducedMotion &&
    ["IDLE", "WORKING", "THINKING", "WAITING_APPROVAL", "COMPLETED"].includes(
      status,
    );
  const delta = useMemo(() => new Quaternion(), []);
  const euler = useMemo(() => new Euler(), []);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(invalidate, 50);
    return () => clearInterval(timer);
  }, [active, invalidate]);
  useEffect(
    () => () => {
      root.scale.copy(bones.scale);
      if (bones.head && bones.headBase)
        bones.head.quaternion.copy(bones.headBase);
      if (bones.arm && bones.armBase) bones.arm.quaternion.copy(bones.armBase);
    },
    [root, bones, status],
  );
  useFrame(({ clock }) => {
    if (!active) return;
    const time = clock.elapsedTime;
    root.scale.setY(bones.scale.y * (1 + Math.sin(time * 1.6) * 0.0025));
    if (bones.head && bones.headBase) {
      euler.set(
        status === "THINKING" ? -0.08 : 0.015 * Math.sin(time * 0.7),
        status === "THINKING" ? 0.09 : 0.025 * Math.sin(time * 0.45),
        0,
      );
      bones.head.quaternion
        .copy(bones.headBase)
        .multiply(delta.setFromEuler(euler));
    }
    if (status === "WORKING" && bones.arm && bones.armBase) {
      euler.set(0.015 * Math.sin(time * 7), 0.02 * Math.sin(time * 5), 0);
      bones.arm.quaternion
        .copy(bones.armBase)
        .multiply(delta.setFromEuler(euler));
    }
  });
  return null;
}
