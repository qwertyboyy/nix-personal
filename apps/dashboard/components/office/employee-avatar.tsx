"use client";
import { useEffect, useMemo } from "react";
import { Html, useGLTF } from "@react-three/drei";
import { Mesh } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Employee } from "@nix/shared";
import { displayName, stateInfo, type OfficeRole } from "./layout";
import { EmployeeAnimations } from "./employee-animations";

export function EmployeeAvatar({
  employee,
  role,
  selected,
  reducedMotion,
  onSelect,
  onLoaded,
}: {
  employee: Employee;
  role: OfficeRole;
  selected: boolean;
  reducedMotion: boolean;
  onSelect: (id: string) => void;
  onLoaded: (id: string) => void;
}) {
  const { scene } = useGLTF(role.model, false);
  const model = useMemo(() => {
    const root = clone(scene);
    root.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
        object.frustumCulled = false;
      }
    });
    return root;
  }, [scene]);
  useEffect(() => {
    onLoaded(employee.id);
  }, [onLoaded, employee.id]);
  const state = stateInfo(employee.status);
  const name = displayName(employee.id, employee.name, employee.role);
  return (
    <group position={[role.position[0] + 0.9, 0.055, role.position[2] + 1.1]}>
      <group
        rotation={[0, 0.35, 0]}
        onClick={(event) => {
          if (event.delta > 5) return;
          event.stopPropagation();
          onSelect(employee.id);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <primitive object={model} dispose={null} />
        <EmployeeAnimations
          root={model}
          status={employee.status}
          reducedMotion={reducedMotion}
        />
      </group>
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.4, selected ? 0.45 : 0.42, 64]} />
        <meshBasicMaterial
          color={selected ? role.color : "#a8b8ae"}
          transparent
          opacity={selected ? 0.9 : 0.45}
          depthWrite={false}
        />
      </mesh>
      {selected && (
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.48, 64]} />
          <meshBasicMaterial
            color={role.color}
            transparent
            opacity={0.12}
            depthWrite={false}
          />
        </mesh>
      )}
      <Html
        position={[0, 2.04, 0]}
        center
        zIndexRange={[12, 1]}
        style={{ pointerEvents: "auto" }}
      >
        <button
          className={`office-nameplate ${selected ? "selected" : ""}`}
          style={{ "--employee-color": role.color } as React.CSSProperties}
          aria-label={`Pilih ${name}, ${employee.role}`}
          onClick={(event) => {
            event.stopPropagation();
            onSelect(employee.id);
          }}
        >
          <span className="nameplate-name">
            {name}
            <span
              className="nameplate-dot"
              style={{ background: state.color }}
            />
          </span>
          <span className="nameplate-state">{state.label}</span>
        </button>
      </Html>
    </group>
  );
}
