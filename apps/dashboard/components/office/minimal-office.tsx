"use client";
import { useState, type RefObject } from "react";
import { Html } from "@react-three/drei";
import { Box, Plant } from "./furniture";
import { Sign } from "./materials";
import { meetingSeats, type OfficeRole } from "./layout";

function Chair({
  position,
  rotation = 0,
}: {
  position: [number, number, number];
  rotation?: number;
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Box
        position={[0, 0.48, 0]}
        size={[0.7, 0.14, 0.65]}
        color="#657e74"
        radius={0.12}
      />
      <Box
        position={[0, 0.86, 0.27]}
        size={[0.7, 0.7, 0.12]}
        color="#657e74"
        radius={0.12}
      />
      <Box position={[0, 0.23, 0]} size={[0.1, 0.42, 0.1]} color="#40564d" />
      <Box
        position={[0, 0.06, 0]}
        size={[0.65, 0.08, 0.55]}
        color="#40564d"
        radius={0.08}
      />
      {[-0.4, 0.4].map((x) => (
        <Box
          key={x}
          position={[x, 0.7, 0]}
          size={[0.06, 0.08, 0.45]}
          color="#40564d"
        />
      ))}
    </group>
  );
}

function Station({
  role,
  working,
  selected,
  onSelect,
}: {
  role: OfficeRole;
  working: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <group
      position={role.position}
      onClick={(e) => {
        if (e.delta > 5) return;
        e.stopPropagation();
        onSelect(role.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "";
      }}
    >
      <Box
        position={[0, 0.015, 0.35]}
        size={[4.05, 0.04, 3.8]}
        radius={0.22}
        color={selected || hovered ? "#bfd1c3" : "#dadfd2"}
      />
      <Box
        position={[0, 0.84, 0]}
        size={[2.8, 0.13, 1.25]}
        color="#efdfc7"
        radius={0.1}
      />
      {[-1.06, 1.06].map((x) => (
        <Box
          key={x}
          position={[x, 0.42, 0]}
          size={[0.09, 0.8, 0.9]}
          color="#6c8276"
        />
      ))}
      <Box
        position={[0, 1.32, -0.3]}
        size={[1.15, 0.72, 0.1]}
        color="#263e34"
        radius={0.06}
      />
      <Box
        position={[0, 1.32, -0.235]}
        size={[1.02, 0.59, 0.025]}
        color={working ? "#263c41" : "#8eaaa0"}
        radius={0.035}
      />
      {[0, 1, 2, 3].map((i) => (
        <Box
          key={i}
          position={[-0.1 + (i % 2) * 0.12, 1.48 - i * 0.1, -0.215]}
          size={[0.6 - i * 0.08, 0.025, 0.009]}
          color={working ? role.color : "#b4c7bc"}
          radius={0}
        />
      ))}
      <Box position={[0, 1, -0.28]} size={[0.08, 0.35, 0.09]} color="#52695c" />
      <Box
        position={[0, 0.93, 0.2]}
        size={[0.76, 0.035, 0.28]}
        color="#fcfaf0"
        radius={0.035}
      />
      <Box
        position={[0.58, 0.93, 0.2]}
        size={[0.12, 0.045, 0.19]}
        color="#fcfaf0"
        radius={0.045}
      />
      <Chair position={[0, 0, 1]} />
      <mesh position={[0.98, 1, -0.25]} castShadow>
        <cylinderGeometry args={[0.1, 0.08, 0.19, 12]} />
        <meshStandardMaterial color="#c99268" roughness={0.9} />
      </mesh>
      <Box
        position={[0, 0.93, -0.58]}
        size={[2.5, 0.025, 0.035]}
        color={role.color}
      />
      <Sign
        text={role.shortName.toUpperCase()}
        width={1.5}
        height={0.24}
        position={[-0.2, 0.93, -0.5]}
        color="#52695c"
      />
    </group>
  );
}

export function MeetingRoom({
  active,
  onOpen,
  labelPortal,
}: {
  active: boolean;
  onOpen: () => void;
  labelPortal: RefObject<HTMLElement>;
}) {
  return (
    <group>
      <Box
        position={[7, 0.02, -1]}
        size={[8.4, 0.05, 13.6]}
        color="#d2dcce"
        radius={0.2}
      />
      <Box
        position={[7, 0.07, -1]}
        size={[5.8, 0.04, 8.6]}
        color={active ? "#b5c7b6" : "#c6d1c0"}
        radius={0.2}
      />
      <Box
        position={[2.8, 0.045, -1]}
        size={[0.07, 0.09, 13.6]}
        color="#677f70"
      />
      <Box
        position={[2.8, 2.9, -1]}
        size={[0.07, 0.07, 13.6]}
        color="#677f70"
      />
      {[-7.7, -3.4, 1].map((z) => (
        <group key={z}>
          <Box
            position={[2.8, 1.5, z + 1.7]}
            size={[0.07, 2.9, 0.05]}
            color="#677f70"
          />
          <mesh position={[2.8, 1.5, z]}>
            <boxGeometry args={[0.025, 2.8, 3.25]} />
            <meshStandardMaterial
              color="#cce7e0"
              transparent
              opacity={0.1}
              roughness={0.2}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
      <Box
        position={[7, 0.87, -1]}
        size={[2.85, 0.16, 6.5]}
        color="#cda67b"
        radius={0.2}
      />
      {[-3, 1].map((z) => (
        <Box
          key={z}
          position={[7, 0.43, z]}
          size={[1.6, 0.8, 0.3]}
          color="#708476"
        />
      ))}
      {meetingSeats.map((seat, i) => (
        <Chair
          key={i}
          position={[seat.position[0], 0, seat.position[2]]}
          rotation={seat.rotation - Math.PI}
        />
      ))}
      <Box
        position={[7, 1.7, -7.5]}
        size={[4.5, 1.7, 0.1]}
        color="#304c42"
        radius={0.08}
      />
      <Sign
        text="THE COMMON ROOM"
        width={3.9}
        height={0.5}
        position={[7, 2.05, -7.42]}
        color="#f0efe0"
      />
      <Sign
        text={active ? "BRIEFING IN PROGRESS" : "A PLACE TO THINK TOGETHER"}
        width={3.7}
        height={0.32}
        position={[7, 1.5, -7.42]}
        color={active ? "#a8d7b2" : "#b7cdc0"}
      />
      {[-2.5, -0.5, 1.5].map((z) => (
        <Box
          key={z}
          position={[7, 0.98, z]}
          size={[0.55, 0.03, 0.7]}
          color="#f5f0de"
          rotation={[0, z * 0.08, 0]}
        />
      ))}
      <Html
        position={[7, 0.3, 5.8]}
        center
        zIndexRange={[10, 0]}
        portal={labelPortal}
        style={{ pointerEvents: "auto" }}
      >
        <button
          className={`room-nameplate ${active ? "is-live" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          aria-label="Buka ruang rapat"
        >
          <span className="room-dot" />
          Ruang rapat{" "}
          <small>{active ? "Briefing berlangsung" : "Siapkan agenda"}</small>
        </button>
      </Html>
      <Plant position={[10.4, 0, -6.8]} scale={0.9} />
      <Plant position={[10.4, 0, 4.8]} scale={0.75} />
    </group>
  );
}

export function MinimalOffice({
  stations,
  workingIds,
  selectedId,
  meetingActive,
  onSelect,
  onMeeting,
  labelPortal,
}: {
  stations: OfficeRole[];
  workingIds: string[];
  selectedId: string | null;
  meetingActive: boolean;
  onSelect: (id: string) => void;
  onMeeting: () => void;
  labelPortal: RefObject<HTMLElement>;
}) {
  const extraDepth = Math.max(0, ...stations.map((s) => s.position[2] - 5));
  return (
    <group>
      <Box
        position={[5, -0.25, extraDepth / 2]}
        size={[36, 0.45, 20 + extraDepth]}
        color="#e8e2d5"
        radius={0.22}
      />
      <Box
        position={[5, -0.012, extraDepth / 2]}
        size={[35.7, 0.03, 19.7 + extraDepth]}
        color="#eeeadd"
        radius={0.15}
      />
      <Box
        position={[0.5, 1.05, -9.1]}
        size={[25.8, 2.15, 0.16]}
        color="#b8c9be"
      />
      <Box
        position={[-12.35, 0.6, 0]}
        size={[0.16, 1.25, 18.2]}
        color="#d8dfd2"
      />
      {[-9, -4.4, 0.2, 7].map((x) => (
        <group key={x}>
          <Box
            position={[x, 1.26, -8.98]}
            size={[3.6, 1.2, 0.045]}
            color="#e6eee3"
          />
          <Box
            position={[x, 1.26, -8.93]}
            size={[0.045, 1.2, 0.035]}
            color="#a5baaa"
          />
        </group>
      ))}
      <Sign
        text="nix.  /  WORK, WITH INTENTION"
        width={4.6}
        height={0.55}
        position={[-4.5, 1.5, -8.9]}
        color="#405d4d"
      />
      <Plant position={[-11.4, 0, -7.9]} scale={0.8} pot="#c99f7a" />
      <Plant position={[1.5, 0, -7.9]} scale={0.8} pot="#c99f7a" />
      {stations.map((role) => (
        <Station
          key={role.id}
          role={role}
          working={workingIds.includes(role.id)}
          selected={role.id === selectedId}
          onSelect={onSelect}
        />
      ))}
      <MeetingRoom
        active={meetingActive}
        onOpen={onMeeting}
        labelPortal={labelPortal}
      />
      {stations.length <= 7 && (
        <group position={[-2.1, 0, 6.4]}>
          <Box
            position={[0, 0.45, 0]}
            size={[3.1, 0.55, 1.1]}
            color="#859887"
            radius={0.2}
          />
          <Box
            position={[0, 0.93, 0.42]}
            size={[3.1, 0.9, 0.25]}
            color="#859887"
            radius={0.13}
          />
          <Box
            position={[0, 0.33, -1.5]}
            size={[1.7, 0.14, 0.9]}
            color="#c7ab88"
            radius={0.12}
          />
          <Plant position={[2.2, 0, 0]} scale={0.8} />
        </group>
      )}
      <mesh
        position={[0, -0.49, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#d7dfd6" roughness={1} />
      </mesh>
    </group>
  );
}
