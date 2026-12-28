"use client";
import {
  useRef,
  useEffect,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { Html } from "@react-three/drei";
import type { Group } from "three";
import type { Employee } from "@nix/shared";
import { AvatarMotion } from "./avatar-motion";
import { Box } from "./furniture";
import { displayName, officeRoles, stateInfo, type OfficeRole } from "./layout";
import { AvatarTravel } from "./avatar-travel";
import {
  activityLabels,
  visualActivity,
  type AvatarActivity,
} from "./activity-visuals";

function Limb({
  color,
  radius,
  length,
  position,
}: {
  color: string;
  radius: number;
  length: number;
  position: [number, number, number];
}) {
  return (
    <mesh position={position} castShadow>
      <capsuleGeometry args={[radius, length, 4, 10]} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

export function SimpleAvatar({
  employee,
  role,
  selected,
  motionEnabled,
  onSelect,
  onLoaded,
  seat,
  labelPortal,
  activity: activityProp,
  reporting = false,
  demo = false,
}: {
  employee: Employee;
  role: OfficeRole;
  selected: boolean;
  motionEnabled: boolean;
  onSelect: (id: string) => void;
  onLoaded: (id: string) => void;
  seat?: { position: [number, number, number]; rotation: number };
  labelPortal: RefObject<HTMLElement>;
  activity?: AvatarActivity;
  reporting?: boolean;
  demo?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const [walking, setWalking] = useState(false);
  const rootRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  const leftArmRef = useRef<Group>(null);
  const rightArmRef = useRef<Group>(null);
  const leftLegRef = useRef<Group>(null);
  const rightLegRef = useRef<Group>(null);
  const mouthRef = useRef<Group>(null);
  useEffect(() => {
    onLoaded(employee.id);
  }, [employee.id, onLoaded]);
  const index = Math.max(
    0,
    officeRoles.findIndex((entry) => entry.id === role.id),
  );
  const skin = ["#d8a276", "#d1a17f", "#b77e59", "#e4ba95", "#c99370"][
    index % 5
  ];
  const hair = ["#423c33", "#534135", "#342f2b", "#80563c", "#4b423a"][
    index % 5
  ];
  const state = stateInfo(employee.status);
  const name = displayName(employee.id, employee.name, employee.role);
  const activity = activityProp ?? visualActivity(employee.status);
  const seated =
    !reporting &&
    !walking &&
    (!!seat || employee.status === "WORKING" || employee.status === "THINKING");
  return (
    <AvatarTravel
      reporting={reporting}
      enabled={motionEnabled}
      onMoving={setWalking}
      home={
        seat?.position ?? [
          role.position[0] +
            (employee.status === "WORKING" || employee.status === "THINKING"
              ? 0
              : 0.95),
          0.04,
          role.position[2] + 1,
        ]
      }
    >
      <group
        ref={rootRef}
        rotation={[0, seated ? (seat?.rotation ?? Math.PI) : 0.45, 0]}
        position={[0, seated ? -0.09 : 0, 0]}
        onClick={(event) => {
          if (event.delta > 5) return;
          event.stopPropagation();
          onSelect(employee.id);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
      >
        <mesh position={[0, 0.96, 0]} scale={[1, 1, 0.78]} castShadow>
          <capsuleGeometry args={[0.25, 0.32, 5, 14]} />
          <meshStandardMaterial color={role.color} roughness={0.95} />
        </mesh>
        <Limb position={[0, 1.25, 0]} radius={0.08} length={0.1} color={skin} />
        <group ref={headRef} position={[0, 1.53, 0]}>
          <mesh castShadow scale={[0.98, 1.03, 0.94]}>
            <sphereGeometry args={[0.265, 16, 12]} />
            <meshStandardMaterial color={skin} roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.035, -0.015]} castShadow>
            <sphereGeometry
              args={[0.272, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2]}
            />
            <meshStandardMaterial color={hair} roughness={1} />
          </mesh>
          {(index === 1 || index === 3) && (
            <mesh position={[0, 0.22, -0.13]} castShadow>
              <sphereGeometry args={[0.115, 10, 8]} />
              <meshStandardMaterial color={hair} roughness={1} />
            </mesh>
          )}
          {[-0.09, 0.09].map((x) => (
            <mesh key={x} position={[x, 0.015, 0.236]}>
              <sphereGeometry args={[0.023, 8, 6]} />
              <meshStandardMaterial color="#303831" />
            </mesh>
          ))}
          <group ref={mouthRef} position={[0, -0.075, 0.251]}>
            <mesh rotation={[0, 0, Math.PI]}>
              <torusGeometry args={[0.044, 0.009, 5, 10, Math.PI]} />
              <meshStandardMaterial color="#815b48" />
            </mesh>
          </group>
          {(index === 0 || index === 4) && (
            <>
              {[-0.09, 0.09].map((x) => (
                <mesh key={x} position={[x, 0.018, 0.255]}>
                  <torusGeometry args={[0.064, 0.012, 5, 14]} />
                  <meshStandardMaterial color="#414a41" />
                </mesh>
              ))}
              <Box
                position={[0, 0.025, 0.26]}
                size={[0.055, 0.015, 0.015]}
                color="#414a41"
                radius={0}
              />
            </>
          )}
        </group>
        <group
          ref={leftArmRef}
          position={[-0.29, 1.15, 0]}
          rotation={[0, 0, 0.08]}
        >
          <Limb
            position={[0, -0.12, 0]}
            radius={0.085}
            length={0.12}
            color={role.color}
          />
          <Limb
            position={[0, -0.32, 0]}
            radius={0.067}
            length={0.18}
            color={skin}
          />
        </group>
        <group
          ref={rightArmRef}
          position={[0.29, 1.15, 0]}
          rotation={[0, 0, -0.08]}
        >
          <Limb
            position={[0, -0.12, 0]}
            radius={0.085}
            length={0.12}
            color={role.color}
          />
          <Limb
            position={[0, -0.32, 0]}
            radius={0.067}
            length={0.18}
            color={skin}
          />
        </group>
        {seated ? (
          [-0.13, 0.13].map((x, i) => (
            <group
              key={x}
              ref={i ? rightLegRef : leftLegRef}
              position={[x, 0.67, 0]}
            >
              <group rotation={[-Math.PI / 2, 0, 0]}>
                <Limb
                  position={[0, -0.16, 0]}
                  radius={0.095}
                  length={0.14}
                  color="#52665b"
                />
                <group position={[0, -0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <Limb
                    position={[0, -0.17, 0]}
                    radius={0.083}
                    length={0.16}
                    color="#52665b"
                  />
                  <Box
                    position={[0, -0.4, 0.07]}
                    size={[0.21, 0.13, 0.32]}
                    color="#39483e"
                    radius={0.05}
                  />
                </group>
              </group>
            </group>
          ))
        ) : (
          <>
            <group ref={leftLegRef} position={[-0.13, 0.67, 0]}>
              <Limb
                position={[0, -0.25, 0]}
                radius={0.092}
                length={0.35}
                color="#52665b"
              />
              <Box
                position={[0, -0.6, 0.065]}
                size={[0.21, 0.13, 0.32]}
                color="#39483e"
                radius={0.05}
              />
            </group>
            <group ref={rightLegRef} position={[0.13, 0.67, 0]}>
              <Limb
                position={[0, -0.25, 0]}
                radius={0.092}
                length={0.35}
                color="#52665b"
              />
              <Box
                position={[0, -0.6, 0.065]}
                size={[0.21, 0.13, 0.32]}
                color="#39483e"
                radius={0.05}
              />
            </group>
          </>
        )}
        {reporting && !walking && (
          <Box
            position={[-0.27, 0.94, 0.25]}
            size={[0.29, 0.36, 0.045]}
            color="#efe3c4"
            radius={0.025}
          />
        )}
        <Html
          portal={labelPortal}
          position={[0, 2.2, 0]}
          center
          zIndexRange={[12, 1]}
          style={{ pointerEvents: "auto" }}
        >
          <button
            className={`office-nameplate ${selected ? "selected" : ""}`}
            data-pose={seated ? "seated" : "standing"}
            data-location={reporting ? "ceo" : seat ? "meeting" : "desk"}
            data-activity={activity}
            data-travel={walking ? "walking" : "arrived"}
            data-animated={motionEnabled ? "true" : "false"}
            style={{ "--employee-color": role.color } as CSSProperties}
            aria-label={`Pilih ${name}, ${employee.role}`}
            aria-pressed={selected}
            aria-describedby={`avatar-status-${employee.id}`}
            title={`${employee.role} · ${demo ? "Simulasi visual" : state.label}`}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={(event) => {
              event.stopPropagation();
              onSelect(employee.id);
            }}
          >
            <span className="nameplate-name">
              <span
                className="nameplate-dot"
                style={{ background: state.color }}
              />
              {name}
            </span>
            <span
              className="nameplate-state"
              id={`avatar-status-${employee.id}`}
            >
              {demo ? "Demo visual" : state.label}
            </span>
            {activity !== "neutral" && (
              <span className={`avatar-activity avatar-activity-${activity}`}>
                <i aria-hidden="true">
                  <b />
                  <b />
                  <b />
                </i>
                {walking ? "Menuju ruang CEO" : activityLabels[activity]}
              </span>
            )}
          </button>
        </Html>
      </group>
      {(selected || hovered) && (
        <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.43, 0.48, 40]} />
          <meshBasicMaterial
            color={role.color}
            transparent
            opacity={0.85}
            depthWrite={false}
          />
        </mesh>
      )}
      <AvatarMotion
        rootRef={rootRef}
        headRef={headRef}
        leftArmRef={leftArmRef}
        rightArmRef={rightArmRef}
        leftLegRef={leftLegRef}
        rightLegRef={rightLegRef}
        mouthRef={mouthRef}
        status={employee.status}
        enabled={motionEnabled}
        selected={selected}
        hovered={hovered}
        phase={index * 4.3}
        seated={seated}
        seatRotation={seat?.rotation ?? Math.PI}
        activity={activity}
        walking={walking}
        reporting={reporting}
      />
    </AvatarTravel>
  );
}
