"use client";
import { useEffect, useMemo } from "react";
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

export function useSignTexture(
  text: string,
  color = "#293e3c",
  background = "",
) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 256;
    const context = canvas.getContext("2d")!;
    if (background) {
      context.fillStyle = background;
      context.fillRect(0, 0, 1024, 256);
    }
    context.fillStyle = color;
    context.font = "600 78px Arial";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, 512, 128, 980);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, [text, color, background]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export function Sign({
  text,
  color,
  background,
  width = 2.5,
  height = 0.5,
  position,
  rotation,
}: {
  text: string;
  color?: string;
  background?: string;
  width?: number;
  height?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const texture = useSignTexture(text, color, background);
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial
        map={texture}
        transparent={!background}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

export function useFloorTexture() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 1024;
    const context = canvas.getContext("2d")!;
    const colors = [
      "#d2c2aa",
      "#d5c5ae",
      "#d8c9b3",
      "#d0c0a8",
      "#d7c6ad",
      "#cfbea5",
      "#d6c6b0",
      "#d4c3aa",
    ];
    for (let row = 0; row < 8; row++) {
      context.fillStyle = colors[row];
      context.fillRect(0, row * 128, 1024, 127);
      context.fillStyle = "#b4a18b";
      context.fillRect(0, row * 128, 1024, 1);
      context.fillRect((row * 193) % 1024, row * 128, 1, 128);
      for (let i = 0; i < 12; i++) {
        context.strokeStyle = i % 2 ? "#a9927210" : "#eee1ca19";
        context.beginPath();
        context.moveTo(0, row * 128 + i * 11);
        context.bezierCurveTo(
          240,
          row * 128 + i * 11 + 9,
          600,
          row * 128 + i * 11 - 8,
          1024,
          row * 128 + i * 11,
        );
        context.stroke();
      }
    }
    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    result.wrapS = result.wrapT = RepeatWrapping;
    result.repeat.set(3, 3);
    result.anisotropy = 8;
    return result;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
