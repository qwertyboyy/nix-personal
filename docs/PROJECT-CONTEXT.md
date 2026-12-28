# Konteks Proyek Nix

Tanggal pencatatan: 6 November 2026 (Asia/Bangkok).

## Sumber dan batas verifikasi

- Kebutuhan produk: [PRD.md](../PRD.md), versi 1.2.
- Aturan implementasi: [AGENTS.md](../AGENTS.md).
- Konfigurasi aktual: output CLI server yang disalin pengguna dalam percakapan, dirangkum di [OPENCLAW-INTEGRATION.md](OPENCLAW-INTEGRATION.md).
- Tidak ada akses langsung ke server dalam sesi ini. Output CLI merupakan snapshot, bukan jaminan kondisi server saat dokumen ini dibaca kembali.

## Tujuan produk

Nix adalah workspace untuk mengelola AI Employee melalui dashboard kantor 3D dan satu bot Telegram. OpenClaw menjadi engine agent yang menjalankan pekerjaan, sementara aplikasi Nix mengelola pekerjaan, hasil, aktivitas, CRM, dan approval.

Modul utama:

- Overview dan kantor virtual 3D.
- AI Employees dan konfigurasi workforce.
- Workspace: tugas, antrean, kanban, prioritas, deadline, hasil, dan riwayat.
- Project management.
- CRM, leads, campaign, qualification, dan sales pipeline.
- Activity logs dan Approval Center.
- Personal assistant: catatan, agenda, reminder, jurnal, dan knowledge management.

Spesialisasi awal adalah Personal Assistant, Lead Researcher, Sales Assistant, Content Creator, dan Business Analyst. Nix menjadi identitas utama sekaligus koordinator.

Klarifikasi pengguna setelah Core Workspace: kantor 3D menjadi layar utama, dengan kontrol melalui employee yang dipilih. Daftar modul di atas merupakan kemampuan sistem, bukan keharusan banyak menu utama. Kantor 3D, avatar manusia, dan panel kontekstual kini tersedia. Eksekusi otomatis, antrean run, dan aturan rutin belum diaktifkan. Baca [INTERACTION-CONCEPT.md](INTERACTION-CONCEPT.md) serta [brief visual](3D-OFFICE-BRIEF.md) sebelum pengembangan berikutnya.

## Arsitektur dan stack

| Bagian           | Pilihan proyek                                                                 |
| ---------------- | ------------------------------------------------------------------------------ |
| Dashboard        | Next.js, React, Tailwind CSS                                                   |
| Kantor 3D        | Three.js, React Three Fiber, Drei; rendering di browser                        |
| Backend          | Node.js 22 dan TypeScript                                                      |
| Data operasional | SQLite dengan Prisma sesuai AGENTS.md                                          |
| Engine AI        | OpenClaw yang sudah terpasang                                                  |
| Komunikasi       | Channel Telegram OpenClaw yang sudah ada                                       |
| Realtime         | WebSocket atau SSE; pilihan akhir belum ditentukan                             |
| Knowledge base   | Markdown / Obsidian, terpisah dari database operasional                        |
| Pengujian        | Playwright sesuai AGENTS.md; pemeriksaan lain mengikuti kebutuhan implementasi |

PRD menyebut Prisma opsional; AGENTS.md memilih Prisma sebagai ORM implementasi.

Browser berkomunikasi dengan backend Nix. Backend mengakses Gateway melalui interface yang didukung versi terpasang. Credential OpenClaw hanya tersedia pada sisi server. Dashboard dan Telegram harus mengakses data operasional yang konsisten. Mekanisme sinkronisasinya belum diimplementasikan.

## Arah implementasi awal dari diskusi

- Gunakan agent OpenClaw `main` yang identitasnya sudah Nix sebagai jalur awal eksekusi.
- Representasikan lima employee sebagai peran logis di aplikasi terlebih dahulu. Belum ada bukti lima agent OpenClaw terpisah.
- Kandidat pemetaan awal adalah `openclaw_agent_id = main` untuk peran tersebut, dengan konteks peran pada setiap tugas. Ini masih rancangan, bukan konfigurasi yang sudah diterapkan.
- Simpan hubungan employee, task, session/run OpenClaw, event, dan hasil agar status setiap employee dapat dilacak.
- Isolasi konteks/session, antrean, konkurensi, dan korelasi event harus ditentukan serta diuji sebelum pemetaan satu agent dipakai untuk pekerjaan nyata.
- Ikuti prioritas pengembangan AGENTS.md: Foundation → Core Workspace → OpenClaw dan Telegram → 3D Virtual Office → Client Acquisition → Production. Roadmap produk lengkap tetap tercantum di PRD.

## Aturan perilaku penting

- Status avatar berasal dari event atau data operasional yang diketahui. Tampilkan `Unknown` saat belum ada bukti status; jangan anggap otomatis `Idle` atau `Working`.
- Tugas, Telegram, dan Gateway tetap berjalan ketika dashboard ditutup.
- Komunikasi eksternal memerlukan approval pengguna; penghapusan data memerlukan konfirmasi.
- Approval harus ditegakkan pada jalur eksekusi, bukan hanya ditampilkan di UI atau ditulis sebagai instruksi agent.
- Lead harus memiliki sumber dan alasan penilaian; bedakan fakta dari estimasi. Gunakan akses sumber yang diizinkan.
- Dashboard memerlukan autentikasi; Telegram dibatasi pada pengguna yang diotorisasi.
- Simpan audit aktivitas penting serta siapkan backup database dan Vault.

Alur tugas dalam PRD: `BACKLOG → ASSIGNED → IN PROGRESS → REVIEW → COMPLETED`, dengan status tambahan `BLOCKED`, `FAILED`, dan `CANCELLED`.

Pipeline leads dalam AGENTS.md: `NEW → QUALIFIED → DRAFT READY → CONTACTED → RESPONDED → NEGOTIATION → WON / LOST`.

## Target deployment dan batas infrastruktur

| Item                      | Nilai / status                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Server                    | NIFSERVER; hostname CLI `nifserver`                                                                                                    |
| Jalur privat development  | Tailscale server `100.80.201.22`, diberikan pengguna pada 7 November 2026; Gateway tetap loopback, akses laptop melalui SSH forwarding |
| Target OS                 | Ubuntu Server 24.04 LTS menurut dokumen proyek; belum dicek lewat CLI OS                                                               |
| Resource target           | RAM 4 GB; AGENTS.md juga mencatat Intel Core i3-4030U dan HDD 500 GB                                                                   |
| Direktori aplikasi        | `/opt/nifserver-ai/` menurut PRD; keberadaan belum dicek                                                                               |
| Obsidian Vault            | `/opt/nifserver-vault/` menurut PRD; keberadaan belum dicek                                                                            |
| Domain Nix                | `ai.nifserver.cloud`, target deployment; belum diverifikasi                                                                            |
| Dashboard server yang ada | `panel.nifserver.cloud`; harus dipertahankan                                                                                           |
| Reverse proxy             | Apache sesuai PRD; konfigurasi aktual belum diperiksa                                                                                  |

Jangan membuat Gateway atau bot baru, mengekspos Gateway langsung ke publik, atau menambahkan monitoring resource server yang sudah ditangani dashboard NIFSERVER. Perubahan Apache/Cloudflare mengikuti aturan approval di AGENTS.md. Hindari proses dan dependensi berat serta model AI lokal besar.

## Hal yang masih perlu diverifikasi

- Interface Gateway versi terpasang untuk submit tugas, menerima hasil, dan mengikuti event.
- Hak akses konektor Nix untuk menjalankan tugas; connectivity check saat ini membuktikan kemampuan `read-only`.
- Probe baca aplikasi sudah diimplementasikan, tetapi koneksi nyata/tunnel/token belum terverifikasi. Lihat [OPENCLAW-SETUP.md](OPENCLAW-SETUP.md); tidak ada pengiriman tugas yang diaktifkan.
- Live health Telegram, interaksi end-to-end, serta daftar pengguna yang diotorisasi.
- Sinkronisasi tugas dan approval antara Telegram, backend, dan dashboard.
- Mekanisme approval OpenClaw/tool yang tersedia dan cakupan penegakannya.
- Keberadaan Vault, struktur catatan, dan izin filesystem.
- Runtime Node.js, port aplikasi yang tersedia, Apache, Cloudflare, dan konfigurasi deployment aktual.
- Pendekatan autentikasi dashboard serta pengelolaan credential backend.

## Kondisi workspace lokal saat pencatatan awal

Pembaruan 8 November 2026: pengguna memilih hostname `nix.nifserver.cloud` dengan route Tunnel `http://127.0.0.1:8090`. Preflight Ubuntu pengguna diterima: runtime cocok, Gateway/Telegram sehat, port 8090 sudah memiliki listener, pasangan 3200/4200 masih bebas, dan `/opt/nifserver-ai` belum ada. Ini memperbarui baseline historis di atas; lihat [deployment](DEPLOYMENT.md) untuk rincian dan langkah inspeksi yang masih diperlukan. Pemasangan server belum dilakukan.

Saat pencatatan, belum ada source code aplikasi, dependency, database, atau pengujian aplikasi. `git status --short` melaporkan bahwa folder belum merupakan repository Git. Dokumen ini tidak menandai fitur PRD sebagai selesai dan tidak mengubah konfigurasi server.

## Perkembangan implementasi 6 November 2026

Setelah pengguna meminta mulai eksekusi, fondasi lokal dan sebagian Core Workspace dibangun. Git sudah diinisialisasi; konfigurasi server tetap tidak diubah. Rincian fitur dan pekerjaan yang belum selesai kini dicatat di [IMPLEMENTATION-STATUS.md](IMPLEMENTATION-STATUS.md), dengan panduan menjalankan pada [README.md](../README.md). Bagian baseline server dalam dokumen ini tetap merupakan snapshot historis.
