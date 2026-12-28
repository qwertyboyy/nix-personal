"use client";
import { useMemo } from "react";
import { BoxGeometry, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Sign } from "./materials";

export function Box({
  position,
  size,
  color,
  radius = 0.035,
  metalness = 0,
  roughness = 0.65,
  rotation,
}: {
  position?: [number, number, number];
  size: [number, number, number];
  color: string;
  radius?: number;
  metalness?: number;
  roughness?: number;
  rotation?: [number, number, number];
}) {
  const [width, height, depth] = size;
  const rounding = Math.min(radius, Math.min(width, height, depth) / 2.05);
  const geometry = useMemo(
    () =>
      rounding > 0.012
        ? new RoundedBoxGeometry(width, height, depth, 1, rounding)
        : new BoxGeometry(width, height, depth),
    [width, height, depth, rounding],
  );
  return (
    <mesh
      geometry={geometry}
      position={position}
      rotation={rotation}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial
        color={color}
        metalness={metalness}
        roughness={roughness}
      />
    </mesh>
  );
}

export function Plant({
  position,
  scale = 1,
  pot = "#d9d3c6",
}: {
  position: [number, number, number];
  scale?: number;
  pot?: string;
}) {
  const leaves = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const angle = i * 2.399;
        const height = 0.65 + (i % 5) * 0.17;
        const radius = 0.22 + (i % 3) * 0.07;
        return new Matrix4().compose(
          new Vector3(
            Math.cos(angle) * radius,
            height,
            Math.sin(angle) * radius,
          ),
          new Quaternion().setFromEuler(
            new Euler(0.2 + (i % 3) * 0.2, angle, 0.35 * Math.sin(angle)),
          ),
          new Vector3(0.15, 0.32 + (i % 3) * 0.035, 0.075),
        );
      }),
    [],
  );
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.3, 0.23, 0.48, 28]} />
        <meshStandardMaterial color={pot} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.485, 0]}>
        <cylinderGeometry args={[0.27, 0.27, 0.02, 24]} />
        <meshStandardMaterial color="#403c2c" />
      </mesh>
      <mesh position={[0, 0.74, 0]}>
        <cylinderGeometry args={[0.025, 0.035, 0.75, 8]} />
        <meshStandardMaterial color="#546240" />
      </mesh>
      <instancedMesh
        args={[undefined, undefined, leaves.length]}
        castShadow
        onUpdate={(mesh) => {
          leaves.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
          mesh.instanceMatrix.needsUpdate = true;
        }}
      >
        <sphereGeometry args={[1, 10, 10]} />
        <meshStandardMaterial color="#647c55" roughness={0.75} />
      </instancedMesh>
    </group>
  );
}

export function Chair({
  position,
  rotation = 0,
  color = "#3d5552",
}: {
  position: [number, number, number];
  rotation?: number;
  color?: string;
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.055, 0.4, 12]} />
        <meshStandardMaterial
          color="#5c6262"
          metalness={0.75}
          roughness={0.25}
        />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => {
        const angle = i * Math.PI * 0.4;
        return (
          <group rotation={[0, angle, 0]} key={i}>
            <Box
              position={[0.21, 0.08, 0]}
              size={[0.5, 0.055, 0.06]}
              color="#737a79"
              metalness={0.6}
            />
            <mesh position={[0.43, 0.065, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.065, 0.065, 0.07, 12]} />
              <meshStandardMaterial color="#303a3a" />
            </mesh>
          </group>
        );
      })}
      <Box
        position={[0, 0.51, 0]}
        size={[0.72, 0.14, 0.65]}
        color={color}
        radius={0.065}
      />
      <Box
        position={[0, 0.94, 0.3]}
        size={[0.72, 0.75, 0.11]}
        color={color}
        radius={0.05}
        rotation={[-0.1, 0, 0]}
      />
      <Box
        position={[0, 1.36, 0.33]}
        size={[0.46, 0.18, 0.12]}
        color={color}
        radius={0.05}
      />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box
            position={[side * 0.43, 0.67, 0.1]}
            size={[0.05, 0.3, 0.05]}
            color="#4c5857"
          />
          <Box
            position={[side * 0.43, 0.82, 0]}
            size={[0.1, 0.07, 0.5]}
            color={color}
          />
        </group>
      ))}
    </group>
  );
}

export function Monitor({
  position,
  rotation = 0,
  accent = "#7ca8a0",
  title = "NIX WORKSPACE",
  wide = false,
}: {
  position: [number, number, number];
  rotation?: number;
  accent?: string;
  title?: string;
  wide?: boolean;
}) {
  const width = wide ? 1.55 : 1.1;
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Box
        position={[0, 0.015, 0.07]}
        size={[0.48, 0.035, 0.3]}
        color="#727a78"
        metalness={0.6}
      />
      <Box
        position={[0, 0.2, 0]}
        size={[0.065, 0.38, 0.065]}
        color="#737b78"
        metalness={0.65}
      />
      <Box
        position={[0, 0.63, 0]}
        size={[width, 0.72, 0.065]}
        color="#344442"
        radius={0.035}
      />
      <Box
        position={[0, 0.63, 0.037]}
        size={[width - 0.06, 0.66, 0.009]}
        color="#10262a"
        radius={0.009}
        roughness={0.2}
      />
      <Sign
        text={title}
        color="#c6dfda"
        width={width - 0.17}
        height={0.12}
        position={[0, 0.8, 0.047]}
      />
      <Box
        position={[-width * 0.24, 0.62, 0.05]}
        size={[width * 0.28, 0.04, 0.003]}
        color={accent}
        radius={0.001}
      />
      {[0.49, 0.42].map((height, i) => (
        <Box
          key={height}
          position={[-width * 0.08, height, 0.05]}
          size={[width * (0.56 - i * 0.09), 0.018, 0.003]}
          color="#53777b"
          radius={0.001}
        />
      ))}
      <mesh position={[width * 0.34, 0.57, 0.055]}>
        <ringGeometry args={[0.08, 0.095, 32]} />
        <meshBasicMaterial color={accent} />
      </mesh>
    </group>
  );
}

export function Laptop({
  position,
  rotation = 0,
  color = "#788f8b",
}: {
  position: [number, number, number];
  rotation?: number;
  color?: string;
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Box
        size={[0.8, 0.035, 0.58]}
        color="#a7b1ad"
        metalness={0.7}
        roughness={0.3}
      />
      <Box
        position={[0, 0.025, -0.03]}
        size={[0.65, 0.008, 0.34]}
        color="#4a5856"
        radius={0.008}
      />
      <Box
        position={[0, 0.31, -0.26]}
        rotation={[-0.18, 0, 0]}
        size={[0.8, 0.59, 0.025]}
        color="#8d9b97"
        metalness={0.6}
      />
      <Box
        position={[0, 0.31, -0.24]}
        rotation={[-0.18, 0, 0]}
        size={[0.72, 0.51, 0.008]}
        color="#193535"
        radius={0.008}
      />
      <Sign
        text="nix."
        color={color}
        width={0.4}
        height={0.15}
        position={[0, 0.33, -0.19]}
      />
    </group>
  );
}

export function Desk({
  position,
  accent,
  executive = false,
  title,
  double = false,
  creative = false,
}: {
  position: [number, number, number];
  accent: string;
  executive?: boolean;
  title: string;
  double?: boolean;
  creative?: boolean;
}) {
  return (
    <group position={position}>
      <Box
        position={[0, 0.8, 0]}
        size={[executive ? 3.25 : 2.9, 0.14, 1.4]}
        color={executive ? "#a47b57" : "#ece5d8"}
        radius={0.065}
      />
      {[-1.15, 1.15].map((x) => (
        <Box
          key={x}
          position={[x, 0.4, 0]}
          size={[0.08, 0.8, 1.06]}
          color="#626e68"
          metalness={0.3}
        />
      ))}
      <Box
        position={[-1, 0.5, -0.13]}
        size={[0.65, 0.65, 0.95]}
        color={executive ? "#927253" : "#c9cfbf"}
        radius={0.025}
      />
      {[0.36, 0.58].map((height) => (
        <Box
          key={height}
          position={[-1, height, 0.352]}
          size={[0.27, 0.02, 0.025]}
          color="#8a948b"
        />
      ))}
      <Monitor
        position={[double ? -0.55 : -0.15, 0.88, -0.33]}
        wide={creative}
        title={title}
        accent={accent}
      />
      {double && (
        <Monitor
          position={[0.62, 0.88, -0.3]}
          title="RESEARCH NOTES"
          accent={accent}
          rotation={-0.12}
        />
      )}
      <Box
        position={[-0.1, 0.89, 0.3]}
        size={[0.85, 0.035, 0.28]}
        color="#405350"
        radius={0.025}
      />
      <Box
        position={[0.57, 0.89, 0.32]}
        size={[0.13, 0.045, 0.21]}
        color="#647b71"
        radius={0.04}
      />
      <Box
        position={[0.94, 0.88, -0.08]}
        size={[0.43, 0.03, 0.58]}
        color={accent}
        rotation={[0, -0.16, 0]}
      />
      <Box
        position={[0.94, 0.91, -0.08]}
        size={[0.38, 0.013, 0.52]}
        color="#eee8d7"
        rotation={[0, -0.16, 0]}
      />
      <mesh position={[-0.99, 0.99, 0.35]} castShadow>
        <cylinderGeometry args={[0.095, 0.075, 0.24, 24]} />
        <meshStandardMaterial color="#dcd1bd" />
      </mesh>
      <mesh position={[-0.99, 1.12, 0.35]}>
        <cylinderGeometry args={[0.08, 0.08, 0.005, 20]} />
        <meshStandardMaterial color="#564135" />
      </mesh>
      <mesh position={[-1.1, 1.02, 0.35]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.07, 0.02, 8, 16]} />
        <meshStandardMaterial color="#dcd1bd" />
      </mesh>
      <Chair
        position={[-0.55, 0, 1.05]}
        rotation={0.13}
        color={executive ? "#55635a" : "#6f8175"}
      />
      <Plant position={[1.4, 0, -0.82]} scale={0.72} pot="#d1bd9f" />
    </group>
  );
}

export function Shelf({
  position,
  rotation = 0,
}: {
  position: [number, number, number];
  rotation?: number;
}) {
  const palette = ["#b88d73", "#a6b3a3", "#d0c4ad", "#738b91", "#c6a16d"];
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[-0.98, 0.98].map((x) => (
        <Box
          key={x}
          position={[x, 1.13, 0]}
          size={[0.08, 2.25, 0.55]}
          color="#9b846b"
        />
      ))}
      {[0.13, 0.8, 1.47, 2.17].map((y) => (
        <Box
          key={y}
          position={[0, y, 0]}
          size={[2.05, 0.07, 0.55]}
          color="#baa387"
        />
      ))}
      {Array.from({ length: 15 }, (_, i) => (
        <Box
          key={i}
          position={[
            -0.74 + (i % 5) * 0.29,
            0.42 + Math.floor(i / 5) * 0.67,
            0.05,
          ]}
          size={[0.18 + (i % 2) * 0.06, 0.49, 0.36]}
          color={palette[i % palette.length]}
          radius={0.008}
          rotation={[0, 0, i % 4 === 0 ? -0.1 : 0]}
        />
      ))}
    </group>
  );
}
