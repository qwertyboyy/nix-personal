import Link from "next/link";
import { Brand } from "./brand";

export function PolicyLayout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="policy-page">
      <Brand />
      <h1>{title}</h1>
      {children}
      <nav aria-label="Tautan kebijakan">
        <Link href="/">Kantor Nix</Link>
        <Link href="/privacy">Privasi</Link>
        <Link href="/data-deletion">Penghapusan data</Link>
      </nav>
    </main>
  );
}
