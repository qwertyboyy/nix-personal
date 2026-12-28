# Deployment Nix

Paket source terbaru menambahkan route visual `/public` tanpa login. URL setelah update existing adalah `https://nix.nifserver.cloud/public`; tidak ada perubahan Apache/Tunnel/port/bot. Route `/` tetap pribadi dan API tetap memakai autentikasi existing. Demo memakai data statis dan tidak memerlukan migrasi database. [Perilaku dan uji](PUBLIC-OFFICE.md).

Pembaruan CEO/gestur/laporan memakai updater yang sama. Tidak membutuhkan schema/migrasi tambahan di luar Office Studio sebelumnya; TaskEvent dan ActivityLog existing menyimpan tinjauan hasil. Verifikasi ruang CEO pada browser dan laporan hanya setelah tugas eksekusi nyata berhasil. Snapshot lama dari versi server sebelumnya tetap dapat dibuka, dengan antrean laporan kosong sampai backend diperbarui.

Langkah upload, update kantor, verifikasi dan instalasi vault terbaru tersedia di [UPDATE-OFFICE-STUDIO.md](UPDATE-OFFICE-STUDIO.md).

Pembaruan 10 November: [Office Studio](OFFICE-STUDIO.md) memerlukan migration `202611100001_office_meetings` dan root build (yang juga menyiapkan ZIP Obsidian). Updater existing menangani backup/migrasi/build/restart Nix. Tidak mengganti konfigurasi bot/Gateway/port/routing. Vault `/opt/nifserver-vault/` dipasang terpisah melalui [panduan Obsidian](OBSIDIAN-GUIDE.md); default installer hanya inspeksi. Jangan mengimpor database laptop atau menimpa catatan existing.

Update kantor sederhana 9 November juga membawa scene/avatars prosedural dan perbaikan prompt penulisan Threads, tanpa migrasi tambahan di luar publishing yang sudah tercantum. Gunakan paket source/checksum dan updater existing; kredensial, port, Apache/Tunnel, Gateway dan Telegram tidak perlu diubah untuk pembaruan visual. Lakukan reload penuh browser setelah updater selesai.

PowerShell dari root proyek, lalu SSH pemilik:

```powershell
scp .local/deploy/nix-source.tar.gz .local/deploy/nix-source.tar.gz.sha256 .local/deploy/nix-update.sh .local/deploy/nix-update.sh.sha256 hanifsr@100.80.201.22:~/
```

```bash
cd ~ && sha256sum -c nix-update.sh.sha256 && bash nix-update.sh
```

Tunggu `NIX_UPDATE_READY`, lalu reload kantor. Paket ini juga mengganti label Content Creator menjadi Buat draf / Buat & posting serta memperjelas prompt tahap penulisan. Tugas gagal lama tidak diputar ulang; buat tugas baru dengan pilihan Posting langsung untuk menguji publikasi.

Source 9 November menambahkan [posting langsung Content Creator](THREADS-PUBLISHING.md). Update ini memerlukan migrasi `202611090001_threads_publishing` setelah backup, token Threads dengan `threads_content_publish`, serta automation aktif. Jangan mengimpor database laptop. Pengujian posting nyata belum dilakukan oleh sesi pengembangan; source dan tool token/checksum disiapkan untuk eksekusi manual pemilik.

Status 8 November 2026: **Nix sudah berjalan di NIFSERVER dan login kantor 3D berhasil dikonfirmasi pengguna**. Dua unit systemd user Nix aktif; health backend 4200 dan login dashboard 3200 merespons 200 menurut output pengguna. Pemeriksaan HTTPS dari sesi pengembangan: `/login` 200, `/api/workspace` tanpa sesi 401, dan `/models/employees/nix.glb` 200. Pengguna menjalankan command sendiri melalui SSH; akses SSH otomatis sesi pengembangan tetap tidak digunakan.

Gateway read-only dari proses aplikasi server, persistensi setelah restart, backup/restore, dan live Telegram sesudah deployment belum diverifikasi. Installer membuat token Gateway kosong; setup interaktif menggunakan shared/.env diperlukan sebelum menyatakan koneksi aplikasi server CONNECTED. Gateway/Telegram existing sehat pada preflight sebelum deployment.

Ikuti [runbook deployment](../deploy/README.md), mulai dari upload dan preflight. Jangan menjalankan tahap konfigurasi produksi sebelum hasil inspeksi ditinjau.

## Target

- Ubuntu Server 24.04 LTS, Node.js seri 22 minimal `22.13.0` atau seri 24, RAM 4 GB sesuai dokumen proyek; runtime aktual harus diperiksa.
- Direktori aplikasi `/opt/nifserver-ai/`, release terpisah, konfigurasi/database di `shared/`, dua proses systemd user khusus Nix. Vault terpisah `/opt/nifserver-vault/`.
- Domain pilihan pengguna `nix.nifserver.cloud`, menggantikan usulan awal `ai.nifserver.cloud`; dashboard `panel.nifserver.cloud` dipertahankan.
- Apache sebagai reverse proxy sesuai konfigurasi server yang sudah ada.
- OpenClaw tetap di `127.0.0.1:18789`, tanpa Gateway atau bot baru.

## Sebelum deployment

Laporan preflight yang dikirim pengguna pada 8 November 2026 (timestamp laporan `2026-11-07T18:01:39.715Z`, pukul 01:01 Asia/Bangkok) mencatat Ubuntu 24.04.5 LTS x64, Node 24.22.1 di `/usr/bin/node`, npm 11.19.1, dan linger aktif. Root aplikasi, environment/database produksi, serta Vault belum ada. Gateway 2026.10.7, agent main, RPC, loopback/token, serta probe Telegram sehat pada saat diperiksa. Ini bukti laporan pengguna, bukan akses SSH langsung sesi pengembangan.

Port 4100 dan 8090 memiliki listener; pasangan 3200/4200 dan 3300/4300 bebas saat diperiksa. MemAvailable saat itu 1225 MiB; batas heap build tidak menjamin total proses muat. Template memakai kandidat 3200/4200 dan origin `https://nix.nifserver.cloud`, tetapi pemilihan ingress menunggu pemilik port 8090. Pengguna sudah membuat route subdomain tersebut ke `http://127.0.0.1:8090`; jangan menganggap port itu kosong atau mengubah/mematikan layanannya. Pemeriksaan berikutnya: `sudo ss -ltnp '( sport = :8090 )'`.

Apache dan cloudflared aktif; preflight membaca dua vhost enabled, tetapi tidak menemukan konfigurasi Tunnel yang dapat dibaca. Route subdomain saat ini berasal dari keterangan pengguna. Tidak ada perubahan Apache/Tunnel yang diterapkan. Arsip pertama yang sudah diunggah masih memuat template domain/port lama; konfigurasi produksi harus memakai nilai terbaru setelah ingress diputuskan.

Pemeriksaan listener lanjutan pengguna: `127.0.0.1:8090` dimiliki PID `986`, nama proses `MainThread`. Nama tersebut belum mengidentifikasi aplikasi; executable, working directory, dan cgroup/service perlu diperiksa tanpa mencetak argument command atau environment yang mungkin berisi credential. Jangan menganggap listener ini Nix atau reverse proxy.

Identitas kemudian dikonfirmasi pengguna: executable `/usr/bin/node`, cwd `/`, cgroup `/system.slice/nifhost-gateway.service`. Port 8090 milik Nifhost existing dan dipertahankan. Nix dipersiapkan pada loopback dashboard 3200/backend 4200. Route Cloudflare `nix.nifserver.cloud` saat ini masih menuju Nifhost; rencana perubahan khusus hostname ini adalah service URL `http://127.0.0.1:8090` menjadi `http://127.0.0.1:3200`, setelah internal Nix teruji dan persetujuan perubahan Tunnel diberikan. Tidak perlu memasang vhost Apache untuk rencana route langsung tersebut.

Pembaruan terbaru pengguna: service URL Cloudflare khusus `nix.nifserver.cloud` **sudah diganti menjadi `http://127.0.0.1:3200` oleh pengguna sendiri**. Ini menggantikan kondisi route 8090 di riwayat di atas. Tidak diperlukan perubahan/approval route yang sama lagi. Belum ada bukti build, start service Nix, login, atau akses HTTPS berhasil; lanjutkan installer yang sedang berjalan dan minta hasil `NIX_BUILD_READY` atau error sebelum aktivasi unit. Sesi pengembangan tidak mengubah konfigurasi Cloudflare/Nifhost/Apache.

`deploy/install-first.sh` menyiapkan instalasi pertama saja: menolak root/direktori/unit existing, memeriksa port dan checksum, membuat release/shared env khusus server, mengimpor snapshot satu kali, memasang dependency Linux, membackup lalu memigrasikan/seed database melalui Prisma, build, dan merender template unit. Script tidak memulai service atau mengubah routing/infrastruktur existing. Gateway token tetap kosong sampai setup interaktif. Kegagalan meninggalkan direktori baru untuk ditinjau; jangan menghapus shared/data atau mengulang script secara paksa.

Periksa instalasi Node aktual, port yang digunakan, user/izin direktori aplikasi, Apache virtual hosts, Cloudflare Tunnel, Vault, serta live health Telegram. Buat backup konfigurasi dan data yang akan terdampak. Perubahan Apache atau Cloudflare memerlukan persetujuan sesuai [AGENTS.md](../AGENTS.md); belum ada konfigurasi server yang diubah.

Port 3000/4000 adalah default pengembangan, bukan reservasi port produksi. Tentukan port bebas setelah inspeksi server. Pisahkan proses dashboard, backend, dan Gateway agar kegagalan dashboard tidak menghentikan agent.

## Perangkat persiapan

| Perintah/file                                    | Fungsi                                                                                                                                                                       |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run deploy:package`                         | Arsip source ber-manifest/checksum di `.local/deploy/`, tanpa env, database, private key, dependency, atau build Windows; menolak credential lokal yang terdeteksi di source |
| `npm run deploy:export-data`                     | Online snapshot SQLite privat terpisah, integrity/foreign-key check, checksum; tidak memodifikasi database sumber                                                            |
| `node deploy/preflight.mjs`                      | Inspeksi Ubuntu tanpa instalasi/perubahan: port, runtime, status OpenClaw/Telegram, ringkasan route Apache/Cloudflare tersaring                                              |
| `deploy/production.env.example`                  | Template origin HTTPS, SQLite absolut, port terpisah, Gateway loopback; tanpa token                                                                                          |
| `deploy/run-with-env.mjs`                        | Validasi/muat env produksi untuk migrasi/build/check tanpa shell sourcing                                                                                                    |
| `deploy/render-units.mjs`                        | Render dua template systemd user memakai path Node aktual; tidak memasang/restart service                                                                                    |
| `deploy/apache-nix.nifserver.cloud.conf.example` | Contoh untuk ditinjau setelah ingress diketahui; tidak diterapkan otomatis                                                                                                   |
| `npm run test:deploy`                            | Pengujian eksklusi arsip, redaksi routing, deteksi port sibuk, environment produksi, serta template service                                                                  |

Jangan mengirim `.env` development ke server: origin development HTTP dan path Windows tidak cocok. `BACKEND_INTERNAL_URL` dipakai saat build rewrite Next.js; build ulang jika target berubah. Pasang dependency dan build pada Linux agar native SQLite/Next sesuai platform. Kapasitas build server harus ditinjau tanpa menghentikan service existing.

Snapshot akun/data laptop diimpor satu kali bila database produksi belum ada. Akun pemilik ikut snapshot; jangan menjalankan `owner:create` untuk meresetnya. Konfigurasi produksi tetap di `shared/.env` dengan mode 600, terpisah dari release. [OPENCLAW-SETUP.md](OPENCLAW-SETUP.md) menjelaskan setup, backup konfigurasi, dan verifikasi Gateway.

## Update automation (source lokal terbaru)

Lihat [AUTOMATION.md](AUTOMATION.md). Upload source/checksum terbaru dan `nix-update.sh`, tanpa snapshot database laptop. Updater build release Linux baru sebelum menghentikan backend Nix sebentar untuk backup/migrasi; shared env/data dipertahankan. Setelah NIX_UPDATE_READY, jalankan setup automation dari shared, pilih Telegram pribadi, dan restart backend. Grant cron native membutuhkan operator.admin. Target check AUTOMATION_READY dan nextRunAt 08.00 Asia/Jakarta; tidak diklaim aktif sebelum Gateway mengonfirmasi. Fitur baru ini belum diterapkan pada server dalam sesi implementasi.

## Kriteria selesai

Untuk update Threads gunakan updater yang sama, lalu setup app credentials melalui prompt di shared dan restart backend; jangan mengubah origin/route/port existing atau mengimpor snapshot database laptop. Tambahkan lima URL Meta sesuai [THREADS-SETUP.md](THREADS-SETUP.md). Source dan kebijakan lokal bukan bukti URL produksi sudah aktif; uji setelah update. Pengajuan Meta menunggu uji OAuth/callback nyata dan pemeriksaan [paket review](THREADS-APP-REVIEW.md).

Aktivasi kemudian berhasil menurut output pengguna: dua service `active`, backend/dashboard HTTP 200 setelah retry startup. Error koneksi curl awal bersifat sementara karena proses masih memulai; warning `cp -n` tidak menghentikan instalasi unit. Script sumber kini menulis unit baru melalui Bash `noclobber`, menolak penimpaan file existing tanpa bergantung pada versi flag GNU cp; guard ini diuji lokal. Tidak perlu mengulang aktivasi yang sudah berhasil. Login akun dan pembukaan kantor 3D di domain juga dikonfirmasi pengguna. Pemeriksaan publik HTTPS di atas lulus; pemeriksaan panel existing menerima redirect HTTP 307, bukan bukti seluruh fungsi panel telah diuji.

Pengguna melaporkan Cloudflare 502 setelah route menuju 3200 (waktu halaman `2026-11-07T18:29:01Z`, 8 November pukul 01:29 Asia/Bangkok). Build dan service Nix belum terkonfirmasi; jangan menganggap penyebab sudah terbukti. Installer berhenti setelah build/render unit. `deploy/activate.sh` menyediakan aktivasi dua unit Nix dengan guard hasil build, preservasi unit existing, serta HTTP loopback check. Verifikasi internal harus mendahului kesimpulan masalah routing/DNS. Lihat [diagnosis Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/troubleshooting/); tidak diperlukan perubahan route tambahan sebelum service diperiksa.

Deployment baru dinyatakan selesai setelah service Nix aktif, health internal lulus, HTTPS/origin/login/3D/tugas teruji, data tetap ada setelah restart Nix, Gateway terbaca, serta panel existing dan Telegram tetap berfungsi. Template dan tes lokal belum membuktikan hasil tersebut di Ubuntu. Cookie production Secure dan proteksi Origin memerlukan origin HTTPS final untuk login.

## Batas saat ini

Kantor 3D dan pemeriksaan baca OpenClaw sudah tersedia. Eksekusi otomatis tugas, event agent, sinkronisasi command/notifikasi Telegram Nix, CRM, backup berkala/Vault, serta restore drill belum tersedia. Bot existing tetap beroperasi terpisah; deployment versi ini tidak membuat tugas SQLite otomatis dikerjakan oleh agent.
# Tambahan aktivasi Telegram semua peran

Setelah updater dan migrasi `202611090002_telegram_roles`, aktifkan bridge privat dan plugin native mengikuti [TELEGRAM-COMMANDS.md](TELEGRAM-COMMANDS.md). Inspect OpenClaw existing dan backup environment/config sebelum perubahan. Plugin belum diaktifkan dari sesi pengembangan. Tidak ada port, proxy, Apache, Tunnel, bot atau Gateway baru.

