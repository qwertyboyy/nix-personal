# Database Nix

Antrean laporan CEO memakai Task COMPLETED/SUCCEEDED dan result yang tidak kosong. Endpoint tinjauan memvalidasi SHA-256 dari ID task, run ID dan hasil; satu event `CEO_REPORT_ACKNOWLEDGED` ber-ID deterministik serta satu ActivityLog ditulis dalam transaksi. Hanya laporan tanpa event tersebut yang masuk antrean (batch 40); pengakuan baca tidak mengubah Task.updatedAt/status/result dan tidak mengotorisasi publikasi. Tidak ada migrasi tambahan untuk fitur ini. Timestamp laporan memakai event penyelesaian bila tersedia. [Perilaku CEO](OFFICE-STUDIO.md#pimpinan-gestur-dan-laporan-hasil).

Migrasi aditif `202611100001_office_meetings` membuat Meeting dengan taskId unik, FK Task Restrict, topic, agenda, participants (JSON string divalidasi enum peran), createdAt dan indeks createdAt. Status/result/run/delivery tetap pada Task, bukan disalin sebagai status Meeting. Tidak mengubah token Threads, akun, tugas lama atau data vault. Pembuatan Meeting+Task+event+audit memakai satu transaksi dan clientRequestId Task untuk dedupe. [Ruang rapat](OFFICE-STUDIO.md).

Implementasi awal: SQLite, Prisma `7.10.1`, adapter `better-sqlite3`.

Migrasi `202611090001_threads_publishing` menambah `Task.threadsPublishRequested` default false dan outbox `ThreadsPublication`: taskId unik, FK task/account, snapshot akun/generation, username, teks, state, container/media ID, permalink, error tersaring, counter check dan timestamps. Indeks state/updatedAt serta userId mendukung worker. FK account Cascade menghapus metadata saat disconnect/deauthorize; task/instruksi/hasil tidak dihapus. Tugas lama tidak diotorisasi publikasi. Claim state memakai conditional update, request Meta di luar transaksi, dan hasil publish yang ambigu tidak diulang. [Runbook](THREADS-PUBLISHING.md).

Koneksi token dashboard Threads (9 November) memakai tabel existing dan transaksi Prisma, tanpa migrasi: verifikasi Meta/profile/posting, online backup dengan integrity check, upsert token AES-GCM serta metadata, lalu hapus pending OAuth pemilik. Race generation/penghapusan dan konflik account lintas pemilik menolak penyimpanan. Tool `--check` tidak membuka database. Kunci enkripsi existing tetap dipakai; backup token tetap memerlukan key yang sama. [Penggunaan](THREADS-SETUP.md).

Migrasi `202611080002_threads` menambah `ThreadsAccount` (satu koneksi per user, token terenkripsi/scopes/expiry/generation), `ThreadsOAuthState` (hash state/browser/session serta TTL 10 menit), dan `ThreadsDeletionReceipt` (hash kode konfirmasi, HMAC akun tanpa ID asli, TTL 30 hari). Relasi koneksi ke user dan pending OAuth memakai Cascade. Penghapusan koneksi tidak menghapus akun login, tugas, atau lead existing. Tidak ada penyimpanan hasil pencarian. Backup database harus dipasangkan dengan kunci enkripsi di shared `.env`; restore wajib menerapkan ulang penghapusan. [Rincian Threads](THREADS-SETUP.md).

## Lokasi dan migrasi

- Schema: `packages/database/prisma/schema.prisma`.
- Migrasi awal: `packages/database/prisma/migrations/202611060001_foundation/migration.sql`.
- Config CLI: `prisma.config.ts`.
- Generated client: `packages/database/src/generated/`, diabaikan Git dan dibuat lewat `npm run db:generate`.
- Default database: `file:./data/nix.db`, relatif terhadap root proyek. Semua script root harus dijalankan dari root proyek.
- Gunakan URL file absolut untuk service produksi agar lokasi database tidak bergantung pada working directory.

Deployment manual memakai `file:/opt/nifserver-ai/shared/data/nix.db`, terpisah dari release aplikasi. `npm run deploy:export-data` membuat snapshot privat mandiri dengan online backup, integrity/foreign-key check, dan checksum di `.local/deploy/nix-data.db`; akun pemilik ikut salinan. Impor hanya pada instalasi pertama ketika database produksi belum ada. Jangan menimpa database produksi saat pembaruan. Lihat [runbook](../deploy/README.md).

`npm run db:migrate` memastikan file SQLite tersedia lalu menjalankan `prisma migrate deploy`. Pembuatan file kosong menghindari kegagalan pembuatan file oleh schema engine yang ditemukan di Windows; perubahan schema tetap hanya melalui migrasi Prisma.

Koneksi runtime mengaktifkan WAL, foreign keys, dan busy timeout 5 detik. Relasi operasional memakai foreign key dengan delete Restrict; session/koneksi Threads memakai Cascade saat user dihapus. Endpoint penghapusan hanya untuk koneksi Threads, bukan akun login atau data tugas.

## Entitas

Catatan development 8 November: backup database aktual lokal berhasil, tetapi migrate deploy tertahan database lock; schema lama tetap utuh dan integrity OK tanpa record migrasi gagal. Hentikan dev runner lokal sebelum menerapkan migrasi baru. Updater produksi menghentikan backend Nix selama backup/migrasi; tidak menghapus atau mengimpor ulang data.

Migrasi `202611080001_automation` menambah AutomationSettings (namespace dan Telegram yang diotorisasi), Routine/RoutineRun, serta metadata request/antrean/job pada Task. Tugas existing mendapat executionState NONE sehingga tidak terpicu. Unique keys dan transaksi mencegah duplikasi. Migrasi diuji mempertahankan owner/task/audit existing; updater membackup database sebelum migrasi. Jangan impor ulang database laptop.

| Entitas            | Kegunaan                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------- |
| User, Session      | Pemilik, password hash, session hash, dan expiry                                         |
| Agent              | Employee logis, departemen, status, dan mapping agent OpenClaw                           |
| Project            | Pengelompokan tugas; schema tersedia, belum ada modul pengelolaan                        |
| Task               | Instruksi, assignment, prioritas, deadline, status, hasil, dan korelasi session/run      |
| TaskEvent          | Riwayat perubahan sebuah tugas                                                           |
| ActivityLog        | Audit workspace, termasuk login dan perubahan tugas                                      |
| Campaign           | Target pencarian prospek; schema tersedia                                                |
| Lead, LeadActivity | Data prospek, sumber, qualification, fakta/estimasi, dan pipeline; schema tersedia       |
| OutreachDraft      | Draft pendekatan dan status approval; schema tersedia                                    |
| Approval           | Tindakan yang diajukan, payload, relasi task/agent/draft, dan keputusan; schema tersedia |

Indeks tersedia pada status/waktu, foreign key, dan ID OpenClaw. `Task.openclawRunId` unik saat diisi. Session token hash dan email pemilik juga unik.

Schema CRM belum berarti workflow CRM sudah diimplementasikan. Validasi qualification, batas lead score 0–100, deduplikasi prospek, dan transisi pipeline harus dibuat sebelum endpoint CRM dibuka. Eksekusi tindakan eksternal yang memerlukan approval juga belum tersedia.

Pembaruan Core Workspace memakai schema yang sama tanpa migrasi baru. Workflow keputusan approval kini tersedia untuk draft manual yang terkait tugas; workflow CRM, OutreachDraft CRM, dan pengiriman eksternal tetap belum tersedia.

Kantor 3D memakai data yang sama tanpa migrasi tambahan atau penggantian database. Endpoint workspace employee membaca tugas/aktivitas/approval berdasarkan ID employee; hitungan meliputi seluruh record, dengan daftar terbaru dibatasi. Pilihan departemen Executive dan Analysis ditambahkan pada validasi profil (kolom database tetap string). Lima zona kantor adalah layout visual awal, tidak menulis ulang departemen yang sudah disesuaikan pengguna.

## Integritas tugas

Validasi API menolak field tambahan, employee yang tidak dikenal, prioritas yang tidak valid, judul terlalu pendek/panjang, deskripsi lebih dari 10.000 karakter, dan deadline yang bukan ISO datetime. Pembuatan Task, TaskEvent, dan ActivityLog berada dalam satu transaksi. Tes sengaja menggagalkan insert audit untuk memastikan Task ikut rollback.

Seed hanya membuat lima profil jika ID belum ada, mempertahankan konfigurasi profil yang sudah tersedia, dan tidak membuat tugas, hasil AI, aktivitas palsu, atau akun default.

Edit task, profil employee, permintaan approval, dan keputusan approval juga mengikat perubahan data dan audit dalam transaksi. Edit parsial tidak menghapus field yang tidak dikirim; save tanpa perubahan tidak membuat event palsu. Riwayat reassignment mencatat employee asal/tujuan. Version check menolak edit berdasarkan data lama, dan replay keputusan approval ditolak.

Payload Approval saat ini menyimpan JSON versi 1 dengan `target`, `content`, `taskTitle`, dan `taskUpdatedAt`. Hash payload dihitung saat pembacaan untuk mengikat keputusan ke konten yang ditinjau. Tidak ada token atau credential pengiriman di payload tersebut. Keputusan APPROVED mengisi `approvedAt`; keputusan lain memiliki jejak waktu pada event/audit. Pengiriman dan penandaan konsumsi approval masih perlu dirancang sebelum konektor eksternal aktif.

## Backup dan pemulihan

Jalankan `npm run db:backup`. Script memakai SQLite online backup, aman untuk mengambil snapshot saat WAL aktif, lalu memeriksa `integrity_check`. Nama output memiliki timestamp dan suffix acak, tanpa menimpa backup lama. Backup berisi data sensitif; batasi izin folder dan simpan salinan di luar server sesuai kebutuhan.

Untuk restore, hentikan backend, simpan backup file database saat ini beserta file WAL/SHM yang terkait, pilih salinan yang lolos pemeriksaan integritas, lalu pulihkan sebagai file database konfigurasi. Pastikan tidak ada WAL/SHM lama yang diterapkan ke file hasil restore. Jalankan pemeriksaan migrasi dan uji login/data sebelum membuka layanan kembali. Operasi restore produksi belum dijalankan pada sesi ini dan harus mengikuti aturan backup serta persetujuan perubahan produksi.

Backup otomatis, retensi backup, enkripsi backup, dan backup Vault masih merupakan pekerjaan berikutnya.

Identitas perangkat konektor Nix disimpan terpisah di `data/openclaw/device-identity.json`, bukan tabel SQLite atau identitas OpenClaw server. File private key ini perlu ikut backup konfigurasi privat; backup SQLite saja tidak mencakupnya. Jangan hapus/ganti key untuk mengatasi kesalahan koneksi karena perubahan identitas dapat memerlukan pairing ulang.
# Telegram roles — migrasi aditif 202611090002

`Task.nixRole` dan `Routine.nixRole` nullable menyimpan salah satu tujuh peran konsep tanpa mengubah relasi employee lama. `Task.telegramDeliveryRequested` dan `Task.threadsDraftRequested` default false, sehingga tugas lama tidak memperoleh izin/delivery tambahan. `TelegramCommandReceipt` menyimpan request UUID unik, fingerprint SHA-256 dan jawaban mutasi; receipt dan efek database commit bersama untuk retry idempoten. Tidak ada migrasi data/token akun atau publikasi otomatis atas draft lama. Receipt dipertahankan agar replay lama tidak mengulang efek. Migrasi dilakukan melalui Prisma dan prosedur backup existing. [Alur command](TELEGRAM-COMMANDS.md).

