import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nix — AI Employee Workspace",
  description:
    "Satu ruang untuk mengelola AI Employee, tugas, dan aktivitas kerja.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
