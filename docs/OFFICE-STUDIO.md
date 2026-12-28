# Office Studio Nix

Source 10 November 2026. Pembaruan kantor multi-role, briefing dan starter Obsidian dibuat di repository existing untuk deployment `nix.nifserver.cloud`. Tidak ada Site/cloud hosting baru, perubahan domain, port, Apache, Tunnel, Gateway atau bot.

## Pengalaman kantor

- Tujuh ruang peran sesuai konsep: Personal, Knowledge, Business, Social, Research, Work & Data, dan Growth. Ketujuh ruang ini memakai lima profil employee existing; Knowledge/Growth adalah spesialisasi profil Personal Assistant. Ini tidak membuat tujuh agent/proses/model independen.
- Scene mempunyai workstation, komputer, kursi, ruang rapat berpartisi kaca, tanaman dan lounge. Klik avatar/meja atau dock untuk membuka panel. Navigasi Kantor/Ruang rapat/Knowledge dan daftar non-3D tetap dapat diakses di ponsel dan lewat keyboard.
- Employee tambahan yang benar-benar ada di database mendapat posisi tambahan, bukan menumpuk pada meja Nix. Lounge dikosongkan bila posisi tambahannya dipakai. Profil baru tidak dibuat otomatis dari perkiraan kemampuan OpenClaw.
- Avatar duduk menghadap monitor saat role memiliki tugas RUNNING dan bukti status employee WORKING yang masih valid. Kaki ditekuk dan lengan berada di depan keyboard. Pause/reduced-motion mempertahankan pose duduk tanpa mengetik/berjalan.
- Antrean bukan bukti Working. Role lain yang berbagi profil tidak ikut Working hanya karena profil tersebut menjalankan tugas role berbeda. Unknown tidak ditebak menjadi Idle.
- Bukti lebih tua dari 60 detik menjadi Unknown. Disconnect SSE membersihkan Working/live meeting; timer lokal mengakhiri bukti yang kedaluwarsa tanpa polling jaringan tambahan.
- Gerakan ringan Unknown tetap dekoratif, tidak menghasilkan task/progres/riwayat. Canvas memakai demand rendering dan shared clock terbatas, berhenti saat tersembunyi/dijeda/reduced-motion.

## Panel dan data tugas

Panel tujuh role mengirim `nixRole` saat membuat tugas/rutinitas. Backend memvalidasi kecocokan employee. Drawer memakai `?role=` untuk tugas, hitungan, approval, proyek dan aktivitas yang relevan. Tugas lama tanpa role diperlakukan sebagai spesialisasi utama profilnya, bukan diduplikasi ke Knowledge/Growth. Tugas ber-role tidak dapat direassign ke employee yang tidak sesuai lewat editor umum.

Rutinitas semua role memakai scheduler existing. Laporan workspace standar hanya role Personal; role lain berupa instruksi rutin. Rutinitas Social tidak mengotorisasi publikasi. Tampilan scheduler tetap menunggu konfirmasi native dan perubahan memakai versi.

`GET /api/workspace` menyertakan `office.roles` dan `office.meetings`. Bukti tugas aktif dicari terpisah dari batas 100 tugas overview. Key role dan employee tetap dipertahankan; data credential Gateway/Threads tidak disertakan.

## Ruang rapat

Pemilik memilih minimal dua perspektif peran, topik, agenda dan data pendukung. `POST /api/office/meetings` memvalidasi session, CSRF, mapping, setup eksekusi/Telegram dan request UUID. Transaksi menyimpan satu Task source MEETING, satu Meeting, TaskEvent dan audit. Retry dengan UUID sama mengembalikan record yang sama; perubahan payload ditolak. Kegagalan audit membatalkan seluruh transaksi.

Briefing saat ini **satu sintesis Nix yang mewakili beberapa perspektif**, bukan percakapan tujuh agent independen. Prompt melarang dialog/kehadiran/persetujuan rekaan dan tindakan eksternal. Hasil berisi fakta vs asumsi, perspektif, usulan keputusan dan action items. Tidak ada tugas turunan, publikasi, atau outreach otomatis. Hasil tersimpan pada task dan memakai delivery Telegram pribadi existing.

Peserta virtual baru ditempatkan di ruang rapat ketika task briefing RUNNING dan status fasilitator terverifikasi. Selagi antre, kursi ruang rapat tidak diisi seolah rapat berjalan. Meeting tidak memiliki status operasional kedua; status berasal dari task dan bukti status fasilitator. Tidak ada agent yang memanggil rapat sendiri pada implementasi ini.

## Pimpinan, gestur, dan laporan hasil

Ruang CEO terpisah di sisi kanan ruang rapat dengan lantai, partisi, meja eksekutif dan avatar pemilik bernama sesuai akun login. Avatar ini representasi pemilik, bukan employee/model baru atau bukti kehadiran online. Navigasi **Ruang CEO**, label avatar pemilik dan notifikasi laporan membuka antrean yang sama, termasuk pada daftar non-3D dan ponsel.

Pose Thinking hanya ditampilkan jika tugas role RUNNING dan status THINKING masih valid. Working mempunyai gerakan mengetik dan jeda tangan ke dagu sebagai gestur dekoratif, tanpa mengganti status menjadi Thinking. Briefing live mempunyai satu gestur presentasi dan perspektif lain menyimak, dengan keterangan bahwa ini ilustrasi satu sintesis, bukan transkrip atau bukti agent benar-benar berbicara. Tidak ada suara, panggilan model, polling atau proses Gateway baru untuk animasi.

`office.reports` menyajikan maksimal 40 laporan tertua yang belum ditinjau, dari Task COMPLETED + SUCCEEDED dengan hasil tersimpan. Antrean berikutnya dimuat setelah laporan ditandai; snapshot hanya membawa kutipan maksimal 500 karakter, hasil lengkap dibuka melalui detail task. Status gagal, Unknown, antrean dan tugas selesai manual tanpa eksekusi sukses tidak membuat laporan. Timestamp menggunakan event AGENT_FINISHED/ROUTINE_FINISHED jika ada, atau timestamp record hasil.

Satu role yang bebas dari pekerjaan aktif maju melalui koridor ke ruang CEO membawa berkas dan gestur menyampaikan hasil. Pekerjaan aktif/antre dan briefing live didahulukan; laporan tetap menunggu tanpa memindahkan worker yang sedang bekerja. Setelah ditinjau, avatar kembali dan laporan berikutnya mendapat giliran. Semua ini visualisasi hasil database, bukan percakapan atau pengiriman baru. Reduced-motion/jeda menempatkan avatar langsung pada tujuan tanpa gerakan perjalanan.

**Sudah ditinjau** memanggil `POST /api/office/reports/:taskId/acknowledge` dengan hash revisi hasil. Session owner dan CSRF existing tetap berlaku. Transaksi menyimpan satu TaskEvent CEO_REPORT_ACKNOWLEDGED dan ActivityLog; replay idempoten, revisi berubah ditolak, kegagalan audit membatalkan pengakuan baca. Satu laporan per task. Tinjauan tidak mengubah status task, menjalankan AI, atau memberi persetujuan komunikasi/publikasi. Tidak diperlukan migrasi database tambahan untuk fitur CEO.

Pengujian `tests/office.test.ts` mencakup bukti Thinking, laporan sukses, penundaan worker aktif, otorisasi/CSRF, revisi hasil, idempotensi dan rollback audit. `tests/browser/office-ceo.spec.ts` memakai fixture untuk gestur, perjalanan, rapat, daftar/ponsel dan tinjauan; ini bukan pengujian agent live di server.

## Obsidian

Knowledge Center menyediakan penjelasan sumber kebenaran, checklist awal, sembilan folder dan dua unduhan. Starter ZIP berisi 23 Markdown umum/placeholder dari `docs/obsidian-vault/`. Folder produksi yang dipilih pemilik `/opt/nifserver-vault/`, belum dibuat/diinspeksi melalui server dari sesi ini.

`scripts/package-vault.mjs` membentuk ZIP dan guide saat root build, tanpa dependency baru. `scripts/setup-vault.mjs` default read-only; `--apply` hanya membuat file yang belum ada, dengan parent/notes tanpa symlink dan write eksklusif. Notes pemilik tidak diganti. Data task/approval/CRM/bukti publikasi tetap di SQLite. Template tidak mengaktifkan akses AI, sinkronisasi atau reminder. [Panduan](OBSIDIAN-GUIDE.md).

## Aktivasi dan verifikasi

Gunakan updater existing, backup database, migration `202611100001_office_meetings`, lalu build root dan restart dua service Nix. Jangan impor ulang database laptop. Reload browser setelah `NIX_UPDATE_READY`. Pembaruan visual ini tidak memerlukan perubahan OpenClaw/config Telegram.

Uji Kantor/Daftar dan pemilihan tujuh role; berikan satu tugas biasa ke Knowledge dan periksa `nixRole`. Periksa posisi duduk hanya ketika event worker nyata RUNNING/WORKING, lalu saat bukti berakhir. Siapkan satu briefing, verifikasi ID/task/status/delivery, dan baca hasil sebelum menerima usulan keputusan. Unduh ZIP Knowledge Center, buka Home.md, lalu isi empat catatan awal. Instalasi vault server mengikuti guide terpisah dan tidak menimpa notes.

Renderer mengisolasi label HTML pada portal tersendiri agar transisi ukuran/Daftar tidak mengganggu node Canvas. Pengujian visual memakai event fixture, bukan bukti agent live; tes backend terpisah memeriksa sumber bukti, pemisahan role, transaksi/rollback, deduplikasi dan izin. Referensi demand rendering: [React Three Fiber resmi](https://r3f.docs.pmnd.rs/advanced/scaling-performance).
