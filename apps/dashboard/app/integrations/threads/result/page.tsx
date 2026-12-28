import Link from "next/link";
import { isThreadsOAuthFailureCode, threadsOAuthFailures } from "@nix/shared";
import { PolicyLayout } from "../../../../components/policy-layout";

export const metadata = {
  title: "Koneksi Threads — Nix Workspace",
  robots: { index: false, follow: false },
};

export default async function ThreadsResultPage({
  searchParams,
}: {
  searchParams: Promise<{ outcome?: string; reason?: string }>;
}) {
  const { outcome, reason } = await searchParams;
  const failure = isThreadsOAuthFailureCode(reason) ? reason : "UNKNOWN";
  return (
    <PolicyLayout
      title={
        outcome === "connected"
          ? "Akun Threads terhubung"
          : outcome === "cancelled"
            ? "Login Threads dibatalkan"
            : "Login Threads belum selesai"
      }
    >
      <p>
        {outcome === "connected"
          ? "Backend selesai memverifikasi akun dan menyimpan token terenkripsi. Kembali ke Lead Researcher untuk membaca posting; izin pencarian publik tetap mengikuti persetujuan Meta."
          : outcome === "cancelled"
            ? "Persetujuan akses dibatalkan. Mulai lagi dari Lead Researcher jika ingin menghubungkan akun."
            : threadsOAuthFailures[failure]}
      </p>
      {outcome !== "connected" && outcome !== "cancelled" && (
        <p role="status">
          Kode diagnosis: <code>{failure}</code>. Kode ini aman dibagikan;
          jangan kirim token, App Secret, atau URL callback lengkap.
        </p>
      )}
      <p>
        Halaman ini menjelaskan hasil percobaan login terbaru. Periksa koneksi
        yang tersimpan lewat Cek status koneksi di panel Threads setelah login
        ke Nix.
      </p>
      <Link className="button primary" href="/#threads">
        Kembali ke Lead Researcher
      </Link>
    </PolicyLayout>
  );
}
