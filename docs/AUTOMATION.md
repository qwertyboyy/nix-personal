# Eksekusi otomatis dan laporan Nix

Pembaruan source 9 November: tugas dari command Telegram dapat berasal dari tujuh peran konsep dan memakai delivery pribadi native untuk semua peran. Rutinitas command menyimpan spesialisasi `nixRole` lalu memakai scheduler existing. Task dashboard non-personal tetap memakai delivery sebelumnya. Tersedia draft Threads terpisah dari persetujuan publish, tanpa mengubah job/dashboard lama. [Command dan aktivasi plugin](TELEGRAM-COMMANDS.md). Ini memperbarui batas historis di bawah tentang router/Telegram publishing; aktivasi dan uji bot live masih diperlukan.

Implementasi lokal 8 November 2026. Server yang sudah login kantor 3D perlu diperbarui sebelum fitur ini tersedia. Pengguna meminta eksekusi langsung dan laporan ringkasan tugas setiap **08.00 WIB, Asia/Jakarta** melalui Telegram existing. Jadwal belum dinyatakan aktif sampai setup server dan pemeriksaan native job berhasil.

## Perilaku

Content Creator dapat menerbitkan satu posting teks langsung bila pemilik memilih **Posting langsung ke @akun** saat memberi tugas. Instruksi/JSON dihasilkan melalui OpenClaw tanpa tools/credential publikasi; outbox backend menangani Meta. Tugas tetap IN_PROGRESS setelah teks SUCCEEDED sampai publikasi terkonfirmasi. Tanpa pilihan itu, tugas tetap teks saja. Fitur publikasi memerlukan update schema dan permission `threads_content_publish`; [runbook](THREADS-PUBLISHING.md). Tidak ada posting rutin/Telegram publishing pada versi ini.

- Tugas baru yang memiliki employee masuk antrean otomatis setelah `NIX_EXECUTION_ENABLED=1`. Backlog lama tidak dijalankan dengan sendirinya; gunakan **Jalankan tugas** pada detail untuk mengeksekusinya.
- Satu tugas langsung dijalankan pada satu waktu. Worker backend mengantarkan/merekonsiliasi pekerjaan; scheduler dan eksekusi persisten dimiliki OpenClaw existing.
- Lima employee tetap peran logis pada agent `main`, memakai model/provider existing. Tidak membuat lima proses, agent baru, atau Gateway kedua.
- Hasil personal assistant Nix dikirim ke chat Telegram pribadi yang dikonfirmasi saat setup dan disimpan pada detail tugas. Employee lain menghasilkan output di dashboard.
- Panel Nix menyediakan **Sekali, jalankan langsung** dan **Rutin setiap hari**, dengan jam WIB dan jenis laporan standar atau instruksi rutin. Menyimpan rutinitas mengotorisasi pengiriman berikutnya ke tujuan pribadi tetap.
- Frase seperti "Kirim laporan tugas setiap jam 8 pagi" mengisi saran form harian 08.00 WIB. Pengguna tetap meninjau dan menekan Beri tugas; jadwal ambigu/hourly/zona waktu lain tidak ditebak otomatis.
- Laporan standar membaca SQLite saat eksekusi: jumlah selesai, sedang dikerjakan, tertunda, gagal, approval pending, serta beberapa judul tugas terbaru. Tidak membaca password/session atau mengarang aktivitas Telegram yang belum tersinkron. Agregasi dihitung langsung tanpa model.
- Rutinitas instruksi memakai model dengan konteks instruksinya; pilih laporan standar untuk data Nix terbaru setiap hari. Permintaan personal sekali jalan diberi ringkasan database saat penugasan.
- Dashboard dapat ditutup. Native job tetap disimpan Gateway; laporan standar dapat berjalan ketika backend Nix berhenti selama Gateway dan database/runner tersedia. Backend diperlukan untuk menerima tugas baru dan memperbarui tampilan/history.

## Kontrak OpenClaw

Source dipin pada `v2026.10.7`, protokol 4: [schema cron](https://github.com/openclaw/openclaw/blob/v2026.10.7/packages/gateway-protocol/src/schema/cron.ts), [payload](https://github.com/openclaw/openclaw/blob/v2026.10.7/packages/gateway-protocol/src/schema/cron-shared.ts), dan [handler](https://github.com/openclaw/openclaw/blob/v2026.10.7/src/gateway/server-methods/cron.ts).

`cron.add` memakai `declarationKey` untuk konvergensi idempoten; `cron.get/list/update/runs/history` membaca status/hasil. Update memakai `expectedConfigRevision`, hanya untuk namespace instalasi Nix yang cocok. Laporan memakai `0 8 * * *`, timezone `Asia/Jakarta`, dan `staggerMs: 0`; command argv tetap menunjuk runner melalui symlink `current`, tanpa shell/token pada argv. Delivery `announce` menuju `telegram`, account `default`, target pribadi yang sudah dikonfirmasi; tidak memakai rute `last`.

[Mutasi automation memerlukan operator.admin](https://docs.openclaw.ai/cli/cron). Grant baca sebelumnya belum cukup. Client aplikasi membatasi RPC ke automation dan tidak memiliki metode mengganti config, membuat agent, atau mengapprove perangkat sendiri. Pemeriksaan baca nyata mengonfirmasi scheduler aktif dengan dua jadwal existing; keduanya tidak diubah/dijalankan/dihapus. Eksekusi/delivery baru masih harus dibuktikan setelah update/setup server.

## Update dan aktivasi server

Upload source/checksum terbaru serta `nix-update.sh`; **jangan upload/impor ulang database laptop**. Jalankan update sebagai `hanifsr`. Script build release Linux baru dahulu, lalu menghentikan backend Nix sebentar untuk backup dan migrasi, mengganti symlink release, serta me-restart dua unit Nix. Apache, Cloudflare, Nifhost, Gateway, dan bot tidak diubah. Tidak ada restore data otomatis bila gagal.

Setelah `NIX_UPDATE_READY`, jalankan di SSH:

```bash
cd /opt/nifserver-ai/shared &&
../current/node_modules/.bin/tsx --env-file-if-exists=.env ../current/scripts/setup-automation.ts &&
systemctl --user restart nix-backend.service
```

Setup memverifikasi scheduler dan akses admin melalui listing percakapan yang tidak mengirim pesan. Pilih chat Telegram PRIBADI pada bot default existing. Konfirmasi berlaku untuk hasil tugas Nix dan laporan 08.00 WIB, bukan outreach ke prospek. Setup menyimpan tujuan/otorisasi di SQLite, membuat definisi laporan lokal sekali saja, dan membackup shared/.env sebelum mengaktifkan flag. Tidak merotasi token atau mengganti config bot. Rutinitas existing yang dijeda tetap dijeda.

Jika Gateway meminta upgrade grant, tinjau request Nix pada server:

```bash
openclaw devices list
openclaw devices approve REQUEST_ID_NIX_YANG_SUDAH_DITINJAU
```

Gunakan ID tepat setelah memeriksa device/scopes. Izin admin diperlukan untuk cron native; jangan memperluas izin perangkat lain atau menghapus pairing/token. [Referensi resmi](https://docs.openclaw.ai/cli/devices). Setelah approval, ulangi setup automation, bukan installer pertama.

Periksa secara baca saja:

```bash
cd /opt/nifserver-ai/shared
../current/node_modules/.bin/tsx --env-file-if-exists=.env ../current/scripts/check-automation.ts
```

Target `AUTOMATION_READY`, jam `08:00`, timezone `Asia/Jakarta`, serta `nextRunAt` dari Gateway. Jika `PENDING_SETUP_OR_SYNC`, tunggu sinkronisasi lalu ulangi check. `ROUTINE_PAUSED` berarti jadwal memang dijeda. Check tidak mengirim laporan uji; delivery baru terbukti setelah run mencatat `delivered`.

## Batas dan keselamatan

- Request id UI dan declaration key persisten mencegah duplikasi saat ACK hilang/restart. Tidak ada retry model otomatis setelah hasil/pengiriman final gagal atau belum pasti. Antrean dipulihkan setelah koneksi kembali.
- Working berasal dari job running yang terbaca; bukti lebih tua dari satu menit/koneksi gagal menjadi Unknown. Selesai menuntut outcome Gateway, dan untuk Nix pribadi juga konfirmasi delivery. SSE memperbarui UI dari perubahan nyata.
- Tool cap dipaksakan Gateway: Researcher/Analyst hanya `web_search`/`web_fetch`; employee lain termasuk Nix memiliki allowlist kosong. Tidak ada tools exec, filesystem, message, email, cron, atau publikasi model. Laporan standar merupakan satu command tetap pembaca database, bukan shell dari instruksi pengguna.
- Draft/approval CRM existing tetap ada. DM/email/outreach belum diimplementasikan. Publikasi satu teks ke akun Threads pemilik hanya melalui otorisasi Content Creator di atas.
- `NIX_EXECUTION_ENABLED=0` menghentikan dispatch/sinkronisasi backend, **tidak membatalkan job native yang sudah diterima**. Jeda saat worker aktif dan tunggu konfirmasi scheduler, atau gunakan kontrol cron OpenClaw existing. Pause tidak membatalkan run yang sudah berjalan.
- Pembatalan UI hanya untuk antrean yang belum dikirim. Tugas yang diterima Gateway tidak diklaim batal melalui perubahan status manual.
- Jadwal bergantung pada Gateway/server berjalan; tidak ada jaminan pesan tepat detik 08.00 saat server/jaringan Telegram bermasalah. Outcome eksekusi dan delivery dicatat terpisah.
- Semua percakapan/command Telegram belum tersinkron ke database Nix. Bot existing tetap memakai konfigurasinya; fitur ini memakai scheduler/delivery existing, bukan consumer bot kedua.

## Verifikasi

Percobaan migrasi database development aktual tertahan lock proses lokal. Backup sudah dibuat, integrity check tetap OK, dan tidak ada record migrasi gagal/kolom automation setengah terpasang. Proses dev pengguna tidak dimatikan otomatis. Untuk menjalankan versi lokal, hentikan dev runner sendiri sebelum `npm run db:migrate`; migrasi pada database tes berisi data existing sudah lulus. Updater server menangani jendela stop backend Nix sebelum migrasi.

Tes worker/API mencakup ACK hilang/restart, dedupe, FIFO, pembatalan antrean, penolakan edit aktif, target Telegram tetap, delivery unknown, jadwal WIB, pause native, history idempoten, redaksi, dan migrasi yang mempertahankan akun/tugas/audit. Playwright menguji kontrol rutin termasuk mobile memakai respons scheduler fixture; itu bukan bukti pengiriman produksi. Build menghasilkan `dist/reports/daily-report.mjs`.
