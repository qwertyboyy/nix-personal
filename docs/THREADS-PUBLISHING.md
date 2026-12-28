# Posting langsung dari Content Creator

Status source 9 November 2026. Pemilik meminta AI langsung menerbitkan hasil tugas, tanpa persetujuan draf tambahan. Implementasi lokal tersedia untuk **satu posting teks per tugas**. Belum dideploy atau diuji publikasi nyata di akun pengguna. Pembacaan dan pencarian posting akun sendiri sudah dikonfirmasi pengguna; itu bukan bukti izin publikasi.

## Cara menggunakan

1. Buka Content Creator di kantor 3D. Panel Threads menampilkan akun yang akan dipakai.
2. Pastikan eksekusi OpenClaw aktif dan token memiliki `threads_basic` serta `threads_content_publish`.
3. Tulis instruksi untuk satu posting, misalnya “Buat satu posting santai tentang manfaat website untuk UMKM”.
4. Pilih **Posting langsung ke @akun**, lalu **Buat & posting**. Tindakan ini mengotorisasi publikasi satu hasil tugas pada akun yang ditampilkan. Tidak ada approval kedua setelah AI menulis.
5. Lihat detail tugas. “Posting telah diterbitkan” hanya muncul setelah respons publish atau status container Meta mengonfirmasi publikasi. Tautan ditampilkan jika berhasil diperoleh dari Meta.

Tugas biasa tetap menghasilkan teks saja. Menuliskan kata “posting” pada instruksi tanpa memilih opsi publikasi tidak memberikan otorisasi tulis API. Belum tersedia foto, video, carousel, reply/DM, jadwal posting rutin, atau penjadwalan melalui Telegram. Dashboard boleh ditutup; backend Nix dan Gateway harus tetap aktif untuk menyelesaikan seluruh alur. Tidak ada bot/Gateway baru.

Tindak lanjut 9 November: pengguna mengonfirmasi tugas “coba bikin posting testing ke threads sekarang” dikirim melalui **Beri tugas** biasa. Itu tidak mengaktifkan outbox publish; penolakan tool pada hasil AI bukan bukti kegagalan token/API Meta. Tombol biasa Content Creator kini **Buat draf**, dengan keterangan hasil hanya disimpan. Untuk mode posting, payload model memakai instruksi penulisan khusus (JSON satu teks) yang menjelaskan backend melakukan publikasi. Jangan memberi token/tools Threads ke model. Setelah update, buat tugas baru dengan Posting langsung; tugas gagal lama tidak diubah atau diulang otomatis.

## Update server dan izin

Tambahkan permission `threads_content_publish` pada aplikasi Meta Threads milik pemilik, lalu peroleh token akun tester yang memuat izin tersebut melalui User Token Generator. Nama menu dan persyaratan mengikuti dashboard akun Meta. Izin keyword search tidak menggantikan izin publishing. Pengujian scope bukan bukti App Review disetujui.

Di PowerShell, dari root proyek setelah paket dibuat:

```powershell
scp .local/deploy/nix-source.tar.gz .local/deploy/nix-source.tar.gz.sha256 .local/deploy/nix-update.sh .local/deploy/nix-update.sh.sha256 .local/deploy/nix-threads-token.mjs .local/deploy/nix-threads-token.mjs.sha256 hanifsr@100.80.201.22:~/
```

Di SSH:

```bash
cd ~ &&
sha256sum -c nix-update.sh.sha256 nix-threads-token.mjs.sha256 &&
bash nix-update.sh &&
cd /opt/nifserver-ai/current &&
node --import tsx --env-file=/opt/nifserver-ai/shared/.env "$HOME/nix-threads-token.mjs" --connect
```

Updater memverifikasi source, membangun release, membuat backup, menerapkan migrasi `202611090001_threads_publishing`, dan me-restart hanya dua service Nix. Tidak mengimpor database laptop atau mengubah OpenClaw, Telegram, port, Apache, dan Tunnel. Jika update gagal, hentikan rangkaian; jangan mengimpor token dengan schema yang belum sesuai.

Masukkan token melalui prompt tersamarkan. Hasil harus `THREADS_TOKEN_CONNECTED` dan `publishingPermission: true`; tool ini tidak menerbitkan posting uji. `.env` serta key enkripsi tetap dipertahankan. Token/secret tidak dikirim melalui chat/argumen shell. Jika checkbox posting tetap nonaktif, gunakan [pemeriksaan automation](AUTOMATION.md) dan Cek status koneksi; jangan memulai OAuth berulang hanya untuk menyegarkan panel.

## Kontrak dan pemulihan

Request tugas memakai `publishToThreads.connectionVersion` dari status koneksi pemilik, hanya untuk Content Creator. Pembuatan task, snapshot akun dan generation, serta bukti otorisasi/outbox berada dalam satu transaksi Prisma. `clientRequestId` mencegah satu request menjadi dua tugas. Akun/izin yang berubah sebelum pengiriman menghentikan publikasi; teks tidak dialihkan ke akun baru.

OpenClaw hanya menulis JSON `{ "text": "..." }`, tanpa tools publikasi atau credential Threads. Backend menolak output tidak sesuai bentuk, kosong, atau di atas batas konservatif 500 byte UTF-8; tidak memotong atau menebak teks dari penjelasan AI. Teks hasil tetap tersedia pada tugas bila perlu diperiksa.

| State | Bukti/perilaku |
| --- | --- |
| WAITING_FOR_TEXT | Menunggu hasil AI SUCCEEDED. Backlog lama tidak memperoleh izin publikasi. |
| READY / CREATING | Backend memeriksa akun, scope dan kuota aktual Meta, lalu membuat container TEXT tanpa auto-publish. |
| CHECKING | Baca status container paling cepat setelah 30 detik; maksimum 10 pemeriksaan. FINISHED diperlukan sebelum publish. |
| PUBLISHING | Claim tersimpan sebelum POST publish. Hanya satu worker dapat mengklaim; tidak ada retry POST otomatis. |
| PUBLISHED | Respons publish atau status container PUBLISHED membuktikan publikasi. ID/tautan dapat belum tersedia saat pemulihan ACK hilang. |
| UNKNOWN | Timeout/crash setelah claim publish; hanya pemeriksaan baca terbatas. FINISHED tidak dianggap bukti bahwa request sebelumnya tidak akan commit. |
| FAILED | Dihentikan karena teks/akun/izin/kuota/container gagal. Tidak ada retry publikasi otomatis. |

Jika hasil UNKNOWN, periksa posting di akun Threads sebelum membuat tugas posting baru. Membuat tugas baru adalah publikasi baru, bukan retry idempoten tugas lama. Crash saat membuat container dapat meninggalkan container yang belum terbit; Nix menghentikan tugas tersebut, tanpa otomatis membuat container baru. Crash/timeout saat publish tidak membuat container/publish kedua.

Outbox berjalan serial di proses backend existing dan memakai transaksi singkat sebelum/sesudah request. Tidak ada transaksi database yang menunggu API. Worker pulih dari SQLite setelah restart dan tidak memerlukan Gateway tetap tersambung untuk menyelesaikan publikasi teks yang sudah tersimpan. Flag `NIX_EXECUTION_ENABLED=0` mencegah worker publikasi dimulai pada startup.

Hapus koneksi dan callback penghapusan Meta menghapus metadata outbox melalui foreign key Cascade dan menghentikan publikasi yang belum dikirim. Request eksternal yang sudah terlanjur dikirim tidak bisa dibatalkan hanya dengan menghapus koneksi. Teks/instruksi dan event generik tetap merupakan data tugas Nix; posting yang sudah terbit perlu dikelola melalui Threads. Tidak ada isi hasil pencarian Threads yang dikirim otomatis ke AI.

## Referensi

Verifikasi lokal: suite backend 96 tes lulus, ditambah run terakhir 16 tes publikasi setelah diagnosis error ditambahkan. Dua tes browser terkait, enam tes deployment, TypeScript/lint/Prisma validate/build, dan smoke backend lulus. Pengujian mencakup otorisasi eksplisit, isolasi pemilik/akun, alur native OpenClaw, kuota, JSON/teks, pembatalan, restart/ACK hilang, batas pemeriksaan status, penghapusan Meta, dan diagnosis numerik tanpa credential. Tes migrasi mempertahankan data serta token existing. Tidak ada bukti publishing nyata dari akun pemilik pada tahap ini.

Endpoint create/publish/status/quota mengikuti [sampel resmi Meta](https://github.com/fbsamples/threads_api/blob/main/src/index.js) dan [koleksi resmi Meta](https://github.com/fbsamples/threads_api/blob/main/postman/threads-api.postman_collection.json). Host canonical `.com`, redirect ditolak, POST menggunakan form backend dan credential tidak pernah dikirim ke browser/model/log. Halaman docs utama Meta tidak dapat diakses saat inspeksi; interoperabilitas publishing nyata masih perlu diuji pemilik setelah update.
