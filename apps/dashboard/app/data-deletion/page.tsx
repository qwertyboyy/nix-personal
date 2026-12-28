import { threadsPrivacyContact } from "@nix/shared";
import { PolicyLayout } from "../../components/policy-layout";

export const metadata = { title: "Penghapusan data — Nix Workspace" };

export default function DataDeletionPage() {
  return (
    <PolicyLayout title="Penghapusan data Threads">
      <p>
        Pemilik akun dapat menghapus koneksi dan token Threads dari Nix tanpa
        menghapus akun Threads atau akun login Nix.
      </p>
      <ol>
        <li>Masuk ke Nix Workspace.</li>
        <li>Klik employee Lead Researcher dan buka bagian Threads.</li>
        <li>
          Klik “Hapus koneksi &amp; data Threads”. Setelah berhasil, koneksi dan
          token serta metadata publikasi di database aktif dihapus. Konfirmasi
          penghapusan pada panel sebelum melanjutkan.
        </li>
        <li>
          Buka pengaturan Threads → Website permissions dan cabut akses aplikasi
          Nix untuk menghentikan otorisasi di Meta juga. Nama menu dapat berbeda
          menurut versi Threads.
        </li>
      </ol>
      <p>
        Jika Meta mengirim callback penghapusan atau pencabutan dengan signature
        yang valid, Nix menghapus koneksi yang sesuai dan menyediakan tautan
        status penghapusan. Kode status berlaku 30 hari dan tidak menampilkan
        identitas akun.
      </p>
      <p>
        Posting yang sudah terbit di Threads tidak dihapus oleh tindakan ini.
        Kelola posting melalui Threads. Instruksi, hasil teks, dan riwayat tugas
        tetap ada sebagai data workspace Nix; hubungi pengelola untuk permintaan
        penghapusan data workspace.
      </p>
      <p>
        Hasil pencarian tidak disimpan oleh fitur Threads versi ini. Tutup panel
        atau muat ulang halaman untuk membersihkan tampilan hasil di browser.
      </p>
      <p>
        Jika tidak bisa masuk, kirim permintaan ke{" "}
        <a href={`mailto:${threadsPrivacyContact}`}>{threadsPrivacyContact}</a>{" "}
        dengan username Threads dan nama aplikasi. Jangan kirim password, App
        Secret, atau token. Pengelola perlu memverifikasi kepemilikan akun
        sebelum menangani permintaan manual.
      </p>
      <p>
        Penghapusan pada database aktif tidak menghapus backup lama secara
        otomatis. Cantumkan permintaan penanganan backup dalam email jika
        diperlukan. Lihat <a href="/privacy">kebijakan privasi</a> untuk rincian
        data dan penyimpanan.
      </p>
    </PolicyLayout>
  );
}
