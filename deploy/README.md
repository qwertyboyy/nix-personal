# Deploy manual ke NIFSERVER

Status 8 November 2026: dua service Nix aktif di NIFSERVER; health backend/dashboard HTTP 200 dikirim pengguna. HTTPS publik login 200, API anonim 401, dan aset avatar 200 diperiksa dari sesi pengembangan. Pengguna sudah berhasil login ke kantor 3D melalui `nix.nifserver.cloud`, yang diroute ke `http://127.0.0.1:3200`. Jangan mengulang installer pertama atau impor database. Setup Gateway server memakai shared/.env pada tahap 4 masih perlu diverifikasi; token awal installer kosong.

## 1. Upload dan inspeksi

Di PowerShell, dari root proyek:

```powershell
npm.cmd run deploy:export-data
npm.cmd run deploy:package
scp .local/deploy/nix-source.tar.gz .local/deploy/nix-source.tar.gz.sha256 .local/deploy/nix-data.db .local/deploy/nix-data.db.sha256 hanifsr@100.80.201.22:~/
```

Arsip source mengecualikan `.env`, private key, database, dependency, dan output build Windows. Snapshot SQLite terpisah berisi akun, sesi, dan data workspace privat; jangan menaruhnya di direktori web atau Git. Ekspor memakai online backup, mengubah journal hanya pada salinan agar mandiri, dan memeriksa integritas serta foreign keys. Ekspor lagi jika ada perubahan lokal yang ingin ikut dipindahkan.

Di terminal SSH Ubuntu sebagai `hanifsr`, tanpa `sudo`:

```bash
umask 077
cd ~
chmod 600 nix-data.db
sha256sum -c nix-source.tar.gz.sha256
sha256sum -c nix-data.db.sha256
nix_stage=$(mktemp -d "$HOME/nix-deploy.XXXXXX")
tar -xzf "$HOME/nix-source.tar.gz" -C "$nix_stage"
cd "$nix_stage/nix-source"
node deploy/preflight.mjs
```

Jika checksum gagal, berhenti dan upload ulang. Kirim output JSON preflight untuk memilih port dan cara routing yang sesuai. Pemeriksaan ini tidak memasang paket atau mengubah service/config/database. Ia memeriksa runtime, port, kapasitas build saat itu, status Gateway/Telegram, serta ringkasan route Apache/Cloudflare tanpa mencetak token atau konfigurasi lengkap. Nilai `null`/tidak terbaca perlu pemeriksaan lanjutan; hasil parser bukan bukti seluruh konfigurasi sudah dipahami. Ketersediaan port harus diperiksa lagi menjelang start service.

**Hasil inspeksi pengguna sudah diterima:** domain yang dipilih `nix.nifserver.cloud`, dengan service URL Tunnel existing `http://127.0.0.1:8090`. Port 8090 dan 4100 sedang dipakai. Port 3200/4200 bebas pada snapshot; template kini memakai keduanya sebagai kandidat. Identifikasi pemilik listener 8090 sebelum menentukan ingress; jangan mematikan listener atau memasang Nix pada port tersebut secara paksa. `sudo ss -ltnp '( sport = :8090 )'` menampilkan proses/pid tanpa argument command yang dapat memuat secret.

Route Tunnel tersebut dilaporkan pengguna; konfigurasi Tunnel tidak terbaca oleh preflight. Jangan membuat route/domain baru. Bila 8090 milik reverse proxy existing, tinjau konfigurasi proxy khusus hostname tersebut sebelum perubahan. Bila perlu mengganti service URL Tunnel, persiapkan perubahan konkret dan minta persetujuan sesuai [AGENTS.md](../AGENTS.md). Memasang Nix di port bebas tidak otomatis membuat route 8090 menuju Nix.

## 2. Direktori dan konfigurasi baru

Pemilik port 8090 sudah dikonfirmasi sebagai `nifhost-gateway.service` (`/usr/bin/node`, cwd `/`). Pertahankan service tersebut. Jalur Nix yang disiapkan: dashboard loopback 3200, backend 4200, origin HTTPS `nix.nifserver.cloud`. Pengguna sudah mengubah service URL khusus route tersebut ke `http://127.0.0.1:3200`; tidak perlu meminta persetujuan ulang atau mengubah Apache untuk route langsung ini. Keberhasilan akses masih harus diuji setelah Nix aktif. Riwayat route 8090 pada bagian inspeksi di atas adalah kondisi sebelum perubahan pengguna.

Script [install-first.sh](install-first.sh) menjalankan persiapan direktori, impor snapshot, install dependency, migrasi/seed, build, dan render unit dari arsip yang sudah diunggah. Script mandiri dapat diunggah terpisah; arsip awal yang memakai contoh env lama tetap dapat dipakai karena script membuat env shared dengan domain/port terbaru. Jalankan sebagai `hanifsr` dengan `bash ~/nix-install-first.sh`, tanpa sudo di depan bash. Password sudo lokal diperlukan hanya saat membuat root direktori baru; jangan kirim ke chat. Script menolak instalasi existing dan tidak mengaktifkan service/routing. Jika gagal, berhenti dan tinjau error; jangan menghapus root/data atau mengulang paksa. Penanda suksesnya `NIX_BUILD_READY`.

Paket script terpisah di `.local/deploy/nix-install-first.sh` disertai `.sha256`. Upload keduanya ke home server, lalu jalankan `cd ~` dan `sha256sum -c nix-install-first.sh.sha256 && bash nix-install-first.sh`. Artefak source/snapshot lama di home tetap dipakai dan checksum keduanya diperiksa lagi oleh script. Transfer ulang arsip source tidak diperlukan untuk langkah ini.

Setelah laporan ditinjau, gunakan layout berikut. Jalankan sebagai user OpenClaw yang sama agar tidak memakai profil Gateway lain.

```text
/opt/nifserver-ai/
  releases/<release-id>/   source + dependency/build Linux
  current -> releases/<release-id>
  shared/.env             konfigurasi produksi privat
  shared/data/nix.db      database yang tetap dipakai antar-release
  shared/data/openclaw/   identitas perangkat Nix khusus server
```

Untuk instalasi pertama saja: pastikan `/opt/nifserver-ai` dan unit `nix-backend`/`nix-dashboard` belum ada. Jika sudah ada, hentikan langkah instalasi pertama dan gunakan prosedur pembaruan dengan backup. Jangan mengubah kepemilikan direktori existing atau menimpa database produksi.

Buat root baru dengan pemilik `hanifsr` dan mode 750, lalu subdirektori `releases` dan `shared/data` (data mode 700). Salin source hasil ekstraksi ke release baru, jangan menyalin `node_modules` atau `.next` dari Windows. Buat symlink `current` hanya jika belum ada. Hindari `sudo npm`; perintah aplikasi dijalankan sebagai pemilik direktori.

Salin [production.env.example](production.env.example) menjadi `shared/.env` **hanya bila belum ada**, mode 600. Tetapkan port bebas yang terverifikasi. `PUBLIC_APP_URL` harus origin HTTPS final; `BACKEND_INTERNAL_URL` harus sama dengan host/port backend dan ditentukan sebelum build. Dashboard dan backend bind `127.0.0.1`, Gateway tetap `ws://127.0.0.1:18789`.

Impor `~/nix-data.db` ke `shared/data/nix.db` mode 600 hanya jika database produksi belum ada dan kedua service Nix belum berjalan. Akun lama ikut snapshot; **jangan jalankan `owner:create` untuk meresetnya**. Jika memilih database kosong tanpa impor, akun dibuat satu kali dengan CLI interaktif setelah migrasi.

## 3. Install dan build pada Linux

Perintah berikut dari root release, setelah direktori/env/data di atas benar. Node harus seri 22 minimal 22.13 atau seri 24; jangan mengganti runtime OpenClaw secara otomatis. `npm ci --include=dev` diperlukan karena build memakai TypeScript/Prisma. Jika native SQLite tidak memiliki prebuilt binary, inspeksi error dahulu sebelum memasang compiler tambahan.

```bash
npm ci --include=dev
node deploy/run-with-env.mjs /opt/nifserver-ai/shared/.env -- npm run db:generate
node deploy/run-with-env.mjs /opt/nifserver-ai/shared/.env -- npm run db:backup
node deploy/run-with-env.mjs /opt/nifserver-ai/shared/.env -- npm run db:migrate
node deploy/run-with-env.mjs /opt/nifserver-ai/shared/.env -- npm run db:seed
node deploy/run-with-env.mjs /opt/nifserver-ai/shared/.env --heap-mb=768 -- npm run build
```

`db:backup` mengasumsikan database sudah diimpor/ada. Pada instalasi kosong, lewati backup pertama sebelum migrasi. Setiap perintah harus sukses sebelum lanjut. Batas heap 768 MiB adalah anggaran awal per proses Node, bukan batas total build atau jaminan cukup RAM. Tinjau hasil preflight sebelum build; jika kapasitas kurang, gunakan mesin build Linux yang kompatibel. Jangan menghentikan Gateway atau dashboard existing untuk membebaskan RAM.

Wrapper membaca `.env` sebagai data dan tidak mencetak isinya. Jangan memakai `source .env`. Konfigurasi release tidak boleh mempunyai `.env` lain yang menimpa environment shared. Perubahan alamat rewrite backend memerlukan build ulang.

## 4. Token dan identitas Gateway

Reuse token existing melalui input tersamarkan. Dari direktori shared, CLI akan membackup `.env` sebelum menambahkan nilai koneksi. Ia tidak mengubah Gateway atau bot:

```bash
cd /opt/nifserver-ai/shared
../current/node_modules/.bin/tsx --env-file-if-exists=.env ../current/scripts/setup-openclaw.ts
cd /opt/nifserver-ai/current
node deploy/run-with-env.mjs /opt/nifserver-ai/shared/.env -- npm run openclaw:check
```

Isi URL `ws://127.0.0.1:18789`, bukan IP publik/Tailscale: aplikasi sekarang berada di server Gateway yang sama. Token diambil sendiri dari instalasi existing dan tidak dikirim ke chat. Private key Nix Windows tidak dipindahkan; probe server membuat identitas perangkat baru di shared/data. Jika pairing/read grant diperlukan, tinjau diagnosis serta device ID melalui [panduan OpenClaw](../docs/OPENCLAW-SETUP.md), tanpa menonaktifkan autentikasi. `CONNECTED` membuktikan akses baca; worker eksekusi tugas belum tersedia.

## 5. Service Nix terpisah

Jika domain menampilkan 502 setelah route diubah ke 3200, penyebab perlu dikonfirmasi dari service/HTTP loopback. Installer hanya melakukan build; ia memang tidak menyalakan Nix. [activate.sh](activate.sh) memeriksa build/template, menolak unit existing yang berbeda atau symlink/lokasi lain, memasang dua unit Nix baru saja, lalu mengaktifkan dan memeriksa health backend/login dashboard. Jalankan sebagai `hanifsr`; tidak ada perubahan Cloudflare/Apache/Nifhost/OpenClaw. Jika muncul `BUILD_BELUM_SIAP`, kirim error/output installer terlebih dahulu, jangan jalankan installer pertama ulang secara paksa. HTTP internal 200 belum membuktikan HTTPS/login akun berhasil; uji domain setelah kedua service aktif.

Di root release, render memakai executable Node server yang benar:

```bash
node deploy/render-units.mjs
```

Baca kedua file di `deploy/generated/`. Template adalah **systemd user units** untuk `nix-backend.service` dan `nix-dashboard.service`; tidak mengelola OpenClaw, Apache, atau cloudflared. Environment di shared/.env, working directory current, dashboard loopback. Generator menolak menimpa output existing.

Setelah ditinjau, pasang hanya dua unit Nix baru ke `~/.config/systemd/user/`, mode 600. Jika nama unit sudah ada, backup dan tinjau perbedaannya terlebih dahulu. Jalankan `systemctl --user daemon-reload` lalu `systemctl --user enable --now nix-backend.service nix-dashboard.service`. Jika linger belum aktif, verifikasi kebutuhan `loginctl enable-linger hanifsr` agar proses user tetap hidup setelah logout; jangan mengubah layanan existing.

Uji status/log dua unit Nix, health backend `/healthz`, login dashboard `/login`, API tanpa sesi yang harus ditolak, serta GLB statis dari loopback port yang dipilih. Gunakan `journalctl --user -u nix-backend -u nix-dashboard -n 50 --no-pager` untuk diagnosis lokal; jangan memublikasikan seluruh log/config.

## 6. HTTPS dan verifikasi akhir

[Contoh vhost](apache-nix.nifserver.cloud.conf.example) hanya bahan tinjauan, bukan konfigurasi siap dipasang sebelum diketahui ingress existing. Gunakan hostname `nix.nifserver.cloud` yang sudah dibuat pengguna, pertahankan `panel.nifserver.cloud`, dan backup konfigurasi yang akan berubah. Contoh port Apache 80 bukan hasil verifikasi listener; jangan mengubah Listen atau vhost existing tanpa inspeksi/persetujuan. Jangan meneruskan port Gateway atau backend ke internet.

Setelah perubahan routing disetujui dan diterapkan sesuai jenis Tunnel aktual, uji:

- HTTPS `nix.nifserver.cloud`, login akun yang diimpor, cookie Secure, kantor 3D/model, pembuatan tugas dan persistensi setelah restart dua service Nix.
- Pemeriksaan baca Gateway dari backend server; employee tetap Unknown tanpa event terverifikasi.
- Dashboard `panel.nifserver.cloud` dan komunikasi Telegram existing tetap berjalan, termasuk saat Nix ditutup.
- Port aplikasi/Gateway hanya loopback; snapshot/env tidak bisa diakses melalui HTTP.

HTTP loopback berguna untuk health, tetapi login production memerlukan origin HTTPS final karena cookie Secure dan validasi Origin. Jangan melemahkan autentikasi untuk menguji HTTP.

## Update automation

Gunakan `deploy/update.sh` (artefak `nix-update.sh`) untuk instalasi Nix yang sudah ada, bukan install-first. Tidak mengimpor ulang database atau mengubah route/port; build dilakukan sebelum jendela backup/migrasi/restart Nix. Jalankan setup privat dan baca [panduan automation](../docs/AUTOMATION.md) setelah update. Artefak source Windows tidak mengandung dependency/build lokal atau credential.

## Pembaruan dan pemulihan

Backup SQLite secara online dan `.env`/unit/config yang terdampak sebelum perubahan. Buat release baru; shared/data dan shared/.env tetap dipakai. Jangan impor ulang snapshot laptop ke database produksi yang sudah memiliki data baru. Jalankan migrasi dengan backup dan service Nix dihentikan bila diperlukan; jangan menyentuh service lain.

Pertahankan release sebelumnya. Rollback kode melalui symlink current hanya setelah memastikan kompatibilitas schema; jangan otomatis menimpa database aktif dengan backup lama. Pemulihan data memerlukan rencana tersendiri agar tugas baru tidak hilang. Backup berkala dan restore drill belum dikonfigurasi.
