# Arsitektur Nix

Route Next `/public` diprerender dari katalog peran statis dengan renderer kantor yang sama dan prop `demoScenario` untuk pose ilustrasi. Route tidak mengakses database, API privat, SSE, Gateway atau identitas owner, termasuk ketika browser sudah login. Panel public terpisah dari panel kontrol owner; tidak ada route backend publik baru atau perubahan autentikasi. Label demo selalu ditampilkan. [Kontrak public viewer](PUBLIC-OFFICE.md).

Ruang CEO memakai representasi owner login, terpisah dari Agent database. Gestur kerja/berpikir dan ilustrasi presentasi briefing berjalan di browser. `office.reports` membawa antrean hasil Task COMPLETED/SUCCEEDED, kutipan terbatas dan hash revisi; satu worker bebas maju melapor, tanpa panggilan AI tambahan. Endpoint owner/CSRF `POST /api/office/reports/:taskId/acknowledge` mencatat TaskEvent dan audit secara atomik/idempoten tanpa mengotorisasi tindakan eksternal. Tidak ada schema, bot, Gateway atau port baru. [Perilaku dan batas visual](OFFICE-STUDIO.md#pimpinan-gestur-dan-laporan-hasil).

## Office Studio — source 10 November 2026

Kantor menampilkan tujuh peran konsep dan profil tambahan dari data actual, dengan agregat role-scoped pada `office.roles` di workspace snapshot. RUNNING plus status worker yang belum kedaluwarsa memicu pose duduk; role lain pada profil yang sama tidak ikut Working. SSE dan expiry timer lokal menjaga bukti, tanpa polling baru. Label HTML menggunakan portal khusus di luar container Canvas. Panel role memvalidasi assignment dan rutinitas; daftar non-3D/keyboard/reduced-motion dipertahankan.

Ruang rapat menyimpan Meeting ↔ Task satu-ke-satu, source MEETING. Satu briefing mewakili perspektif terpilih, bukan multi-agent conversation. Worker/delivery native existing mengerjakan satu task; ruangan terisi hanya saat ada bukti RUNNING/WORKING. Knowledge Center menyediakan 23 template Obsidian dan installer non-overwrite untuk `/opt/nifserver-vault/`; tidak otomatis menghubungkan vault ke AI. [Kontrak, batas dan verifikasi](OFFICE-STUDIO.md).

## Telegram dan tujuh peran konsep — source 9 November 2026

Plugin native `deploy/openclaw-plugin` mendaftarkan command pada channel existing. Backend process yang sama melayani `/command` lewat Unix socket terpisah (parent 0700/socket 0600), hanya saat flag path diaktifkan; route tidak dipasang pada server HTTP dashboard. Service memverifikasi private sender/account terhadap setup owner lalu melakukan perubahan dan receipt idempoten dalam satu transaksi. Task/Routine menyimpan `nixRole`, Task menyimpan permintaan delivery pribadi dan format draft Threads. Tujuh spesialisasi memakai lima profil workforce existing; role context diteruskan pada dispatch native. Approval decision policy dibagi dengan dashboard. Publisher outbox existing tetap satu-satunya jalur Meta, setelah review hash teks/versi task/generation akun. [Kontrak, batas dan aktivasi](TELEGRAM-COMMANDS.md). Implementasi source/test lokal; belum live di bot.

## Kantor sederhana dan interaksi — 9 November 2026

Scene default memakai `minimal-office.tsx` (lima meja, satu ruang terbuka), `simple-avatar.tsx` (geometri lokal), dan `avatar-motion.tsx` (animasi dekoratif dan gesture berdasarkan status). Avatar/meja dapat dipilih untuk membuka panel employee. Camera/dock/fallback daftar tetap ada. Shared invalidation maksimal 25 fps berjalan di browser, berhenti saat tidak terlihat/dijeda/reduced-motion; tidak ada polling backend atau proses server untuk animasi. Status Unknown tetap Unknown meski avatar menoleh/berjalan sebagai dekorasi. Default tidak lagi mengunduh lima GLB lama. [Aset dan batas](3D-ASSETS.md).

Mode publishing Content Creator memakai prompt text-only khusus dengan toolsAllow kosong: model menulis JSON dan backend menerbitkan berdasarkan otorisasi task. Prompt ini tidak lagi digabung dengan instruksi laporan fakta/asumsi atau larangan publikasi seluruh task yang membingungkan model. Tugas biasa tetap tanpa izin publikasi; UI membedakan Buat draf dan Buat & posting.

## Threads (source 9 November 2026)

Posting langsung ada di Content Creator dengan otorisasi per tugas, bukan tools publikasi model. Outbox `ThreadsPublication` mengikat task, pemilik, akun dan generation; backend memvalidasi hasil JSON satu teks, mengecek scope/kuota, membuat container, menunggu FINISHED, lalu publish satu kali. Publisher memulihkan state SQLite setelah restart dan memeriksa hasil publish ambigu secara read-only. Gateway/Telegram existing tidak berubah. Status task COMPLETED menunggu bukti Meta; keberhasilan AI saja belum cukup. [Detail dan deployment](THREADS-PUBLISHING.md).

Modul `apps/backend/src/threads/` memisahkan konfigurasi, HTTP API resmi, kriptografi, lifecycle OAuth/refresh, route, dan setup environment. OAuth state sekali pakai di SQLite terikat ke sesi pemilik serta cookie khusus Lax; sesi utama Strict tetap dipertahankan. Token diverifikasi melalui Meta dan disimpan AES-256-GCM dengan AAD owner. Browser hanya menerima status tersaring dan hasil posting. Scope tidak dianggap bukti Advanced Access.

Verifikasi memperoleh app access token dari credential backend dan menggunakannya untuk debug user token. Respons Threads nyata dapat tidak menyertakan `app_id`; field yang dikembalikan tetap harus cocok. Jenis USER, validitas, scope, expiry, dan kecocokan ID profil wajib diperiksa; kegagalan app-authenticated debug tidak memakai fallback user-token debug. CLI token manual memakai validator yang sama. `scripts/package-threads-token.mjs` membundelnya ke tool portable agar parser lama di release server tidak dipakai; Prisma/enkripsi/dependency native tetap dimuat dari instalasi server. Tidak ada migrasi untuk perubahan validasi ini.

Panel Threads berada di Lead Researcher; endpoint API owner-only dan CSRF berlaku kecuali callback OAuth yang memakai state/cookie dan dua callback Meta POST yang wajib signature HMAC. Logger backend membuang query. Pencarian dibatasi ukuran/timeout/rate dan cursor dengan host tetap, tanpa scraping. Hasil tidak disimpan ke CRM/AI. Refresh ringan tiap jam memakai proses backend existing, tanpa service baru. `/privacy` dan `/data-deletion` publik. [Setup/batas live](THREADS-SETUP.md), [App Review](THREADS-APP-REVIEW.md).

Begin OAuth mengganti generation/state untuk membatalkan callback lama, tetapi mempertahankan koneksi tersimpan sampai token pengganti selesai diverifikasi dan disimpan. Kegagalan/pembatalan login tidak menghapus koneksi sebelumnya. UI memisahkan pembacaan status dari login ulang, serta meminta konfirmasi untuk login ulang koneksi aktif dan penghapusan. Callback signed penghapusan Meta dan pencabutan token tetap dihormati.

Status: fondasi lokal dan Core Workspace, 6 November 2026. Kebutuhan lengkap tetap mengikuti [PRD](../PRD.md) dan [AGENTS.md](../AGENTS.md).

## Struktur

Deployment di `deploy/` menyediakan preflight Ubuntu tersaring, wrapper environment produksi, installer pertama, aktivasi dua service systemd user, dan [runbook](../deploy/README.md). Release aplikasi dipisah dari `shared/.env` dan `shared/data/nix.db`. Kedua service Nix sudah aktif di NIFSERVER; HTTPS dan login kantor 3D berhasil diverifikasi pada 8 November 2026. Frontend 3200 dan backend 4200 bind loopback; Cloudflare meneruskan hostname Nix ke frontend. Konfigurasi Gateway server belum terverifikasi dari aplikasi Nix.

| Lokasi                        | Tanggung jawab                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------ |
| `apps/dashboard`              | Next.js App Router, React, Tailwind CSS; login dan workspace responsif         |
| `apps/backend/src`            | HTTP API Fastify, autentikasi, validasi, transaksi task, dan audit             |
| `packages/database`           | Schema/migrasi Prisma, adapter SQLite, dan seed employee                       |
| `packages/shared`             | Validasi Zod serta tipe kontrak workspace                                      |
| `packages/agent-integrations` | Koneksi privat, probe WebSocket read-only, cache/expiry, dan setup environment |
| `scripts`                     | Setup pemilik, migrasi, backup, dev runner, dan build backend                  |
| `tests`                       | Tes API/security, smoke test backend produksi, dan Playwright                  |

Alur data: browser → Next.js → rewrite API → backend loopback → SQLite. Backend terpisah dari browser. SSE owner-only memberi sinyal perubahan nyata untuk refresh snapshot/detail. Stream ditutup saat shutdown; tidak ada polling agresif browser.

Route employee, task, dan approval berada di `apps/backend/src/routes/core.ts`; autentikasi dan snapshot ringkas tetap pada `app.ts`. Dashboard memisahkan komponen task, detail/history, editor employee, serta approval review. Daftar dan kanban memakai endpoint berpaginasi/berbatas sendiri, sehingga tidak bergantung pada batas 100 tugas overview.

Probe baca memakai WebSocket privat, proof Ed25519 v3, dan operator.read. Worker automation meminta operator.admin setelah setup karena mutasi cron native membutuhkannya. Native job sekali jalan/rutin disimpan Gateway existing; worker merekonsiliasi hasil/status ke SQLite, tanpa scheduler model kedua. Deployment automation baru dan sinkronisasi seluruh percakapan Telegram masih perlu diselesaikan. [Kontrak/batas](AUTOMATION.md).

## Kantor sebagai antarmuka utama

`features/office-workspace.tsx` memuat kantor React Three Fiber/Drei secara dinamis sesudah autentikasi. Rendering Three.js berlangsung di browser, dengan demand rendering, DPR maksimum 1.5, tekstur lokal, dan fallback daftar saat WebGL2/model/context gagal. Kamera mendukung orbit, pan, zoom, reset, serta fokus saat employee dipilih. Preferensi reduced motion menonaktifkan transisi halus dan gerakan avatar.

`components/office/` memisahkan layout, lingkungan, furniture, material, kamera, avatar rigged GLB, dan gerakan presentasi. Lima zona tetap merupakan penempatan visual peran awal; penggantian nama/departemen profil tidak memindahkan ruangan secara otomatis. Model dan atribusi berada di `public/models/employees/`; sumber/pipeline di [3D-ASSETS.md](3D-ASSETS.md).

`features/employee-workspace.tsx` memuat snapshot scoped dan panel rutin Nix. Instruksi assigned baru masuk antrean jika automation aktif. Backlog lama perlu perintah eksplisit. Hasil/status mengikuti job nyata dan SSE; belum ada percakapan chat natural-language pada dashboard.

Status nameplate berasal dari database; UNKNOWN/OFFLINE statis. Gerakan ringan untuk status yang diketahui hanya merupakan presentasi, bukan sumber status atau bukti eksekusi. Tidak ada simulasi aktivitas acak, progres, jalan otomatis, polling terus menerus, atau scheduler baru. Snapshot diperbarui setelah mutasi, refresh manual, dan saat jendela kembali fokus. Tidak ada SSE/WebSocket aktif.

Stack terpasang dikunci melalui `package-lock.json`. Prisma memakai seri stabil `7.10.1` dan adapter `better-sqlite3`, sesuai [dokumentasi SQLite Prisma](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/sqlite). Next.js memakai App Router pada seri 16. Build Next dibatasi dua worker CPU untuk mengurangi paralelisme pada server kecil; penggunaan resource di NIFSERVER masih perlu diuji.

## Autentikasi

- Satu pemilik workspace, dibuat melalui CLI interaktif; belum ada registrasi publik, reset password, atau multi-user/RBAC.
- Password disimpan sebagai hash scrypt dengan salt acak, parameter `N=32768`, `r=8`, `p=1`, panjang key 64 byte. Panjang password baru 12–256 karakter.
- Login membuat token acak 32 byte; database hanya menyimpan SHA-256 token. Tidak ada token session pada localStorage.
- Cookie `nix_session`: HttpOnly, SameSite Strict, path `/`, masa berlaku absolut delapan jam; Secure jika origin HTTPS.
- Semua API privat memeriksa session dan expiry di database. Logout menghapus session sehingga replay cookie lama ditolak.
- Hanya `GET /healthz` dan `POST /api/auth/login` dapat dipanggil tanpa session.
- Semua mutasi, termasuk login/logout, harus memiliki Origin yang persis sama dengan `PUBLIC_APP_URL` dan header `X-Nix-Request: 1`. Tidak ada CORS publik.
- Percobaan login dibatasi lima request per 15 menit per IP koneksi; state limiter masih di memori dan reset saat backend restart. Karena Next menjadi proxy lokal dan `trustProxy=false`, beberapa pengunjung dapat berbagi bucket. Ini cukup untuk fondasi satu pemilik; evaluasi sebelum akses lebih luas, jangan percaya X-Forwarded-For publik begitu saja.
- Konfigurasi production menolak origin HTTP. API privat tidak di-cache dan pesan error tidak membocorkan SQL, hash, atau detail credential.

Tidak ada credential/URL Gateway atau respons mentah OpenClaw di frontend. Variabel `.env.example` kini dibaca konektor on-demand; token kosong membuat NOT_CONFIGURED tanpa jaringan. Indikator header membuka panel pemeriksaan pada desktop dan mobile. Lihat [OPENCLAW-SETUP.md](OPENCLAW-SETUP.md) untuk kontrak, cache/expiry, pairing, SSH/Tailscale, dan setup tersamarkan.

## Kontrak API saat ini

| Method | Endpoint                           | Perilaku                                                                                                 |
| ------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| GET    | `/healthz`                         | Liveness backend; bukan status OpenClaw                                                                  |
| POST   | `/api/auth/login`                  | Verifikasi pemilik dan terbitkan session                                                                 |
| GET    | `/api/auth/me`                     | Identitas pemilik dari session                                                                           |
| POST   | `/api/auth/logout`                 | Cabut session saat ini                                                                                   |
| GET    | `/api/integrations/openclaw`       | Hasil pemeriksaan tersaring tanpa probe baru                                                             |
| POST   | `/api/integrations/openclaw/check` | Probe read-only, body kosong, session/Origin/CSRF, dan rate limit                                        |
| GET    | `/api/workspace`                   | Employee, hingga 100 tugas terbaru, metrik, 30 aktivitas terbaru, dan hingga 50 approval pending         |
| PATCH  | `/api/employees/:id`               | Edit profil logis employee dengan pemeriksaan versi dan audit                                            |
| GET    | `/api/employees/:id/workspace`     | Tugas, hitungan, aktivitas, proyek terkait, dan profil employee; 404 jika tidak ada                      |
| GET    | `/api/tasks`                       | Filter judul/deskripsi, status, prioritas, employee; 20 tugas per halaman                                |
| GET    | `/api/tasks/board`                 | Delapan kolom kanban, maksimum 20 kartu per kolom, dengan jumlah total dari semua tugas yang cocok       |
| GET    | `/api/tasks/:id`                   | Detail tugas, jumlah event, dan hingga 100 event terbaru                                                 |
| POST   | `/api/tasks`                       | Buat tugas dan audit dalam satu transaksi; status BACKLOG atau ASSIGNED                                  |
| PATCH  | `/api/tasks/:id`                   | Edit instruksi, assignment, prioritas, atau deadline dengan pemeriksaan versi                            |
| POST   | `/api/tasks/:id/status`            | Perubahan status manual BACKLOG, ASSIGNED, REVIEW, BLOCKED, COMPLETED, atau CANCELLED; perubahan diaudit |
| POST   | `/api/tasks/:id/approvals`         | Simpan draft tindakan terkait versi tugas untuk ditinjau, tanpa eksekusi                                 |
| GET    | `/api/approvals`                   | Filter status/ID employee (`employee`) dan pagination 20 record per halaman                              |
| POST   | `/api/approvals/:id/decision`      | Catat APPROVED/REJECTED atas payload yang ditinjau; expire draft jika konteks tugas berubah              |

Task yang sudah COMPLETED/CANCELLED tidak dapat diubah lewat endpoint status saat ini. Tidak ada endpoint hapus data atau pengiriman pesan eksternal.

PATCH tugas dan perubahan status wajib membawa `expectedUpdatedAt`. Timestamp baru dibuat monoton agar dua edit berturut-turut tidak memakai versi yang sama. Perubahan assignment mengubah status BACKLOG/ASSIGNED sesuai ada/tidaknya employee. IN_PROGRESS dan FAILED tidak dapat dibuat lewat status manual. Tugas yang memiliki run ID atau sedang IN_PROGRESS dikunci terhadap edit/cancel lokal sampai jalur kendali eksekusi tersedia.

PATCH employee wajib membawa `expectedVersion`, hash dari field profil saat dibaca. Endpoint hanya menerima nama, jabatan, departemen, dan deskripsi; status serta mapping OpenClaw tidak dapat diubah. Korelasi pekerjaan menggunakan ID employee, sehingga pergantian nama tidak memutus riwayat tugas.

## Review draft dan approval

Draft email, pesan langsung, dan publikasi dibuat oleh pemilik dari detail tugas. Payload memuat versi format, tujuan, isi, judul tugas, dan timestamp versi tugas. Tidak ada endpoint edit payload draft; siapkan permintaan baru untuk isi berbeda. Draft pending yang identik ditolak sebagai duplikat.

API review mengembalikan hash yang mencakup ID approval, jenis tindakan, relasi task/employee, dan payload persis yang disimpan. Keputusan harus membawa hash yang ditinjau; hash berbeda menghasilkan 409. Keputusan hanya dapat dicatat sekali. Untuk APPROVED, backend juga memeriksa konteks tugas, format payload, jenis tindakan yang didukung, dan tidak adanya eksekusi aktif. Jika konteks sudah berubah, status menjadi EXPIRED dan perubahan diaudit.

Keputusan, TaskEvent, dan ActivityLog dicatat dalam satu transaksi. Respons keputusan menyatakan `executed: false`. Approved tidak berarti pesan sudah dikirim. Konektor berikutnya harus memeriksa kembali payload/konteks, expiry, otorisasi, dan mekanisme konsumsi sekali sebelum efek eksternal. Workflow pengiriman tersebut belum diimplementasikan.

## Status employee dan pekerjaan

Lima employee adalah profil spesialisasi yang dipetakan awal ke agent `main`. Ini belum menyediakan isolasi session, eksekusi paralel, maupun orkestrasi agent. Semua profil hasil seed berstatus UNKNOWN. Status employee tidak otomatis berubah ketika pemilik membuat atau menyelesaikan tugas.

Penyelesaian manual diberi event `OWNER_STATUS_CHANGED` dan keterangan bahwa itu bukan hasil eksekusi agent. Saat konektor tersedia, run/session ID dan event asli harus menjadi sumber korelasi pekerjaan. Approval harus ditegakkan sebelum efek eksternal, bukan hanya melalui prompt atau tampilan UI.
