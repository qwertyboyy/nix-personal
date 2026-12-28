"use client";
import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Group } from "three";
import type { AvatarActivity } from "./activity-visuals";

export type AvatarRig = Record<
  | "rootRef"
  | "headRef"
  | "leftArmRef"
  | "rightArmRef"
  | "leftLegRef"
  | "rightLegRef",
  RefObject<Group | null>
>;

/** One clock for all avatars; no animation frames while hidden or paused. */
export function OfficeMotionClock({ enabled }: { enabled: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    if (!enabled) {
      invalidate();
      return;
    }
    let visible = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const sync = () => {
      clearInterval(timer);
      if (visible && document.visibilityState === "visible") {
        invalidate();
        timer = setInterval(invalidate, 40);
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      clearInterval(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [enabled, invalidate, canvas]);
  return null;
}

// Ambient motion, including for Unknown, never assigns operational activity.
export function AvatarMotion({
  rootRef,
  headRef,
  leftArmRef,
  rightArmRef,
  leftLegRef,
  rightLegRef,
  status,
  enabled,
  selected,
  hovered,
  phase,
  seated = false,
  seatRotation = Math.PI,
  activity = "neutral",
  walking = false,
  reporting = false,
  mouthRef,
}: {
  status: string;
  enabled: boolean;
  selected: boolean;
  hovered: boolean;
  phase: number;
  seated?: boolean;
  seatRotation?: number;
  activity?: AvatarActivity;
  walking?: boolean;
  reporting?: boolean;
  mouthRef?: RefObject<Group | null>;
} & AvatarRig) {
  const selectedAt = useRef<number | null>(null);
  useEffect(() => {
    selectedAt.current = null;
  }, [selected]);
  useFrame(({ clock, pointer }, delta) => {
    const root = rootRef.current;
    if (!root) return;
    const moving = enabled && status !== "OFFLINE";
    const t = clock.elapsedTime + phase;
    if (selected && selectedAt.current === null)
      selectedAt.current = clock.elapsedTime;
    const greeting =
      moving &&
      !seated &&
      selected &&
      clock.elapsedTime - (selectedAt.current ?? 0) < 1.4;
    const neutral = ![
      "WORKING",
      "THINKING",
      "WAITING_APPROVAL",
      "ERROR",
    ].includes(status);
    const cycle = t % 24;
    const strolling =
      moving &&
      !seated &&
      !reporting &&
      !walking &&
      neutral &&
      !selected &&
      !hovered &&
      cycle < 5;
    const stepping = moving && (walking || strolling);
    const speaking =
      moving && !walking && ["presenting", "reporting"].includes(activity);
    const pondering =
      moving &&
      !walking &&
      (activity === "thinking" || (activity === "working" && t % 12 > 8));
    const progress = (cycle / 5) * Math.PI * 2;
    const x = strolling ? Math.sin(progress) * 0.55 : 0;
    const z = strolling ? (1 - Math.cos(progress)) * 0.16 : 0;
    const step = 1 - Math.exp(-10 * Math.min(delta, 0.1));
    if (!(hovered && !selected && moving)) {
      root.position.set(
        root.position.x + (x - root.position.x) * (moving ? step : 1),
        root.position.y,
        root.position.z + (z - root.position.z) * (moving ? step : 1),
      );
    }
    root.position.setY(
      (seated ? -0.09 : 0) +
        (moving
          ? stepping
            ? Math.abs(Math.sin(t * 7)) * 0.022
            : Math.sin(t * 1.6) * 0.006
          : 0),
    );
    const turn = walking
      ? 0
      : reporting
        ? Math.PI
        : seated
          ? seatRotation
          : strolling
            ? Math.atan2(Math.cos(progress), Math.sin(progress) * 0.32)
            : status === "WORKING"
              ? Math.PI
              : 0.45 + (hovered ? pointer.x * 0.2 : 0);
    root.rotation.set(
      0,
      root.rotation.y +
        Math.atan2(
          Math.sin(turn - root.rotation.y),
          Math.cos(turn - root.rotation.y),
        ) *
          (moving ? step : 1),
      0,
    );
    if (headRef.current) {
      headRef.current.rotation.set(
        moving
          ? pondering
            ? -0.12
            : Math.sin(t * (speaking ? 3.5 : 0.8)) * (speaking ? 0.09 : 0.035)
          : 0,
        moving ? Math.sin(t * 0.55) * (selected ? 0.06 : 0.13) : 0,
        pondering ? 0.12 : 0,
      );
    }
    mouthRef?.current?.scale.set(
      1,
      speaking ? 1 + Math.abs(Math.sin(t * 9)) * 1.6 : 1,
      1,
    );
    const swing = stepping ? Math.sin(t * 7) * 0.38 : 0;
    leftLegRef.current?.rotation.set(swing, 0, 0);
    rightLegRef.current?.rotation.set(-swing, 0, 0);
    leftArmRef.current?.rotation.set(
      reporting && !walking
        ? -0.85
        : activity === "listening"
          ? -0.35
          : seated
            ? -1.05 + (moving ? Math.sin(t * 9) * 0.035 : 0)
            : -swing * 0.65,
      0,
      0.08,
    );
    if (rightArmRef.current) {
      rightArmRef.current.rotation.set(
        pondering
          ? -2.35
          : speaking
            ? -0.85 + Math.sin(t * 2.8) * 0.25
            : activity === "listening"
              ? -0.35
              : seated
                ? -1.05 + (moving ? Math.sin(t * 9 + 1.4) * 0.035 : 0)
                : swing * 0.65,
        0,
        pondering
          ? -0.25
          : speaking
            ? -0.48 + Math.sin(t * 2.8) * 0.16
            : greeting && !reporting && !walking
              ? -2.1 + Math.sin(t * 12) * 0.22
              : -0.08,
      );
    }
  });
  return null;
}
