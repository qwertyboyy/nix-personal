import type { Metadata } from "next";
import { PublicOffice } from "../../features/public-office";
import "./public-office.css";

export const metadata: Metadata = {
  title: "Nix — Jelajahi kantor AI",
  description:
    "Jelajahi demo visual kantor AI Nix: ruang kerja, ruang rapat, dan ruang CEO dalam satu pengalaman 3D interaktif.",
};

export default function PublicOfficePage() {
  return <PublicOffice />;
}
