import { threadsPrivacyContact } from "@nix/shared";
import { PolicyLayout } from "../../components/policy-layout";

export const metadata = { title: "Privasi — Nix Workspace" };

export default function PrivacyPage() {
  return (
    <PolicyLayout title="Kebijakan privasi Nix Workspace">
      <p>
        Diperbarui 9 November 2026. Nix Workspace adalah aplikasi pribadi yang
        dikelola pemilik workspace untuk mengelola pekerjaan AI dan meninjau
        konten Threads melalui API resmi Meta.
      </p>
      <p>
        Jika pemilik memilih Posting langsung pada tugas Content Creator, Nix
        menyimpan otorisasi tugas, akun tujuan, teks yang dihasilkan, status
        container, ID posting, dan tautan publikasi untuk melacak pengiriman dan
        mencegah pengiriman ulang yang tidak pasti.
      </p>
      <h2>Data yang digunakan</h2>
      <p>
        Untuk login Nix, aplikasi menyimpan nama, email, hash password, serta
        sesi. Saat pemilik menghubungkan Threads, backend memverifikasi ID akun,
        username, izin yang diberikan, dan masa berlaku token. Token Threads
        disimpan terenkripsi di database SQLite pada server pemilik.
      </p>
      <p>
        Pencarian mengambil teks posting, username, waktu posting, ID posting,
        dan tautan sumber sesuai akses yang diberikan Meta. Hasil dikirim ke
        browser pemilik yang sudah login dan tidak disimpan sebagai lead, profil
        prospek, atau arsip pencarian oleh fitur Threads versi ini.
      </p>
      <h2>Tujuan dan pembagian data</h2>
      <p>
        Data digunakan untuk menghubungkan akun, menampilkan posting, dan
        meninjau konten yang relevan secara manual. Permintaan otorisasi dan API
        dikirim ke Meta. Hosting aplikasi menggunakan server pemilik dan akses
        melalui Cloudflare; layanan tersebut dapat memproses metadata koneksi
        sesuai layanannya.
      </p>
      <p>
        Fitur Threads versi ini tidak meneruskan token atau hasil pencarian ke
        OpenClaw, penyedia AI, maupun Telegram, dan tidak mengirim pesan atau
        komentar ke pengguna Threads. Data Threads tidak dijual oleh aplikasi
        ini.
      </p>
      <p>
        Instruksi penulisan dari pemilik diproses melalui OpenClaw dan penyedia
        AI yang dikonfigurasi pemilik. Pada tugas yang diotorisasi untuk posting
        langsung, backend mengirim teks hasil ke Meta untuk diterbitkan pada
        akun yang dipilih, tanpa approval tambahan. Token tidak diberikan kepada
        AI; hasil pencarian Threads tidak otomatis dipakai sebagai bahan
        penulisan.
      </p>
      <h2>Penyimpanan, keamanan, dan penghapusan</h2>
      <p>
        Koneksi disimpan sampai pemilik menghapusnya atau Meta mengirim
        permintaan pencabutan/penghapusan yang valid. State login sekali pakai
        berlaku 10 menit. Bukti penghapusan berlaku 30 hari dan berisi kode acak
        serta penanda akun berupa HMAC untuk menolak callback login lama; tidak
        memuat token, username, atau ID akun asli. Pembersihan record
        kedaluwarsa berjalan setiap jam ketika integrasi aktif.
      </p>
      <p>
        Token dienkripsi dengan AES-256-GCM menggunakan kunci di environment
        backend. Respons sensitif tidak di-cache dan kode OAuth tidak dimasukkan
        ke log request aplikasi. Metadata operasional dapat tersimpan di log
        server; aksesnya dibatasi oleh pengelola server.
      </p>
      <p>
        Penghapusan melalui aplikasi menghapus koneksi, token dan metadata
        publikasi Threads dari database aktif. Instruksi, hasil teks, dan
        riwayat tugas Nix tetap menjadi data tugas workspace. Posting yang sudah
        terbit perlu dikelola melalui Threads; tombol hapus koneksi tidak
        menghapusnya. Salinan backup yang telah dibuat pengelola tidak otomatis
        terhapus oleh tombol ini; hubungi pengelola untuk penanganan backup.
        Jika backup dipulihkan, pengelola wajib menerapkan ulang permintaan
        penghapusan sebelum mengaktifkan integrasi.
      </p>
      <h2>Hak dan kontak</h2>
      <p>
        Anda dapat mencabut akses melalui Website permissions di Threads dan
        meminta penghapusan melalui{" "}
        <a href="/data-deletion">petunjuk penghapusan data</a>. Kontak
        pengelola:{" "}
        <a href={`mailto:${threadsPrivacyContact}`}>{threadsPrivacyContact}</a>.
      </p>
    </PolicyLayout>
  );
}
