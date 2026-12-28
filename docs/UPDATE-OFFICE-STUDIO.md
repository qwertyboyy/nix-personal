# Update Office Studio dan pasang starter Obsidian

Paket terbaru juga menambahkan demo tampilan publik di `/public`, tanpa migrasi tambahan. Setelah updater selesai, cek `https://nix.nifserver.cloud/public` dari incognito; pastikan label demo, simulasi dan daftar peran dapat dipakai tanpa login. `/` dan API workspace tetap pribadi. [Rincian](PUBLIC-OFFICE.md).

Paket terbaru juga mencakup ruang CEO, gestur berpikir/presentasi dan laporan hasil. Fitur CEO tidak membutuhkan migrasi baru; migrasi Meeting tetap diperlukan bila Office Studio sebelumnya belum terpasang. Setelah update, cek **Ruang CEO**, selesaikan satu tugas eksekusi nyata, baca hasilnya, lalu pilih **Sudah ditinjau**. Verifikasi laporan tidak kembali setelah refresh. Ini tidak menjalankan model atau memberi izin publikasi.

Untuk instalasi Nix existing di `nix.nifserver.cloud`. Source lokal diuji; panduan ini belum dijalankan ke server oleh sesi pengembangan. Tidak memasang Gateway/bot/service monitoring baru. Akun, tugas, token Threads dan shared environment tetap memakai instalasi existing.

## 1. Upload dari PowerShell laptop

```powershell
cd "D:\6. Person\Fi\Project\Nix"
scp .local/deploy/nix-source.tar.gz .local/deploy/nix-source.tar.gz.sha256 .local/deploy/nix-update.sh .local/deploy/nix-update.sh.sha256 hanifsr@100.80.201.22:~/
ssh hanifsr@100.80.201.22
```

Aktifkan koneksi privat Tailscale yang sudah dipakai. Tidak mengunggah database laptop atau `.env` untuk update ini.

## 2. Periksa instalasi existing dan jalankan updater

Di SSH sebagai `hanifsr`, periksa ringkasan preflight existing. Cocokkan port 3200/4200, service Nix dan routing yang sudah terpasang; listener Nix pada port existing memang diharapkan. Jika konfigurasi berbeda dari instalasi sebelumnya, tinjau sebelum update.

```bash
node /opt/nifserver-ai/current/deploy/preflight.mjs
cd ~
sha256sum -c nix-update.sh.sha256 && bash nix-update.sh
```

Updater membangun release baru sebelum jendela stop backend Nix, membackup database, menerapkan migrasi (termasuk `202611100001_office_meetings`), mengganti current dan merestart dua service Nix. Tidak mengimpor data laptop atau mengubah konfigurasi OpenClaw, Telegram, Apache, Cloudflare atau port. Tunggu `NIX_UPDATE_READY`; jika gagal, simpan release/shared data dan tinjau error, jangan restore database atau menjalankan installer pertama secara paksa.

## 3. Verifikasi kantor

Reload penuh browser pada `https://nix.nifserver.cloud` dan login bila sesi sudah habis.

- Ada tujuh ruang peran, navigasi Kantor/Ruang rapat/Knowledge dan daftar fallback.
- Klik Knowledge, beri tugas teks sederhana, pastikan tersimpan dengan role knowledge dan tidak muncul sebagai tugas Growth.
- Jika eksekusi automation aktif, tunggu bukti worker sebelum memeriksa pose duduk/typing. Task antre tidak cukup. Bukti kedaluwarsa kembali Unknown.
- Ruang rapat: isi topik, minimal dua perspektif, dan data/agenda. Setelah diterima, cek ID tugas. Avatar hanya berkumpul saat briefing betul-betul RUNNING dengan bukti fresh. Baca hasil notulen; usulan keputusan belum menjadi keputusan pemilik.
- Knowledge Center: unduh ZIP dan guide, periksa Home.md serta folder 00-System sampai 99-Archive.
- Pastikan alur Threads existing masih dapat dibuka. Pembaruan ini tidak mengotorisasi publikasi baru.

Ini satu sintesis briefing lintas perspektif, bukan rapat otonom tujuh agent independen. Belum ada akses AI atau sinkronisasi vault otomatis.

## 4. Siapkan vault yang dipilih

Pemilik memilih `/opt/nifserver-vault/` dan menyatakan vault belum ada. Tetap inspeksi dahulu:

```bash
node /opt/nifserver-ai/current/scripts/setup-vault.mjs
```

Jika inspeksi sukses, pastikan path sesuai dan tinjau jumlah file existing/missing. Buat direktori baru bila memang belum ada:

```bash
if [ ! -e /opt/nifserver-vault ] && [ ! -L /opt/nifserver-vault ]; then
  sudo install -d -m 0700 -o "$(id -un)" -g "$(id -gn)" /opt/nifserver-vault
fi
node /opt/nifserver-ai/current/scripts/setup-vault.mjs --apply
```

Installer hanya membuat catatan yang belum ada. Ia menolak symlink dan tidak mengganti catatan pemilik. Script tidak memberi agent izin filesystem atau mengubah workspace OpenClaw.

Isi IDENTITY, PREFERENCES, GOALS dan satu PROJECT terlebih dahulu; selanjutnya SKILLS dan SERVICES. [Panduan isi semua folder](OBSIDIAN-GUIDE.md). Unduhan ZIP di laptop merupakan salinan mandiri; tentukan salinan kerja/sinkronisasi privat tersendiri sebelum menganggapnya sama dengan file server.
