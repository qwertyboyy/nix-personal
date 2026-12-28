# Status Implementasi

10 November 2026 — Office Studio: tujuh workstation konsep dan posisi employee tambahan, pose duduk/keyboard berdasarkan bukti role-scoped, ruang rapat untuk briefing beragenda/notulen, rutinitas semua role, serta Knowledge Center. Meeting disimpan relasi satu Task, memakai satu sintesis lintas perspektif; tidak ada rapat otonom atau tujuh agent independen. Source memisahkan pekerjaan role yang berbagi profil dan membersihkan bukti yang stale tanpa polling baru. Portal label khusus memperbaiki error DOM ketika beralih Daftar/resize.

Pemilik mengonfirmasi belum punya vault dan memilih `/opt/nifserver-vault/`. Starter berisi 23 catatan/template dan sembilan folder, panduan pengisian, ZIP unduhan, serta installer inspect-first/non-overwrite yang diuji menjaga catatan pemilik. ZIP berhasil diekstrak ulang dan 23 file cocok dengan sumber. Template/installer tidak memberi akses AI atau sinkronisasi vault. Server/vault belum diubah dari sesi ini; deploy memakai updater existing dan migration `202611100001_office_meetings`. [Perilaku/batas](OFFICE-STUDIO.md), [update dan pemasangan](UPDATE-OFFICE-STUDIO.md).

Verifikasi akhir Office Studio: 119 tes backend/utilitas lulus, 7 skenario browser terkait lulus pada run akhir masing-masing (kantor, mobile/fallback, gerakan, briefing/vault, automation, Threads baca/publish), 6 tes deployment lulus, TypeScript/lint/Prisma validate/build produksi dan smoke backend produksi lulus. Upgrade migrasi mempertahankan owner, tugas, audit dan token Threads lama, serta menghasilkan tabel Meeting kosong. Browser menguji event fixture dan transport API mock; bukan bukti Gateway/Meta live. Error DOM transisi 3D/Daftar diperbaiki dengan portal label tersendiri; fixture publishing diperbarui untuk query role. Run browser final keluar sukses; warning deprecation Three.Clock library masih muncul tanpa pageerror pada skenario akhir. Preview screenshot memakai data tes.

10 November 2026: pengguna melaporkan menu `/` tidak muncul dan `/nix` ditanggapi seperti chat AI biasa. Source manifest plugin awal belum mendeklarasikan aktivasi startup/channel. Manifest dikoreksi menjadi `activation.onStartup: true`, `onChannels: ["telegram"]` berdasarkan kontrak resmi tag v2026.10.7. Ini memperbaiki kekurangan metadata lokal; status plugin/config/menu live masih perlu diperiksa. Tidak ada perubahan bot token, pairing, native-menu settings, Gateway atau database server dari sesi ini.

Pembaruan 9 November 2026: pengguna mengonfirmasi membaca akun dan posting Threads berhasil. Source lokal kini mencakup plugin command Telegram untuk tujuh peran `konsep.md`, penugasan/hasil bersama dashboard, rutinitas semua peran, review approval, serta draft/publish Threads terikat review hash. Bridge hanya Unix socket privat, tanpa bot/port/token baru. Migrasi aditif `202611090002_telegram_roles` belum diterapkan pada database produksi dari sesi ini. SSH ditolak sehingga plugin/menu/delivery live belum diverifikasi. [Fitur, batas, dan aktivasi](TELEGRAM-COMMANDS.md).

Verifikasi command: 109 tes backend lulus (termasuk 11 tes/subtes Telegram), 6 tes deployment lulus, TypeScript/lint/Prisma validate/build produksi lulus, serta smoke backend produksi lulus. Uji migrasi upgrade tambahan memastikan owner, task, audit dan token Threads lama dipertahankan; field role/delivery/draft baru tetap null/false dan receipt awal kosong. Transport plugin diuji melalui socket aktual Windows named pipe; permission/ownership Unix socket dan menu/delivery bot Linux masih memerlukan uji host target. Tes memakai fixture, tanpa publikasi Meta nyata.

Tanggal: 9 November 2026. Foundation, Core Workspace, kantor 3D, dan integrasi baca Threads sudah dijalankan pengguna; login serta pencarian posting sendiri berhasil. Source mencakup eksekusi native OpenClaw, rutinitas/laporan Telegram 08.00 WIB, SSE, dan kini publikasi teks Content Creator. Bukti run/delivery automation produksi dan publikasi nyata masih perlu dikonfirmasi; publikasi baru belum dideploy dari sesi ini.

Kantor 3D tetap layar utama dengan kontrol kontekstual employee. Antrean dan rutinitas source terbaru memakai scheduler existing; lihat [AUTOMATION.md](AUTOMATION.md).

Update Threads 9 November: pengguna mengonfirmasi connected melalui tool token manual terbaru, kemudian pembacaan dan pencarian posting akun sendiri berhasil. Diagnosis sebelumnya membuktikan token valid, profil cocok, app credential dan app-authenticated debug berhasil HTTP 200, tetapi respons tidak menyertakan `app_id`. Parser lama telah diperbaiki. Refresh nyata dan Advanced Access belum dikonfirmasi. Kegagalan perluasan token OAuth HTTP 400 / Meta 200 tetap terpisah. Angka tes dan keterangan belum-deploy pada snapshot berikut merupakan riwayat sebelum laporan ini.

Verifikasi perbaikan token: tes regresi gagal dengan TOKEN_EXTENSION_FAILED sebelum parameter GET diperbaiki, kemudian 19 tes Threads lulus. Fixture kini menolak token GET yang hilang, memeriksa host canonical, autentikasi debug dengan token pengguna, refresh, dan sanitasi exception yang mengandung URL rahasia. TypeScript, lint, build produksi, enam tes deployment dan smoke produksi lulus. Tidak ada perubahan schema, environment pengguna atau credential; API Meta nyata hanya dibuktikan oleh log kegagalan pengguna di atas.

## Tersedia

- 9 November, penyederhanaan kantor sesuai arahan terbaru: scene open-plan lima meja, manusia prosedural berwarna, gerak ambient dan sapaan saat dipilih, klik avatar/meja, nameplate ringkas, jeda gerakan, reduced-motion dan penghentian timer saat tersembunyi. Default tidak mengunduh GLB; status backend tetap sumber kebenaran. Source belum diupdate ke server dari sesi ini.

Verifikasi kantor/prompt: delapan tes browser lengkap lulus, termasuk perbandingan gambar Canvas yang bergerak vs benar-benar berhenti saat jeda, perubahan preferensi reduced-motion, klik area meja, mobile, WebGL unavailable/context loss, serta alur workspace/Threads existing. Dua puluh enam tes automation/publishing terkait lulus, termasuk prompt text-only tanpa instruksi bertentangan. TypeScript, lint, build produksi, enam tes deployment, dan smoke backend produksi lulus. Satu uji klik awal gagal karena koordinat pengujian berada di luar target; koordinat pad meja diperbaiki dan suite akhir lulus. Warning Three.Clock/React saat unmount HTML/context loss masih terlihat, tanpa pageerror atau kegagalan suite akhir. Hasil software WebGL desktop bukan benchmark GPU ponsel nyata.

- Tindak lanjut tugas posting: pengguna mengonfirmasi memakai Beri tugas biasa. UI Content Creator diperjelas menjadi Buat draf vs Buat & posting. Jalur publishing memakai prompt model khusus penulisan JSON yang menjelaskan backend sebagai penerbit, tanpa menambahkan tools/credential ke OpenClaw. Tugas gagal lama tidak dijalankan ulang otomatis.

- 9 November, posting langsung sesuai instruksi pengguna: Content Creator menangkap otorisasi satu tugas ke akun/version yang ditampilkan; backend outbox membuat container, memeriksa kesiapan/kuota, lalu menerbitkan. Model hanya menghasilkan JSON teks tanpa token/tools publikasi. Hasil publish ambigu/crash dipulihkan lewat pemeriksaan status, tanpa retry POST. Tugas baru COMPLETED setelah Meta mengonfirmasi. Schema baru `202611090001_threads_publishing`; source/UI, kebijakan publik dan runbook diperbarui. Belum dideploy atau mengirim posting nyata. [Aktivasi](THREADS-PUBLISHING.md).

Verifikasi publikasi: suite backend 96 tes lulus; setelah penambahan diagnosis numerik, 16 tes publikasi terkait lulus. Dua tes Playwright Threads lulus dengan exit 0, termasuk scope/opsi posting yang eksplisit dan tampilan permalink. TypeScript, lint, Prisma validate, build produksi, enam tes deployment, dan smoke backend produksi lulus. Migrasi diuji dari database foundation berisi akun/tugas/audit, kemudian token Threads existing: semua dipertahankan dan tugas lama tetap tidak diotorisasi publikasi. Semua request publish memakai transport fixture, tanpa publikasi ke Meta nyata. `.env` pengguna tidak diubah.

Pengguna sudah mengonfirmasi posting uji milik sendiri muncul pada pencarian Nix. Itu membuktikan pembacaan/pencarian own-posts; tidak membuktikan Advanced Access atau izin publish. Sebelumnya koneksi pernah berubah setelah re-login; penyebab perubahan data server belum diketahui.

- 9 November, tindak lanjut koneksi: pengguna melaporkan status belum terhubung setelah mencoba login ulang. Penyebab perubahan data di server belum terverifikasi; source lokal sudah mempertahankan token lama saat begin/gagal/batal OAuth. UI diperjelas dengan Cek status koneksi tanpa OAuth, login ulang lewat Ubah akun atau izin dengan konfirmasi, dan konfirmasi penghapusan. Halaman hasil login tidak lagi mengasumsikan koneksi lama terhapus. Pemulihan tetap melalui tool token manual; perubahan UI belum dideploy dari sesi ini.

Verifikasi tindak lanjut: 32 tes Threads/tool lulus, termasuk regresi koneksi lama yang tetap readable setelah pembatalan, kegagalan exchange dan debug. Skenario Playwright terkait lulus: cek status tidak memulai OAuth, login ulang memerlukan aksi eksplisit, koneksi tetap ditampilkan saat start login gagal, dan penghapusan memerlukan konfirmasi. TypeScript, lint, build produksi, enam tes deployment, dan smoke backend produksi lulus. Pemulihan koneksi server setelah laporan ini belum dikonfirmasi pengguna.

Catatan runner browser Windows: percobaan pertama gagal karena fixture memakai field `message` alih-alih `error`, lalu fixture dikoreksi. Run ulang mencetak `ok 1` untuk skenario, tetapi proses menggantung saat teardown web server dan dihentikan dengan Ctrl+C; ini bukan exit sukses seluruh runner. Tidak ada perubahan test infrastructure atau proses dev pengguna.

- 9 November, perbaikan berdasarkan diagnosis nyata: debug wajib memakai app access token dari credential Nix; `app_id` opsional tetapi mismatch tetap ditolak. Jenis USER, validitas/expiry token dan data access, scope dasar, serta kecocokan profil tetap wajib. Penolakan credential/debug aplikasi tidak memakai fallback autentikasi user token. Tool portable membundel validator terbaru, sehingga dapat dipakai pada release server lama tanpa rebuild. Tidak ada perubahan schema, environment, Gateway atau Telegram.

Verifikasi: 21 tes Threads dan 10 tes tool lulus, termasuk respons tanpa `app_id`, mismatch, penolakan viewing app, scope/expiry/jenis token/profil salah, serta bundle yang diimpor di luar checkout dan self-check pada folder release tanpa source client. TypeScript, lint, build produksi, enam tes deployment, dan smoke backend produksi juga lulus. Tes memakai fixture. Pengguna kemudian mengonfirmasi connected di server; tampilan posting di panel dan refresh nyata belum dikonfirmasi.

- 9 November, tindak lanjut token manual: pengguna melaporkan TOKEN_DEBUG_FAILED tanpa detail HTTP/Meta. Tool portable menambahkan `--diagnose` untuk membedakan bentuk respons, validitas token, profil, credential aplikasi, dan autentikasi debug alternatif. Output dibatasi field/tipe/enum/boolean/kode dari daftar tetap; tidak ada nilai credential/identitas atau pesan mentah. Mode ini tidak membuka database dan belum dijalankan terhadap respons nyata pengguna. Validator produksi belum dilonggarkan berdasarkan dugaan.

Verifikasi mode diagnosis: 10 tes tool lulus, termasuk respons dengan field app_id tidak ada, respons yang sengaja berisi secret sebagai nilai/key, error API/transport, batas ukuran respons, dan preflight portable. TypeScript dan lint lulus. Tidak ada perubahan backend/frontend/schema pada penambahan mode ini.

- 9 November: pengguna mengonfirmasi threads_basic/tester, tetapi perluasan token OAuth masih gagal HTTP 400 / Meta 200. Tool koneksi menggunakan token dashboard resmi disiapkan sebagai alternatif pemilik; token diverifikasi terhadap aplikasi, profil, scope, expiry dan pembacaan posting, lalu dibackup/disimpan terenkripsi via Prisma. Tool terpisah dapat diunggah tanpa rebuild/restart. Belum dijalankan terhadap token nyata pengguna; tidak diklaim menyelesaikan penyebab OAuth/Advanced Access. [Panduan](THREADS-SETUP.md).

Verifikasi tool token: 7 tes utilitas lulus bersama 19 tes Threads yang relevan. Cakupan meliputi backup sebelum penyimpanan, penolakan token pendek/izin baca gagal, race disconnect/penghapusan, konflik lintas pemilik, output tanpa credential, check-only, dan preflight loader dari salinan file di luar checkout. TypeScript, lint, dan 6 tes deployment lulus. Artefak portable/checksum tersedia di `.local/deploy/nix-threads-token.mjs{,.sha256}`. Tidak ada perubahan frontend/schema atau pengujian token Meta pengguna dari sesi ini.

- Perbaikan diagnosis login Threads: callback tidak lagi menelan seluruh error menjadi pesan yang sama. Halaman hasil menampilkan reason yang diizinkan, backend hanya mencatat tahap serta kode HTTP/Meta numerik. Penukaran kode, perluasan token, app token, debug, identitas, sesi/cookie/state dan penyimpanan dibedakan tanpa melonggarkan verifikasi. Penyebab kegagalan pengguna belum diketahui; perlu update server dan satu percobaan baru untuk memperoleh reason aktual.

Verifikasi perbaikan diagnosis: 17 tes Threads dan satu tes browser terkait lulus, termasuk penolakan reason tak dikenal dan pembedaan lima tahap API tanpa refleksi credential. TypeScript, lint, build produksi dan smoke backend lulus. Smoke mengonfirmasi event diagnosis tercatat dan authorization code tetap tidak masuk log. Tidak ada migrasi, perubahan credential, atau perubahan server produksi oleh sesi pengembangan ini.

- Source integrasi Threads: OAuth terikat sesi, verifikasi token Meta, AES-GCM, refresh ringan, posting akun sendiri/pencarian kata kunci dengan permalink, dan hapus koneksi. Halaman privasi/penghapusan serta callback signed Meta dan paket App Review tersedia. Belum dideploy/terhubung ke Meta nyata; Advanced Access tidak diklaim. [Setup](THREADS-SETUP.md).

Verifikasi penambahan Threads: 63 tes backend keseluruhan lulus, termasuk 15 tes Threads; 6 tes browser keseluruhan lulus. Tes mencakup state/cookie/sesi OAuth, replay/expiry/app mismatch, penghapusan saat login berjalan, signature, token terenkripsi, isolasi koneksi pemilik, pagination aman, error/kuota Meta, serta setup env/backup. Browser memverifikasi kebijakan publik, panel Lead Researcher, hasil bersumber dan teks yang di-escape, empty state, penghapusan, serta viewport mobile. Fixture browser Threads memakai sesi pada database uji agar tidak menghabiskan kuota login skenario lain; proteksi login produksi tetap diuji.

TypeScript, lint, validasi Prisma, build produksi, enam tes deployment, dan smoke backend produksi juga lulus. Smoke memeriksa kode OAuth tidak masuk log request. Semua interaksi Meta pada tes memakai transport fixture; ini bukan bukti OAuth/refresh/deletion callback live atau persetujuan Meta. Warning Three.js/React pada simulasi context loss masih muncul sebagaimana pengujian kantor sebelumnya; tidak ada kegagalan tes akhir.

- Antrean persisten tugas baru, native cron idempoten, satu tugas langsung per waktu, correlation/hasil, status berdasar job/run, dan pemulihan ACK hilang tanpa duplikasi. Backlog lama memerlukan perintah eksekusi eksplisit.
- Rutinitas harian Nix, laporan database 08.00 WIB, Telegram pribadi tetap yang diotorisasi, pause/version check, dan history run idempoten.
- Tool cap Gateway untuk teks atau web research; tanpa exec/message/publikasi model. Reporter merupakan satu command tetap.
- SSE perubahan nyata, freshness Working, CLI automation setup/check, dan updater yang mempertahankan database/env.

- Struktur npm workspaces: dashboard, backend, shared, database, dan agent-integrations.
- Next.js/React/TypeScript/Tailwind, login dan kantor 3D sebagai layar utama tanpa sidebar.
- Lingkungan Three.js/R3F/Drei: lima zona, workstation, meeting room kaca, lounge, reception, tanaman, pencahayaan PBR, dan shadow browser.
- Lima model manusia rigged GLB lokal, sumber Quaternius CC0; bukan avatar kubus/voxel. Sumber/pipeline/ukuran dicatat di [3D-ASSETS.md](3D-ASSETS.md).
- Orbit/pan/zoom/reset kamera, fokus employee, nameplate dari status database, dock akses cepat, dan panel kontekstual.
- Fallback daftar untuk WebGL yang tidak tersedia, model/context gagal, atau pilihan pengguna; panel employee tetap berfungsi.
- Panel employee dari endpoint scoped: instruksi tugas, ringkasan, enam tugas terbaru, daftar/kanban lengkap, aktivitas, proyek terkait, profil, dan approval miliknya. Lonceng membuka approval global.
- Backend Fastify terpisah, validasi request, penanganan error, dan health endpoint.
- Konektor Gateway read-only, protocol 4 berdasarkan source OpenClaw v2026.10.7: handshake, health, dan agent tujuan. Endpoint owner-only, Origin/CSRF, body kosong, rate limit, batas waktu, single-flight, cache pendek, dan expiry satu menit.
- Indikator header kantor kini membuka pemeriksaan koneksi di desktop/HP; membedakan token belum diisi, tunnel/jaringan gagal, auth/pairing/scope ditolak, protokol tidak cocok, serta hasil kedaluwarsa. Pemeriksaan tidak mengubah status employee.
- CLI `openclaw:setup` dengan token tersamarkan, backup `.env` yang sudah ada, dan preservasi variabel; CLI `openclaw:check` dengan hasil tersaring. Tidak ada credential nyata dimasukkan dalam sesi implementasi.
- Database SQLite/Prisma, migrasi awal, WAL, foreign keys, indeks, dan seed lima employee.
- Setup satu akun pemilik lewat CLI interaktif, hash password, session database, login/logout, proteksi mutasi, dan pembatasan percobaan login.
- Profil employee dengan edit nama, jabatan, departemen, tanggung jawab, version check, dan audit; status Unknown tetap default.
- Buat/edit tugas dengan assignment, prioritas, deskripsi, deadline opsional, persistensi SQLite, dan perlindungan edit dari tab lama.
- Daftar tugas berpaginasi, pencarian dan filter, kanban dengan jumlah total per status, serta detail/hasil/riwayat tugas.
- Perubahan status manual yang diaudit; task terminal/eksekusi aktif dikunci, dan status IN_PROGRESS/FAILED tetap menunggu event engine.
- Overview dari database dan riwayat aktivitas workspace.
- Draft tindakan dari tugas, daftar/history approval, review tujuan/isi, persetujuan/penolakan, dan expiry jika konteks tugas berubah. Tidak ada pengiriman eksternal.
- Backup SQLite konsisten melalui online backup dan pemeriksaan integritas.
- Git diinisialisasi; belum ada commit yang dibuat.

## Belum tersedia

- Bukti eksekusi model/delivery Telegram baru di server; adapter/worker diuji fixture, update/setup server belum dijalankan.
- Sinkronisasi seluruh percakapan/command Telegram ke database; delivery hasil/rutinitas tersedia di source melalui channel existing.
- Perubahan tools/identitas global OpenClaw, dependency task, streaming token, dan drag-and-drop kanban.
- Penegakan/pemakaian approval pada jalur pengiriman tindakan eksternal.
- CRM/campaign/lead qualification/outreach operasional; baru schema database. Pencarian baca Threads manual tersedia di source, belum menyimpan lead atau memakai AI.
- Personal memory, reminders, jurnal, dan integrasi Obsidian.
- Orkestrasi multi-agent independen dan streaming token; SSE perubahan workspace tersedia.
- Animasi lengkap duduk/mengetik/berjalan, interaksi lounge/meeting berbasis run, kostum terpisah dengan simulasi kain, serta routing perpindahan avatar. Pose Unknown tetap netral; motion known-state hanya presentasi sederhana.
- Backup berkala/Vault, restore drill, dan hardening produksi lengkap. Login deployment sudah berhasil; persistensi setelah restart dan koneksi Gateway aplikasi server masih perlu diverifikasi.

Baseline infrastruktur masih memakai snapshot CLI pengguna. Setelah tunnel/token disiapkan pengguna, probe langsung 7 November 2026 pukul 23:41 Asia/Bangkok berhasil CONNECTED ke Gateway `2026.10.7`, protokol 4, dan agent `main`. Ini memperbaiki READ_ACCESS_DENIED akibat identitas perangkat belum disertakan: sekarang client menandatangani challenge dengan Ed25519 v3, memakai key Nix lokal yang persisten dan scope operator.read saja. Tidak ada config Gateway/Telegram yang diubah. [Panduan setup privat](OPENCLAW-SETUP.md) mencatat langkah dan batasnya.

## Verifikasi

Automation terbaru: 48 tes backend lulus, termasuk 9 tes automation/migrasi; 5 alur browser lulus termasuk form rutin/mobile dengan fixture scheduler. TypeScript/ESLint/build lulus. Pemeriksaan baca nyata mengonfirmasi scheduler aktif dengan dua job existing; tidak ada jadwal/model/pesan yang dijalankan atau diubah oleh pengujian ini.

Hasil deployment terbaru: pengguna mengirim backend 4200 HTTP 200, dashboard 3200 HTTP 200, serta kedua unit Nix `active`. Sesi pengembangan memverifikasi HTTPS `/login` 200, `/api/workspace` anonim 401, dan GLB Nix 200. Pengguna mengonfirmasi berhasil masuk kantor 3D memakai akun yang diimpor. Cloudflare 502 tidak muncul pada pemeriksaan tersebut. Panel existing merespons redirect 307; fungsi panel lain belum diuji. Gateway/Telegram preflight sehat sebelum deployment, tetapi probe aplikasi server dan uji Telegram setelah aktivasi belum dikonfirmasi.

Pembaruan routing 8 November 2026: pengguna menyatakan service URL Cloudflare `nix.nifserver.cloud` sudah diganti ke `http://127.0.0.1:3200`. Perubahan dilakukan pengguna; belum membuktikan proses Nix sudah aktif atau akses HTTPS/login berhasil. Hasil installer/build Ubuntu masih menunggu pengguna.

Persiapan deployment pada 8 November 2026: enam tes deploy lulus (eksklusi source dan penolakan credential tersalin, redaksi route, port sibuk, env produksi, unit Nix, serta verifikasi manifest installer terhadap tampering/path traversal). Sintaks Bash dan guard penolakan platform selain Linux diperiksa. TypeScript dan ESLint lulus; build produksi dan smoke test bundle backend sebelumnya lulus ulang. Snapshot database privat lolos integrity/foreign-key check dan berisi satu akun pemilik serta lima employee. Preflight Ubuntu dikirim pengguna: runtime cocok dan Gateway/Telegram sehat, port 8090 milik nifhost-gateway.service, port 3200/4200 tersedia saat diperiksa. Installer/build Ubuntu, unit Nix, dan routing HTTPS belum dijalankan/diverifikasi.

Pemeriksaan terakhir pada Windows / Node.js `24.11.1`:

| Pemeriksaan                          | Hasil                          |
| ------------------------------------ | ------------------------------ |
| TypeScript                           | Lulus                          |
| ESLint                               | Lulus, tanpa error/warning     |
| Prisma schema validate               | Lulus                          |
| Tes backend                          | 48/48 lulus                    |
| Playwright desktop/mobile            | 5/5 alur end-to-end lulus      |
| Build backend dan Next.js            | Lulus                          |
| Smoke test bundle backend production | Lulus                          |
| Audit dependency runtime             | 0 vulnerability saat diperiksa |

Tes browser terakhir selesai normal, termasuk pembersihan server tes. Pada sandbox Windows, runner memerlukan izin proses lokal agar Playwright dapat menyelesaikan cleanup. Screenshot baru di `test-results/`: `office-desktop.png`, `office-employee-desktop.png`, `office-mobile-employee.png`, `office-mobile-list.png`, dan `office-mobile-3d.png`; tidak dimasukkan ke Git.

Browser test memakai `.next-e2e/` dan `tsconfig.e2e.json` terpisah agar tidak berbenturan dengan dev server pengguna, Chromium software WebGL, dan preferensi reduced motion. Tidak ada perubahan schema, migrasi tambahan, atau penggantian database pengguna pada penambahan kantor 3D ini.

- 15 tes backend mencakup migrasi, foreign keys/WAL, proteksi akses, CSRF, hash/session, login invalid, seed idempoten, validasi task, audit atomik/rollback, status manual, backup, expiry, logout, cookie production, dan rate limit.
- Playwright memverifikasi lima GLB berhasil dimuat, canvas/nameplate, status Unknown yang tetap setelah pembuatan/penyelesaian tugas, selection, persistensi setelah reload, tugas scoped, audit, viewport mobile, perpindahan 3D/daftar, context loss, dan logout.
- Alur Core melalui fallback menguji edit profil/departemen, assignment setelah rename, edit tugas/deadline/prioritas, status review manual, kanban, serta review/approve draft dari employee. Alur ketiga menonaktifkan WebGL untuk membuktikan fallback tetap dapat membuka employee.
- Tes endpoint tambahan memeriksa isolasi tugas/proyek/aktivitas/approval employee, hitungan, status Unknown, dan 404 employee tidak dikenal. Penolakan stale edit tetap diuji pada backend.
- Sepuluh tes konektor memeriksa loopback/SSRF, challenge/hello, batas metode baca, auth/pairing/scope/protocol errors, timeout/abort, redaksi, single-flight/cache/expiry, backup environment, session/CSRF, identity yang stabil saat creation serentak, penolakan key rusak, proof nonce/waktu/token/scope yang benar, serta regresi device-less scope clearing. Endpoint pemeriksaan tidak membuat task atau mengubah status employee.
- Alur browser tambahan memeriksa NOT_CONFIGURED melalui backend nyata tes, lalu memakai fixture respons untuk membuktikan read-only/expiry UI. Snapshot fixture CONNECTED bukan bukti akses NIFSERVER. Screenshot: `test-results/openclaw-connection.png`.
- Tes Core Workspace mencakup izin endpoint, versi profil/task, field yang tidak dikirim pada PATCH, save tanpa perubahan, penguncian task eksekusi aktif, pagination lebih dari 100 tugas, hash payload approval, duplikasi/replay, expiry, dan rollback saat audit gagal.
- Dua keputusan approval serentak diuji: hanya satu diterima dan satu event keputusan dicatat; permintaan lainnya ditolak sebagai replay.
- TypeScript, ESLint, validasi schema Prisma, dan build produksi dijalankan sebagai pemeriksaan fondasi.
- Audit dependency runtime saat implementasi melaporkan nol vulnerability.
- Dev runner diperiksa secara langsung: login page HTTP 200, health backend HTTP 200, dan API workspace tanpa session HTTP 401.

Tes otomatis tetap memakai database/transport fixture dan tidak menghubungi Gateway produksi. Selain tes otomatis, probe read-only nyata terhadap Gateway NIFSERVER berhasil sebagaimana dicatat di atas. Tidak ada pengiriman pesan Telegram atau eksekusi model yang dilakukan.

Catatan browser: dependensi R3F masih mengeluarkan peringatan deprecation `THREE.Clock`. Simulasi context loss menghasilkan peringatan cleanup portal React/Drei dan extension renderer yang sudah hilang; tes tetap selesai, tidak ada `pageerror`, dan fallback terverifikasi. Ini belum membuktikan performa/driver di GPU atau HP pengguna. Tidak ada klaim koneksi agent live atau animasi pekerjaan penuh.
