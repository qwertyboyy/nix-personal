"use client";
import { Box, Chair, Desk, Laptop, Plant, Shelf } from "./furniture";
import { Sign, useFloorTexture } from "./materials";
import { officeRoles } from "./layout";

function Glass({
  position,
  size,
}: {
  position: [number, number, number];
  size: [number, number, number];
}) {
  return (
    <group position={position}>
      <mesh castShadow={false}>
        <boxGeometry args={size} />
        <meshPhysicalMaterial
          color="#b1d3d0"
          transparent
          opacity={0.14}
          roughness={0.12}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>
      <Box
        position={[0, -size[1] / 2, 0]}
        size={[size[0] + 0.03, 0.035, size[2] + 0.03]}
        color="#647e78"
        metalness={0.4}
      />
      <Box
        position={[0, size[1] / 2, 0]}
        size={[size[0] + 0.03, 0.035, size[2] + 0.03]}
        color="#647e78"
        metalness={0.4}
      />
    </group>
  );
}

function MeetingRoom() {
  return (
    <group position={[6.7, 0, 2.1]}>
      <Box
        position={[0, 0.02, 0]}
        size={[5.8, 0.04, 4.4]}
        color="#b1bdb3"
        radius={0.06}
      />
      <Glass position={[0, 1.55, -2.2]} size={[5.8, 3.1, 0.035]} />
      <Glass position={[2.9, 1.55, 0]} size={[0.035, 3.1, 4.4]} />
      {[-2.9, 0, 2.9].map((x) => (
        <Box
          key={x}
          position={[x, 1.55, -2.2]}
          size={[0.045, 3.1, 0.06]}
          color="#647e78"
          metalness={0.4}
        />
      ))}
      <Box
        position={[2.9, 1.55, 2.2]}
        size={[0.05, 3.1, 0.05]}
        color="#647e78"
        metalness={0.4}
      />
      <Box
        position={[0, 0.81, 0]}
        size={[3.7, 0.12, 1.8]}
        color="#b69c7e"
        radius={0.3}
      />
      {[-1.1, 1.1].map((x) => (
        <Box
          key={x}
          position={[x, 0.4, 0]}
          size={[0.14, 0.8, 1.1]}
          color="#829187"
        />
      ))}
      {[-1.05, 1.05].map((x) => (
        <group key={x}>
          <Chair position={[x, 0, 1.27]} color="#718780" />
          <Chair position={[x, 0, -1.27]} rotation={Math.PI} color="#718780" />
        </group>
      ))}
      <Laptop position={[-0.85, 0.9, 0.1]} rotation={0.1} />
      <Laptop position={[0.85, 0.9, -0.1]} rotation={Math.PI} />
      <mesh position={[0, 2.8, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.15, 0.035, 10, 64]} />
        <meshStandardMaterial
          color="#d1b18a"
          emissive="#f6d8a5"
          emissiveIntensity={0.4}
          metalness={0.5}
        />
      </mesh>
      {[
        [-1.1, 0, -1.7],
        [2.35, 0, 1.6],
      ].map((position, i) => (
        <Plant
          key={i}
          position={position as [number, number, number]}
          scale={0.75}
        />
      ))}
      <Sign
        text="MEETING ROOM"
        width={2.9}
        height={0.45}
        position={[0, 0.06, 1.95]}
        rotation={[-Math.PI / 2, 0, 0]}
        color="#586d67"
      />
    </group>
  );
}

function Lounge() {
  return (
    <group position={[-5.9, 0, 6]}>
      <Box
        position={[0, 0.025, 0]}
        size={[6, 0.045, 2.8]}
        color="#c8c2ae"
        radius={0.28}
      />
      <group position={[-1.45, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <Box
          position={[0, 0.31, 0]}
          size={[2.6, 0.42, 0.85]}
          color="#7f9690"
          radius={0.14}
        />
        <Box
          position={[0, 0.8, 0.37]}
          size={[2.7, 0.73, 0.23]}
          color="#8ba19a"
          radius={0.1}
        />
        {[-0.85, 0, 0.85].map((x) => (
          <Box
            key={x}
            position={[x, 0.57, -0.02]}
            size={[0.8, 0.12, 0.73]}
            color="#9bada4"
            radius={0.06}
          />
        ))}
        {[-1.3, 1.3].map((x) => (
          <Box
            key={x}
            position={[x, 0.59, -0.03]}
            size={[0.19, 0.62, 0.92]}
            color="#7f9690"
            radius={0.07}
          />
        ))}
        {[-0.9, 0.9].map((x) => (
          <Box
            key={x}
            position={[x, 0.08, 0]}
            size={[0.1, 0.14, 0.55]}
            color="#6d6c5b"
          />
        ))}
      </group>
      <mesh position={[0.45, 0.46, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.8, 0.8, 0.09, 48]} />
        <meshStandardMaterial color="#a58d70" roughness={0.6} />
      </mesh>
      <mesh position={[0.45, 0.23, 0]}>
        <cylinderGeometry args={[0.35, 0.4, 0.43, 32]} />
        <meshStandardMaterial color="#b5a28a" />
      </mesh>
      <Box
        position={[0.4, 0.52, 0]}
        size={[0.42, 0.035, 0.58]}
        color="#d3bd9c"
        rotation={[0, 0.25, 0]}
      />
      <Plant position={[2.25, 0, -0.7]} scale={1.05} pot="#b9997d" />
    </group>
  );
}

export function OfficeEnvironment() {
  const floor = useFloorTexture();
  return (
    <group>
      <Box
        position={[0, -0.32, 0]}
        size={[22.6, 0.6, 17.6]}
        color="#e4ddcf"
        radius={0.14}
      />
      <mesh
        position={[0, -0.009, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[22.2, 17.2]} />
        <meshStandardMaterial map={floor} roughness={0.75} />
      </mesh>
      <Box
        position={[0, 1.75, -8.55]}
        size={[22.5, 3.6, 0.18]}
        color="#d9dfd5"
        radius={0.02}
      />
      <Box
        position={[-11.15, 1.4, -2]}
        size={[0.18, 2.9, 13.3]}
        color="#e5e4d8"
        radius={0.02}
      />
      {Array.from({ length: 10 }, (_, i) => (
        <group key={i} position={[-9.65 + i * 2.14, 0, -8.4]}>
          <mesh position={[0, 2.05, 0.04]}>
            <boxGeometry args={[1.98, 2.35, 0.06]} />
            <meshStandardMaterial
              color="#b8d1cc"
              roughness={0.2}
              metalness={0.12}
            />
          </mesh>
          <Box
            position={[-1.06, 2.02, 0.13]}
            size={[0.055, 2.65, 0.08]}
            color="#f2efe6"
          />
          <Box
            position={[0, 3.3, 0.1]}
            size={[2.14, 0.07, 0.15]}
            color="#f4f0e7"
          />
          <Box
            position={[0, 0.83, 0.18]}
            size={[2.14, 0.11, 0.3]}
            color="#f1ece0"
          />
          <Box
            position={[0, 2, 0.1]}
            size={[2.14, 0.04, 0.08]}
            color="#e6ebe1"
          />
        </group>
      ))}
      <Box
        position={[-11.01, 2.84, -2]}
        size={[0.06, 0.06, 13.2]}
        color="#d8c2a3"
        metalness={0.3}
      />
      <Box
        position={[0, 0.1, -8.34]}
        size={[22.15, 0.13, 0.12]}
        color="#f0eadc"
      />
      <Sign
        text="NIX  /  THE OFFICE"
        width={4.1}
        height={0.65}
        position={[-7.1, 2.6, -8.24]}
        color="#536b60"
      />
      {officeRoles.map((role, index) => (
        <group position={role.position} key={role.id}>
          <Box
            position={[0, 0.015, 0.35]}
            size={[4.65, 0.025, 4.18]}
            color={
              ["#c7bbaa", "#b9c7b7", "#becbd0", "#cbc2ca", "#c5c8ad"][index]
            }
            radius={0.14}
          />
          <Sign
            text={role.department.toUpperCase()}
            width={3.5}
            height={0.45}
            position={[-0.07, 0.045, -1.37]}
            rotation={[-Math.PI / 2, 0, 0]}
            color="#566d66"
          />
          <Desk
            position={[0, 0.035, 0]}
            accent={role.color}
            executive={index === 0}
            title={
              index === 0
                ? "NIX  /  PERSONAL OFFICE"
                : `${role.department.toUpperCase()} STUDIO`
            }
            double={index === 1 || index === 4}
            creative={index === 3}
          />
        </group>
      ))}
      <Glass position={[-4.55, 1.4, -4.1]} size={[0.035, 2.8, 4.9]} />
      <Box
        position={[-4.55, 1.4, -6.55]}
        size={[0.055, 2.8, 0.055]}
        color="#758a7d"
      />
      <Box
        position={[-4.55, 1.4, -1.65]}
        size={[0.055, 2.8, 0.055]}
        color="#758a7d"
      />
      <Shelf position={[-9.9, 0, -6.2]} />
      <Shelf position={[8.2, 0, -6.9]} />
      <Plant position={[-9.8, 0, -1.5]} scale={1.3} />
      <Plant position={[1.1, 0, -6.5]} scale={1.2} />
      <Plant position={[9.7, 0, -5.1]} scale={1.4} />
      <Plant position={[-9.7, 0, 5.5]} scale={1.1} />
      <MeetingRoom />
      <Lounge />
      <group position={[5.6, 0, 6.8]}>
        <Box
          position={[0, 0.6, 0]}
          size={[4, 1.2, 1.15]}
          color="#bda789"
          radius={0.1}
        />
        <Box
          position={[0, 1.22, 0]}
          size={[4.15, 0.09, 1.25]}
          color="#e9e2d4"
          radius={0.05}
        />
        <Box
          position={[0, 0.65, 0.59]}
          size={[3.35, 0.72, 0.04]}
          color="#b89b75"
          radius={0.025}
        />
        <Sign
          text="nix."
          width={1.2}
          height={0.45}
          position={[0, 0.68, 0.62]}
          color="#faf2dd"
        />
        <Laptop position={[0.8, 1.3, -0.08]} rotation={Math.PI} />
        <Plant position={[-1.55, 1.28, 0]} scale={0.35} pot="#c8c2b1" />
      </group>
      <Plant position={[9.6, 0, 6.7]} scale={1.25} />
      <Sign
        text="A LITTLE INTELLIGENCE. A LOT OF POSSIBILITY."
        width={6.2}
        height={0.4}
        position={[0, -0.22, 8.82]}
        color="#8c8b7d"
      />
      <mesh
        position={[0, -0.65, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#cbd3cb" roughness={1} />
      </mesh>
    </group>
  );
}
