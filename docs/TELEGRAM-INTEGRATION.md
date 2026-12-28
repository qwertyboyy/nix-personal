# Integrasi Telegram

## Kontrol semua peran — source 9 November 2026

Router command native OpenClaw kini tersedia untuk tujuh peran dalam `konsep.md`, penugasan, pembacaan hasil, rutinitas, review approval dan publikasi draft Threads dengan persetujuan terikat teks/akun. Plugin memakai Unix socket privat ke backend existing, tanpa bot/token/polling/port baru. Hasil tugas Telegram semua peran memakai delivery pribadi native, bukan hanya Personal Assistant. **Belum dipasang atau diuji live pada bot**; SSH sesi ini ditolak. Panduan lengkap serta batas [TELEGRAM-COMMANDS.md](TELEGRAM-COMMANDS.md) menggantikan pernyataan historis di bawah bahwa router belum diimplementasikan. Chat natural-language di luar command tetap milik OpenClaw existing dan belum seluruhnya tersinkron.

## Automation terbaru — 8 November 2026

Source terbaru memakai scheduler/delivery OpenClaw existing untuk hasil personal assistant Nix dan laporan harian **08.00 WIB, Asia/Jakarta**. Tujuan hanya satu chat pribadi account Telegram `default` yang dipilih/dikonfirmasi pada setup server. Tidak membuat bot, token bot, polling consumer, atau webhook baru. Lima employee tetap peran logis pada agent main.

Laporan standar membaca Task/Approval aktual dan dikirim oleh native cron. Task/run/delivery dicatat terpisah; pengiriman belum pasti tidak ditandai berhasil. Model dibatasi tools pada Gateway; laporan standar merupakan command tetap pembaca database. Tidak ada izin outreach otomatis ke prospek. [Aktivasi, grant, dan batas](AUTOMATION.md).

Preflight server pengguna mengonfirmasi Telegram configured/running/probe OK sebelum deployment. Scheduler nyata sudah diperiksa aktif dengan dua job existing yang dipertahankan. **Eksekusi/delivery fitur baru belum diuji di server**; perlu updater, setup admin/tujuan pribadi, restart backend, dan konfirmasi jadwal native terlebih dahulu.

Incoming command/natural-language Telegram tetap ditangani instalasi OpenClaw existing. Semua percakapan/command belum otomatis menjadi task SQLite; fitur baru menambahkan delivery laporan/hasil, bukan router Telegram kedua. Mengelola cron melalui OpenClaw existing tetap dimungkinkan sesuai izin aslinya; pause native pada job Nix dihormati saat rekonsiliasi.

## Riwayat fondasi 6–7 November

Status per 6 November 2026: memakai channel Telegram yang sudah ada pada OpenClaw. Tidak ada bot baru, polling consumer, webhook, token, atau konfigurasi channel yang dibuat/diubah pada fase ini.

## Informasi yang diketahui

- Pengguna menyatakan bot Telegram telah terhubung ke OpenClaw di NIFSERVER.
- Output `openclaw agents list --bindings` menampilkan `Telegram default: configured`.
- Agent `main` adalah default dengan identitas Nix dan nol routing rules eksplisit.
- Model agent adalah `deepseek/deepseek-v4-pro`.
- Snapshot lengkap berada di [OPENCLAW-INTEGRATION.md](OPENCLAW-INTEGRATION.md).

Output konfigurasi belum merupakan live health probe. Hasil `openclaw channels status --probe` dan percakapan end-to-end belum tersedia dalam sesi ini.

## Implementasi saat ini

Backend Nix menyimpan tugas yang dibuat dari dashboard. Tugas tersebut belum dikirim ke Telegram/OpenClaw dan belum tersinkron dengan percakapan bot. Command Telegram dalam PRD belum diimplementasikan oleh aplikasi ini. Tidak ada notifikasi otomatis atau pengiriman pesan eksternal.

Per 7 November 2026, konektor aplikasi dapat memeriksa handshake, health, dan agents.list secara read-only setelah token/tunnel disiapkan. Hasil tersebut tidak dipakai menyatakan Telegram terhubung/sehat. Konektor tidak memanggil metode kirim pesan, tidak membuat polling/webhook bot lain, dan tidak mengubah channel. Live probe channel masih memerlukan verifikasi tersendiri.

## Pekerjaan berikutnya

1. Verifikasi kesehatan channel dan otorisasi pengguna yang dapat mengakses bot.
2. Verifikasi interface OpenClaw versi terpasang untuk menghubungkan jalur Telegram dengan API/service Nix, tanpa consumer bot yang bersaing.
3. Tentukan identitas pengguna, korelasi pesan/tugas/run, deduplikasi, dan retry idempoten.
4. Arahkan operasi Telegram dan dashboard ke sumber data SQLite yang sama.
5. Implementasikan command/natural language bertahap sesuai PRD, disertai audit dan pembatasan akses tools.
6. Uji approval yang terikat pada payload tindakan dan tidak dapat dipakai ulang untuk tindakan berbeda.
7. Uji operasi bot ketika dashboard ditutup serta kegagalan dashboard tanpa menghentikan Gateway.

Jangan menganggap prompt agent saja cukup untuk menegakkan approval. Eksekusi komunikasi eksternal harus melewati pemeriksaan otorisasi dan keputusan pengguna pada jalur yang benar-benar melakukan pengiriman.
