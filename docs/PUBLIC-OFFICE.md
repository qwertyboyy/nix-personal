# Demo publik kantor Nix

Route `/public` adalah demo tampilan yang dapat dibuka tanpa login. Setelah source ini dipasang pada server existing, alamatnya `https://nix.nifserver.cloud/public`. Route `/` tetap workspace pribadi dengan autentikasi existing. Halaman login memiliki tautan **Lihat demo kantor**.

## Yang bisa dilihat

- Kantor 3D existing, tujuh perspektif peran, ruang rapat dan ruang CEO.
- Tiga simulasi pilihan pengunjung: Bekerja, Rapat, Lapor CEO.
- Klik avatar/meja/dock untuk membaca deskripsi peran generik.
- Fokus ruang, putar/zoom/reset kamera, jeda animasi dan reduced-motion.
- Katalog non-3D ketika WebGL tidak tersedia atau context hilang.

Label **DEMO VISUAL**, **Simulasi visual · bukan aktivitas live**, dan status avatar **Demo visual** membedakan simulasi dari aktivitas operasional. Simulasi hanya mengubah pose browser dan tidak membuat tugas, Meeting, hasil kerja atau event. Avatar CEO bernama generik **Pimpinan**, bukan nama owner login. Tidak ada hasil atau laporan demo yang diklaim terkirim.

## Batas data

`public-office-data.ts` hanya berisi katalog hardcoded yang generik, tanpa database, identitas owner, hasil tugas, jadwal, lead, approval, token, konfigurasi atau kredensial Gateway. PublicOffice tidak mengimpor panel administrasi, memanggil API privat atau membuka SSE/WebSocket. Halaman yang sama tetap memakai katalog statis meskipun pengunjung memiliki cookie login owner.

Tidak ada form penugasan, jalankan briefing, tinjauan laporan, publikasi atau konfigurasi agent di demo. Link **Masuk workspace** menuju halaman login existing; autentikasi/CSRF backend tidak dilonggarkan. Tidak ada backend endpoint publik baru, koneksi OpenClaw, bot baru, polling, model AI atau perubahan port/proxy/Tunnel. Halaman diprerender oleh Next dan 3D dilazy-load di browser.

## Verifikasi dan pemasangan

`tests/browser/public-office.spec.ts` memeriksa route tanpa login, label demo, tujuh avatar, gestur tiga skenario, kamera/jeda/reduced-motion, katalog ponsel, dan fallback tanpa WebGL. Tes mengintersep semua request API halaman dan memastikan tidak ada request, baik anonim maupun memiliki cookie owner. Probe terpisah memastikan workspace dan pembuatan briefing tetap 401 tanpa login. Fixture ini tidak menjalankan AI.

Gunakan [updater existing](UPDATE-OFFICE-STUDIO.md) dan paket source/checksum terbaru. Tidak perlu migrasi database baru untuk route publik. Setelah update server selesai, buka `/public` dari incognito lalu uji tiga skenario dan tampilan ponsel. Halaman belum diterapkan ke server oleh sesi lokal ini.
