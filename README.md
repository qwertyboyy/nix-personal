# Nix — AI Employee Workspace

Workspace pengembangan Nix: dashboard kantor 3D dan pengelolaan AI Employee yang menggunakan instalasi OpenClaw serta bot Telegram yang sudah ada di NIFSERVER.

## Dokumentasi proyek

- [Demo publik `/public`](docs/PUBLIC-OFFICE.md): tampilan kantor 3D dan tiga simulasi visual tanpa login, akses API privat atau panggilan AI.

- Kantor interaktif kini mencakup ruang CEO, gestur kerja/briefing dan antrean hasil yang ditinjau pemilik. Animasi berjalan di browser tanpa panggilan AI tambahan. [Perilaku dan verifikasi](docs/OFFICE-STUDIO.md#pimpinan-gestur-dan-laporan-hasil), [update server existing](docs/UPDATE-OFFICE-STUDIO.md).

- [Setup Threads](docs/THREADS-SETUP.md) dan [paket App Review](docs/THREADS-APP-REVIEW.md): OAuth, pencarian baca, penghapusan data, serta langkah pengajuan Meta. Pengguna mengonfirmasi koneksi token manual berhasil pada 9 November 2026; Advanced Access belum diverifikasi.

- [PRD v1.2](PRD.md): kebutuhan produk dan kriteria keberhasilan.
- [AGENTS.md](AGENTS.md): aturan kerja, batas infrastruktur, dan prioritas pengembangan.
- [Konteks proyek](docs/PROJECT-CONTEXT.md): rangkuman kebutuhan, arah implementasi awal, dan pekerjaan yang belum diverifikasi.
- [Konsep interaksi kantor](docs/INTERACTION-CONCEPT.md): arahan terbaru pengguna tentang kantor 3D, panel employee, dan pekerjaan otomatis.
- [Brief visual 3D](docs/3D-OFFICE-BRIEF.md) dan [aset 3D](docs/3D-ASSETS.md): ketentuan pengguna, sumber, lisensi, dan pipeline avatar.
- [Integrasi OpenClaw](docs/OPENCLAW-INTEGRATION.md): konfigurasi server dan agent berdasarkan output CLI yang diberikan pengguna.
- [Arsitektur](docs/ARCHITECTURE.md): struktur aplikasi dan autentikasi.
- [Database](docs/DATABASE.md): schema, migrasi, seed, dan backup.
- [Deployment](docs/DEPLOYMENT.md): persiapan NIFSERVER dan batas deployment saat ini.
- [Integrasi Telegram](docs/TELEGRAM-INTEGRATION.md): channel yang dipakai dan pekerjaan integrasi berikutnya.
- [Status implementasi](docs/IMPLEMENTATION-STATUS.md): fitur tersedia, batas, dan hasil pemeriksaan.

## Status saat ini

Kantor default kini lebih ringkas: lima meja, avatar manusia sederhana, meja/orang dapat diklik, dan gerak visual ringan termasuk sapaan saat dipilih. Ada jeda gerakan dan dukungan reduced-motion; status tetap dari data tugas. Model GLB lama tidak diunduh oleh tampilan default. [Detail](docs/3D-ASSETS.md).

Content Creator kini memiliki opsi **Posting langsung ke @akun → Buat & posting** untuk satu posting teks tanpa approval draf tambahan. Memerlukan token dengan `threads_content_publish`, automation aktif, dan update server/migrasi baru. Outbox mencegah retry publish yang hasilnya tidak pasti. Belum diuji publikasi nyata. [Cara aktivasi dan penggunaan](docs/THREADS-PUBLISHING.md).

Threads: koneksi token resmi dari User Token Generator dapat disimpan lewat CLI tersamarkan dengan backup database dan verifikasi API (`npm run threads:token`, atau bundle `npm run threads:token:package` pada [panduan](docs/THREADS-SETUP.md)). Pengguna sudah mengonfirmasi koneksi manual, pembacaan, dan pencarian posting sendiri berhasil. Refresh nyata dan Advanced Access belum diverifikasi; perluasan token OAuth masih menjadi masalah terpisah.

Eksekusi otomatis dan rutinitas Nix tersedia di source terbaru; **server perlu update dan setup automation** sebelum aktif. Setelah itu tugas baru diproses lewat scheduler OpenClaw existing, hasil tersimpan, dan Nix mengirim hasil ke Telegram pribadi yang dikonfirmasi. Laporan standar disiapkan untuk **08.00 WIB (Asia/Jakarta)**. [Aktivasi dan batas fitur](docs/AUTOMATION.md). Backlog lama tidak dijalankan otomatis.

Kantor 3D menjadi layar utama setelah login, tanpa sidebar modul. Klik avatar atau employee pada dock untuk memberi instruksi, melihat tugas/hasil/aktivitas, dan meninjau approval. Daftar/kanban serta pengaturan profil dibuka dari panel employee saat diperlukan. Tampilan daftar tersedia jika WebGL tidak tersedia atau pengguna memilihnya.

Per 6 November 2026, fondasi lokal dan Core Workspace tersedia: dashboard responsif, backend terpisah, autentikasi pemilik, SQLite/Prisma, edit profil employee, pengelolaan tugas, daftar dan kanban, riwayat tugas, serta audit aktivitas. Approval Center dapat meninjau dan menyetujui/menolak draft tindakan; pengiriman eksternal belum diimplementasikan.

Pemeriksaan baca OpenClaw tersedia di indikator header kantor: handshake WebSocket dengan device proof Ed25519 persisten, health, dan agent tujuan. Probe nyata NIFSERVER berhasil pada 7 November 2026 (Gateway 2026.10.7, protokol 4, agent main). Hasil probe kedaluwarsa setelah satu menit. Eksekusi otomatis merupakan fitur terpisah dengan grant cron dan flag server. Status employee mengikuti bukti job/run; Unknown jika bukti working kedaluwarsa atau tidak tersedia. Sinkronisasi semua percakapan Telegram, CRM operasional, dan personal memory belum tersedia.

Baca konteks proyek dan baseline integrasi sebelum melanjutkan pengembangan. Jangan membuat Gateway atau bot Telegram tambahan.

## Menjalankan lokal

Gunakan Node.js `22.13+` pada seri 22 atau Node.js 24. Pengujian lokal saat ini memakai Node.js `24.11.1` di Windows; runtime Ubuntu/Node.js server belum diuji.

Jalankan perintah dari root proyek. Salin `.env.example` menjadi `.env` jika file tersebut belum ada, lalu sesuaikan isinya. Jangan menimpa konfigurasi yang sudah ada. Di PowerShell dengan execution policy yang memblokir `npm.ps1`, gunakan `npm.cmd` sebagai pengganti `npm`.

```bash
npm ci
npm run db:generate
npm run db:migrate
npm run db:seed
npm run owner:create
npm run dev
```

Buka `http://127.0.0.1:3000` sesuai `PUBLIC_APP_URL`. Login memakai email dan password yang dibuat lewat `owner:create`; tidak ada akun atau password bawaan. Input password CLI disamarkan. Perintah menolak mengganti akun pemilik yang sudah ada.

Dashboard memakai port 3000 dan backend loopback memakai port 4000 secara default. `npm run dev` memeriksa ketersediaan kedua port dan tidak mematikan proses yang sudah ada. Gunakan origin yang persis sama dengan `PUBLIC_APP_URL`; `localhost` dan `127.0.0.1` diperlakukan sebagai origin berbeda untuk validasi permintaan.

Data lokal tersimpan pada `data/nix.db`, terpisah dari OpenClaw/Obsidian. Seed mempertahankan profil. Employee tetap Unknown tanpa bukti. Antrean hanya aktif setelah setup/grant/flag server; backlog lama tidak dijalankan otomatis.

## Pemeriksaan

Untuk Gateway NIFSERVER melalui Tailscale, baca [setup koneksi privat](docs/OPENCLAW-SETUP.md). Jalankan `npm run openclaw:setup` di terminal proyek untuk memasukkan token dengan input tersamarkan, lalu `npm run openclaw:check`. `.env` lama dibackup sebelum diubah; variabel dan akun sebelumnya dipertahankan. Restart dev runner sesudah setup. Jangan kirim token ke browser atau chat. Probe hanya membuktikan akses baca; eksekusi tugas tetap belum diaktifkan.

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:production
npm exec playwright -- install chromium
npm run test:e2e
```

Tes backend, smoke test produksi, dan browser memakai database terpisah di `.local/`, dengan password acak khusus tes. Tes browser memakai port 3100/4100; smoke test memakai port 4200. Tidak ada koneksi ke server OpenClaw nyata. Screenshot browser tersedia di `test-results/` setelah tes.

Browser test memakai output `apps/dashboard/.next-e2e/` dan `tsconfig.e2e.json` tersendiri agar dapat berjalan saat dev server reguler masih dipakai. Jangan mengarahkan tes ke database atau akun pemilik sebenarnya.

Build menghasilkan backend di `dist/backend/server.mjs` dan output Next.js di `apps/dashboard/.next/`. Baca panduan deployment sebelum menjalankan mode produksi. `BACKEND_INTERNAL_URL` untuk rewrite dashboard dibaca saat build; lakukan rebuild jika alamat backend berubah.

## Menggunakan Core Workspace

- Klik avatar/nama/dock employee. Isi instruksi dan pilih **Beri tugas**. Setelah automation aktif, tugas assigned masuk antrean OpenClaw. Pada Nix tersedia **Rutin setiap hari**, dengan laporan standar pukul 08.00 WIB. Jika automation belum aktif, UI memberitahu bahwa tugas hanya tersimpan.
- Putar/pan/zoom kantor memakai mouse/touch dan kontrol kamera. Gunakan **Daftar** untuk akses tanpa 3D.
- Buka **Profil & tanggung jawab → Edit profil** untuk mengatur nama, jabatan, departemen, dan tanggung jawab. Mapping OpenClaw dan status operasional tidak dapat diubah dari form ini.
- Pada panel employee, pilih **Lihat semua** untuk **Daftar** atau **Kanban**, pencarian judul/deskripsi, serta filter status dan prioritas. Filter employee dimulai dari employee yang dipilih; dapat diubah ke semua employee atau belum ditugaskan untuk mengakses backlog lama. Daftar memiliki pagination 20 tugas per halaman.
- Klik judul/kartu tugas untuk melihat instruksi, deadline, hasil, dan hingga 100 event terbaru. Edit tugas untuk mengganti assignment, prioritas, atau deadline; gunakan pemilih status untuk perubahan manual.
- Kanban menampilkan hingga 20 kartu terbaru per kolom beserta jumlah totalnya. Jika lebih banyak, tautan pada kolom membuka seluruh tugas status tersebut dalam daftar berpaginasi. Perubahan status dilakukan melalui detail tugas; drag-and-drop belum tersedia.
- Dari detail tugas aktif, pilih **Siapkan draft tindakan**, isi tujuan dan konten, lalu ajukan persetujuan. Tinjau dari bagian **Persetujuan** employee atau tombol lonceng global. Untuk menyetujui, buka draft dan tandai bahwa tujuan serta isi sudah ditinjau. Approval yang konteks tugasnya berubah akan kedaluwarsa saat dicoba disetujui.
- Semua perubahan penting dicatat dalam audit. Edit dari tab lama ditolak jika data sudah berubah. Persetujuan hanya mencatat keputusan; belum mengirim email/DM atau memublikasikan konten.

Penambahan Core Workspace ini tidak mengubah schema database. Untuk dev server yang sudah berjalan, muat ulang halaman setelah hot reload selesai. Setup akun tetap memakai `npm run owner:create` bila akun pemilik belum dibuat.

## Deploy ke server

Nix sudah berjalan di [nix.nifserver.cloud](https://nix.nifserver.cloud) per 8 November 2026: dua service aktif, health internal/HTTPS lulus, dan pengguna berhasil login ke kantor 3D memakai akun yang diimpor. Frontend loopback 3200, backend 4200, shared env/database di `/opt/nifserver-ai/shared/`; Nifhost 8090 dipertahankan. Setup token Gateway pada aplikasi server masih perlu diverifikasi; jangan mengimpor ulang database laptop atau menjalankan installer pertama lagi. [Runbook](deploy/README.md) mencakup konfigurasi, setup privat, dan pembaruan. Paket source dan snapshot SQLite privat tetap disiapkan terpisah melalui `npm run deploy:package` dan `npm run deploy:export-data`.

## Backup database

```bash
npm run db:backup
```

Perintah memakai SQLite online backup dan memeriksa integritas salinan. Hasil berada di direktori `backups/` di sebelah database. Backup otomatis berkala, salinan di luar server, dan backup Vault belum dikonfigurasi.
# Kontrol tujuh peran melalui Telegram

Source kini menyediakan `/personal`, `/knowledge`, `/business`, `/social`, `/research`, `/work`, dan `/growth` melalui plugin pada bot OpenClaw existing. Tugas, hasil dan rutinitas memakai SQLite Nix; `/threads draft` dan `/threads publish` memisahkan penulisan dari persetujuan publikasi. **Perlu update/migrasi dan aktivasi plugin di server**. Lihat [daftar command, akses dan aktivasi](docs/TELEGRAM-COMMANDS.md). Tes lokal bukan bukti menu/delivery Telegram live.

# Kantor multi-role dan Knowledge Center — 10 November 2026

Kantor menyediakan tujuh workstation konsep, avatar duduk di depan komputer saat ada bukti eksekusi aktif, ruang rapat untuk briefing lintas perspektif, serta Knowledge Center dengan starter Obsidian. Profil employee tambahan mendapat posisi sendiri. Status antarrole yang memakai profil sama tetap dipisahkan berdasarkan tugas; bukti kedaluwarsa menjadi Unknown. [Perilaku dan batas](docs/OFFICE-STUDIO.md).

Starter vault berisi 23 catatan/template umum. Isi IDENTITY, PREFERENCES, GOALS dan satu PROJECT dahulu. `npm run vault:setup` hanya menginspeksi `/opt/nifserver-vault/`; penulisan memerlukan `--apply` dan tidak menimpa catatan existing. [Panduan pengisian/pemasangan](docs/OBSIDIAN-GUIDE.md). Akses AI/sinkronisasi vault belum diaktifkan oleh template.

