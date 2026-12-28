"use client";
import { useRef, type RefObject } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { Box, Chair, Plant } from "./furniture";
import { Sign } from "./materials";

/** Owner representation only: no agent, presence claim, or AI call. */
export function ExecutiveOffice({
  name,
  reports,
  enabled,
  onOpen,
  labelPortal,
}: {
  name: string;
  reports: number;
  enabled: boolean;
  onOpen: () => void;
  labelPortal: RefObject<HTMLElement>;
}) {
  const head = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (head.current)
      head.current.rotation.x =
        enabled && reports > 0 ? Math.sin(clock.elapsedTime * 1.8) * 0.045 : 0;
  });
  return (
    <group>
      <group
        onClick={(e) => {
          if (e.delta <= 5) {
            e.stopPropagation();
            onOpen();
          }
        }}
      >
        <Box
          position={[17, 0.025, -1]}
          size={[9, 0.06, 13.6]}
          color="#d4c6ad"
          radius={0.18}
        />
        <Box
          position={[17, 0.075, -1.2]}
          size={[6.4, 0.04, 8.3]}
          color="#5a6b60"
          radius={0.2}
        />
        <Box position={[12.6, 1.5, -2.7]} size={[0.1, 3, 10]} color="#bba278" />
        <Box
          position={[17, 1.15, -7.7]}
          size={[9, 2.3, 0.16]}
          color="#3c5148"
        />
        <Sign
          text="FOUNDER'S OFFICE"
          width={4.7}
          height={0.62}
          position={[17, 1.7, -7.59]}
          color="#e8cf99"
        />
        <Sign
          text="DIRECTION  /  DECISIONS  /  IMPACT"
          width={4.8}
          height={0.3}
          position={[17, 1.08, -7.58]}
          color="#c9d2be"
        />
        <Box
          position={[17, 0.88, -1.7]}
          size={[4.7, 0.18, 1.6]}
          color="#a77d54"
          radius={0.13}
        />
        {[-1.9, 1.9].map((x) => (
          <Box
            key={x}
            position={[17 + x, 0.42, -1.7]}
            size={[0.22, 0.8, 1.3]}
            color="#3d5148"
          />
        ))}
        <Chair position={[17, 0, -3.2]} rotation={Math.PI} color="#283e35" />
        <Box
          position={[17, 1.15, -1.85]}
          size={[1.12, 0.64, 0.07]}
          color="#293f35"
        />
        <Box
          position={[17, 0.99, -2.14]}
          size={[1.12, 0.035, 0.5]}
          color="#cabd9f"
        />
        <Box
          position={[18.5, 0.99, -1.65]}
          size={[0.6, 0.045, 0.8]}
          color="#e9ddbd"
        />
        <Sign
          text="CEO"
          width={0.68}
          height={0.2}
          position={[15.7, 1.07, -0.84]}
          color="#f0d8a0"
        />
        <Plant position={[20.6, 0, -6.7]} scale={1.1} pot="#9e805a" />
        <Plant position={[20.6, 0, 4.5]} scale={0.8} pot="#9e805a" />
        {[14.2, 19.8].map((x) => (
          <Chair key={x} position={[x, 0, 1.3]} color="#b49a70" />
        ))}
      </group>
      <group position={[17, -0.04, -3.2]}>
        <Box
          position={[0, 1.02, 0]}
          size={[0.51, 0.59, 0.32]}
          color="#283e35"
          radius={0.12}
        />
        <Box
          position={[0, 1.2, 0.18]}
          size={[0.16, 0.26, 0.025]}
          color="#f1e7cf"
        />
        <Box
          position={[0, 1.15, 0.2]}
          size={[0.045, 0.24, 0.02]}
          color="#c8a86b"
        />
        <group ref={head} position={[0, 1.58, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.265, 16, 12]} />
            <meshStandardMaterial color="#c99370" />
          </mesh>
          <mesh position={[0, 0.045, -0.02]}>
            <sphereGeometry
              args={[0.272, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2]}
            />
            <meshStandardMaterial color="#342f2b" />
          </mesh>
          {[-0.09, 0.09].map((x) => (
            <mesh key={x} position={[x, 0.015, 0.25]}>
              <torusGeometry args={[0.064, 0.012, 5, 14]} />
              <meshStandardMaterial color="#cfb579" />
            </mesh>
          ))}
        </group>
        {[-1, 1].map((s) => (
          <group key={s}>
            <Box
              position={[s * 0.13, 0.64, 0.18]}
              size={[0.2, 0.19, 0.44]}
              color="#283e35"
              radius={0.07}
            />
            <Box
              position={[s * 0.13, 0.38, 0.37]}
              size={[0.17, 0.46, 0.17]}
              color="#283e35"
              radius={0.06}
            />
            <Box
              position={[s * 0.31, 1.02, 0.15]}
              size={[0.16, 0.18, 0.5]}
              color="#283e35"
              radius={0.06}
            />
          </group>
        ))}
      </group>
      <Html
        portal={labelPortal}
        position={[17, 2.35, -3.2]}
        center
        zIndexRange={[13, 2]}
      >
        <button
          className="ceo-nameplate"
          aria-label="Buka ruang CEO"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
        >
          <span>★ {name}</span>
          <strong>Pimpinan / CEO</strong>
          <small>
            {reports ? `${reports} laporan untuk ditinjau` : "Ruang keputusan"}
          </small>
        </button>
      </Html>
    </group>
  );
}
