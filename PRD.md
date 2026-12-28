# PRODUCT REQUIREMENTS DOCUMENT (PRD)

Arahan Threads 8 November 2026: siapkan koneksi OAuth, token backend terenkripsi, pembacaan/pencarian dengan sumber, kebijakan privasi/penghapusan, serta paket App Review. UI tetap kontekstual di Lead Researcher. Versi ini tidak menyimpan hasil sebagai lead atau mengirim outreach; akses publik mengikuti persetujuan Meta. [Implementasi dan batas](docs/THREADS-SETUP.md).

Arahan tampilan 9 November 2026: sederhanakan kantor, orang, dan UI; tingkatkan interaksi dan tambahkan gerakan visual. Default menjadi kantor open-plan lima meja dengan avatar manusia sederhana, klik orang/meja, animasi ambient/sapaan, kontrol jeda dan reduced-motion. Gerakan bukan bukti aktivitas AI; status tetap dari data backend. [Rincian visual](docs/3D-ASSETS.md).

Arahan implementasi 8 November 2026: tugas baru harus dapat dieksekusi otomatis; personal assistant Nix memakai Telegram existing dan laporan ringkasan tugas setiap 08.00 WIB (Asia/Jakarta). Rutinitas memerlukan jadwal persisten, tujuan pribadi terotorisasi, dan bukti hasil/delivery. [Spesifikasi teknis fitur](docs/AUTOMATION.md).

# NIX — AI EMPLOYEE WORKSPACE

**Version:** 1.2  
**Status:** Product Development Specification  
**Project Name:** Nix  
**Product:** Nix AI Employee Workspace  
**Platform:** Web Application + Telegram Bot  
**Server:** NIFSERVER  
**Operating System:** Ubuntu Server 24.04 LTS

---

# 1. PROJECT OVERVIEW

Nix merupakan platform AI Employee Workspace yang memungkinkan pengguna memiliki dan mengelola sejumlah AI Employee untuk membantu pekerjaan pribadi, bisnis, administrasi, pengembangan software, dan pencarian pelanggan.

Nix bukan sekadar chatbot atau personal assistant. Sistem dirancang sebagai lingkungan kerja digital tempat beberapa AI Employee memiliki tanggung jawab dan spesialisasi masing-masing.

Pengguna dapat berinteraksi melalui dua interface utama:

1. **3D Office Dashboard:** Ruang kerja virtual untuk melihat AI Employee, memberikan pekerjaan, memantau aktivitas, dan mengelola seluruh workforce.
2. **Telegram Bot:** Interface percakapan untuk memberikan instruksi, menerima laporan, mengelola tugas, dan berkomunikasi dengan AI kapan saja.

OpenClaw digunakan sebagai AI Agent Engine, sedangkan aplikasi dashboard menjadi pusat manajemen dan visualisasi aktivitas AI Employee.

# 2. PROJECT OBJECTIVES

1. Membangun AI Employee dengan identitas Nix.
2. Membuat virtual office 3D sebagai ruang kerja digital.
3. Memungkinkan pengguna melihat aktivitas setiap AI Employee.
4. Memungkinkan pengguna memberikan dan membagi pekerjaan kepada AI Employee.
5. Mengintegrasikan seluruh komunikasi melalui satu Telegram Bot.
6. Mengembangkan Client Acquisition Agent untuk mencari calon pelanggan.
7. Mengelola database prospek dan pipeline bisnis.
8. Mengembangkan Personal Assistant untuk kebutuhan pribadi.
9. Menyediakan sistem approval dan audit aktivitas.
10. Menggunakan Obsidian sebagai knowledge management system.

# 3. PRODUCT CONCEPT

## 3.1 Nix AI Office

Nix AI Office merupakan virtual workspace yang menggambarkan sebuah kantor digital dengan beberapa AI Employee.

Setiap AI Employee direpresentasikan sebagai karakter/avatar yang memiliki meja kerja dan tanggung jawab masing-masing.

Contoh:

- Lead Researcher bekerja di bagian Research.
- Sales Assistant bekerja di bagian Sales.
- Content Creator bekerja di bagian Creative.
- Personal Assistant bekerja di bagian Personal Office.
- Business Analyst bekerja di bagian Analysis.

Pengguna dapat membuka dashboard melalui laptop untuk melihat kondisi kantor virtual.

## 3.2 User Experience

Pengalaman pengguna yang diharapkan:

1. Pengguna membuka dashboard Nix.
2. Pengguna masuk ke virtual office 3D.
3. Pengguna melihat seluruh AI Employee.
4. Pengguna memilih salah satu AI Employee.
5. Pengguna melihat pekerjaan dan aktivitasnya.
6. Pengguna memberikan instruksi atau tugas.
7. AI Employee menjalankan pekerjaan.
8. Pengguna memantau hasilnya melalui dashboard atau Telegram.

## 3.3 Telegram Experience

Telegram tetap menjadi jalur komunikasi utama yang dapat digunakan tanpa membuka dashboard.

Contoh:

"NiX, cari 20 calon client yang membutuhkan website."

"Bagaimana progres pekerjaan Lead Researcher?"

"Tolong buatkan draft penawaran untuk prospek nomor 15."

"Catat bahwa saya harus menyelesaikan project besok."

"Berikan pekerjaan baru kepada Content Creator."

Nix harus dapat memahami instruksi menggunakan bahasa alami.

# 4. TECHNOLOGY STACK

| Component            | Technology           |
| -------------------- | -------------------- |
| AI Agent Engine      | OpenClaw             |
| AI Identity          | Nix                  |
| Primary Language     | TypeScript           |
| Runtime              | Node.js 22           |
| Frontend             | Next.js + React      |
| UI Styling           | Tailwind CSS         |
| 3D Engine            | Three.js             |
| React 3D Integration | React Three Fiber    |
| 3D Helpers           | Drei                 |
| Backend              | Node.js + TypeScript |
| Database             | SQLite               |
| ORM                  | Prisma (optional)    |
| Knowledge Base       | Obsidian             |
| Communication        | Telegram Bot         |
| Realtime             | WebSocket / SSE      |
| Deployment           | NIFSERVER            |

Architecture principles:

- Memanfaatkan OpenClaw Gateway yang sudah tersedia.
- Tidak membuat AI engine baru.
- Tidak membuat Telegram Bot API server terpisah jika channel OpenClaw sudah mencukupi.
- Menggunakan TypeScript sebagai bahasa utama.
- Mengoptimalkan rendering 3D agar tidak membebani server.
- Rendering 3D dilakukan di browser pengguna.
- Menggunakan SQLite untuk data terstruktur.
- Menggunakan Markdown untuk knowledge base.

# 5. SYSTEM ARCHITECTURE

```text
NIX AI EMPLOYEE WORKSPACE
│
├── 3D OFFICE DASHBOARD
│   ├── Overview
│   ├── Virtual Office
│   ├── AI Employees
│   ├── Task Management
│   ├── CRM & Leads
│   ├── Activity Logs
│   └── Approval Center
│
├── TELEGRAM INTERFACE
│   ├── Natural Language Chat
│   ├── Task Commands
│   ├── Agent Commands
│   └── Notifications
│
├── APPLICATION BACKEND
│   ├── Agent Management
│   ├── Task Management
│   ├── Workforce Management
│   ├── CRM
│   ├── Approval Workflow
│   └── Reporting
│
├── OPENCLAW GATEWAY
│   ├── Personal Assistant
│   ├── Lead Researcher
│   ├── Sales Assistant
│   ├── Content Creator
│   └── Business Analyst
│
├── SQLITE DATABASE
│
└── OBSIDIAN KNOWLEDGE BASE
```

# 6. AI EMPLOYEE STRUCTURE

Nix menjadi identitas utama dan koordinator seluruh AI Employee.

## 6.1 Personal Assistant

Tanggung jawab:

- Mengelola agenda.
- Mengelola tugas pribadi.
- Membuat pengingat.
- Menyimpan catatan.
- Mengelola jurnal.
- Mengingat informasi penting.
- Membuat laporan aktivitas.

## 6.2 Lead Researcher

Tanggung jawab:

- Mencari calon client.
- Melakukan market research.
- Mencari postingan kebutuhan jasa.
- Mengidentifikasi peluang bisnis.
- Mengumpulkan informasi prospek.
- Melakukan lead qualification.
- Menyimpan prospek ke CRM.

Target sumber:

- Threads.
- Website bisnis.
- Job boards.
- Freelance marketplaces.
- Sumber publik yang memiliki akses resmi.

## 6.3 Sales Assistant

Tanggung jawab:

- Menganalisis kebutuhan calon client.
- Menentukan kecocokan layanan.
- Membuat draft penawaran.
- Menyiapkan pesan pendekatan.
- Menyusun follow-up.
- Mengelola komunikasi bisnis.
- Memperbarui pipeline penjualan.

## 6.4 Content Creator

Tanggung jawab:

- Membuat ide konten.
- Menyusun strategi konten.
- Menulis caption.
- Membuat draft artikel.
- Menyusun materi pemasaran.
- Menyiapkan konten promosi jasa.

## 6.5 Business Analyst

Tanggung jawab:

- Melakukan riset pasar.
- Menganalisis kompetitor.
- Menganalisis peluang bisnis.
- Membuat laporan.
- Menganalisis performa campaign.
- Memberikan rekomendasi bisnis.

Catatan: setiap AI Employee merupakan spesialisasi tugas. Tidak harus menjalankan model AI terpisah secara bersamaan. Sistem dapat menggunakan agent OpenClaw yang tersedia dan mengatur orkestrasi berdasarkan kemampuan aktualnya.

# 7. 3D OFFICE DASHBOARD

Modul ini merupakan fitur utama visual Nix.

## 7.1 Virtual Office Environment

Route `/public` menyediakan demo visual tanpa login untuk pengunjung. Simulasi kerja/rapat/laporan memakai katalog statis generik, diberi label demo dan tidak mengklaim aktivitas live. Pengunjung dapat menjelajah kamera/peran/ruang dan memakai fallback daftar. Data owner, tasks, hasil, CRM, persetujuan dan kontrol agent hanya ada pada workspace pribadi. [Public office](docs/PUBLIC-OFFICE.md).

Implementasi Office Studio mencakup ruang CEO terpisah untuk representasi pemilik login. Avatar menampilkan gestur berpikir/kerja dari bukti status yang valid serta ilustrasi presentasi/menyimak selama satu sintesis briefing. Hasil eksekusi sukses masuk antrean laporan pimpinan; satu role tanpa tugas aktif maju melapor, pemilik membaca hasil dan mencatat **Sudah ditinjau**. Pengakuan baca persisten, tanpa panggilan AI atau izin publikasi baru. Gestur rapat tidak diklaim sebagai percakapan agent independen. [Kontrak perilaku dan uji](docs/OFFICE-STUDIO.md#pimpinan-gestur-dan-laporan-hasil).

Dashboard memiliki lingkungan kantor 3D dengan konsep modern, profesional, dan interaktif.

Elemen utama:

- Ruangan kantor.
- Meja kerja.
- Komputer.
- Kursi.
- Tanaman dekorasi.
- Papan informasi.
- Area kerja masing-masing AI Employee.
- Ruang meeting.
- Area penerimaan tugas.

Visual direction:

- Modern digital office.
- Isometric atau third-person 3D perspective.
- Soft lighting.
- Clean environment.
- Dark interface.
- Professional workspace.
- Smooth camera movement.

## 7.2 AI Employee Avatars

Setiap AI Employee memiliki:

- Avatar.
- Nama.
- Jabatan.
- Deskripsi pekerjaan.
- Status aktivitas.
- Meja kerja.
- Daftar pekerjaan.
- Riwayat aktivitas.

Status avatar:

| Status           | Visual Behavior                  |
| ---------------- | -------------------------------- |
| Idle             | Avatar sedang duduk atau standby |
| Working          | Avatar terlihat sedang bekerja   |
| Thinking         | Animasi sedang berpikir          |
| Waiting Approval | Menunggu persetujuan             |
| Completed        | Animasi pekerjaan selesai        |
| Error            | Indikator gangguan               |

Animasi hanya menggambarkan status operasional yang benar-benar diketahui sistem. Jika status tidak diketahui, tampilkan Unknown atau Offline.

## 7.3 Interactive Office

Pengguna dapat:

- Mengklik avatar.
- Melihat profil AI Employee.
- Membuka detail pekerjaan.
- Melihat status aktivitas.
- Memberikan tugas.
- Membuka riwayat aktivitas.
- Melihat hasil pekerjaan.

## 7.4 Office Departments

Kantor dapat dibagi menjadi beberapa departemen:

**Research Department**

- Lead Researcher.
- Business Analyst.

**Sales Department**

- Sales Assistant.

**Creative Department**

- Content Creator.

**Personal Department**

- Personal Assistant.

Setiap departemen memiliki area kerja tersendiri.

## 7.5 3D Performance

Persyaratan:

- Model 3D harus ringan.
- Menggunakan low-poly assets.
- Mengoptimalkan texture dan polygon count.
- Menghindari rendering yang tidak diperlukan.
- Mendukung desktop browser.
- Menyediakan alternatif tampilan list apabila perangkat tidak mendukung WebGL.
- Tidak memerlukan rendering 3D pada server.

# 8. DASHBOARD MODULES

## 8.1 Overview

Menampilkan:

- Total AI Employee.
- Agent online.
- Agent offline.
- Active tasks.
- Completed tasks.
- Pending approvals.
- Total leads.
- Business pipeline.

Tidak menampilkan metrik resource server karena monitoring server sudah tersedia pada panel.nifserver.cloud.

## 8.2 AI Employees

Fitur:

- Melihat seluruh AI Employee.
- Melihat profil dan jabatan.
- Melihat status.
- Melihat kemampuan.
- Melihat pekerjaan aktif.
- Melihat riwayat pekerjaan.
- Mengelola konfigurasi agent.

## 8.3 Workspace

Menjadi pusat pengelolaan pekerjaan.

Fitur:

- Task assignment.
- Task queue.
- Task progress.
- Kanban board.
- Task priority.
- Task deadline.
- Task result.
- Task history.

Status pekerjaan:

BACKLOG → ASSIGNED → IN PROGRESS → REVIEW → COMPLETED

Status tambahan:

- BLOCKED.
- FAILED.
- CANCELLED.

## 8.4 CRM & Lead Management

Fitur:

- Lead database.
- Lead qualification.
- Lead scoring.
- Campaign management.
- Outreach drafts.
- Follow-up.
- Conversion tracking.
- Sales pipeline.

## 8.5 Activity Logs

Menampilkan:

- Agent activity.
- Task execution.
- Tool execution.
- Task results.
- Errors.
- Approval history.

## 8.6 Approval Center

Menampilkan tindakan yang membutuhkan persetujuan.

Contoh:

- Mengirim email penawaran.
- Mengirim DM.
- Memublikasikan konten.
- Menghapus data.
- Menjalankan tindakan eksternal.

Pengguna dapat menyetujui atau menolak tindakan.

# 9. CLIENT ACQUISITION SYSTEM

## 9.1 Target Services

Nix harus mampu mencari peluang untuk:

1. Website development.
2. Company profile.
3. Fullstack web development.
4. Custom web application.
5. ERP development.
6. Information systems.
7. API integration.
8. Website maintenance.
9. Bug fixing.
10. Existing application improvement.

## 9.2 Target Markets

Indonesia dan internasional.

Sistem harus mendukung:

- Bahasa Indonesia.
- Bahasa Inggris.
- Pencarian berdasarkan lokasi.
- Pencarian berdasarkan kebutuhan jasa.
- Pencarian berdasarkan jenis bisnis.

## 9.3 Lead Discovery

Sumber prioritas:

- Threads API apabila akses dan izin tersedia.
- Official APIs.
- Public business directories.
- Freelance platforms dengan akses yang diizinkan.
- Job boards.
- Manual lead imports.

Tidak menggunakan scraping massal yang melanggar ketentuan platform.

## 9.4 Lead Qualification

AI menilai:

- Service relevance.
- Buying intent.
- Business credibility.
- Project requirements.
- Potential project value.
- Location compatibility.
- Source reliability.

Lead score:

- 80–100: High Potential.
- 60–79: Medium Potential.
- 0–59: Low Potential.

AI wajib menyertakan alasan penilaian dan membedakan informasi faktual dari estimasi.

## 9.5 Outreach

AI dapat:

- Membuat draft komentar.
- Membuat draft DM.
- Membuat email penawaran.
- Menyusun quotation.
- Membuat follow-up.

Pengiriman komunikasi eksternal membutuhkan persetujuan pengguna.

# 10. TELEGRAM INTEGRATION

Telegram menjadi interface komunikasi utama untuk Nix.

Satu bot digunakan untuk berkomunikasi dengan seluruh AI Employee.

## 10.1 Personal Commands

| Command    | Description         |
| ---------- | ------------------- |
| /start     | Memulai interaksi   |
| /help      | Bantuan             |
| /status    | Status Nix          |
| /tasks     | Daftar tugas        |
| /today     | Agenda hari ini     |
| /reminders | Daftar pengingat    |
| /journal   | Membuat jurnal      |
| /summary   | Ringkasan aktivitas |

## 10.2 Workforce Commands

| Command    | Description                   |
| ---------- | ----------------------------- |
| /employees | Daftar AI Employee            |
| /agents    | Status agent                  |
| /assign    | Memberikan pekerjaan          |
| /activity  | Aktivitas workforce           |
| /approvals | Tindakan menunggu persetujuan |
| /report    | Laporan pekerjaan             |

## 10.3 Business Commands

| Command      | Description                        |
| ------------ | ---------------------------------- |
| /findclients | Pencarian calon client             |
| /leads       | Daftar prospek                     |
| /pipeline    | Pipeline bisnis                    |
| /draft       | Membuat draft pendekatan           |
| /followup    | Prospek yang perlu ditindaklanjuti |
| /campaigns   | Daftar campaign                    |

Natural language tetap didukung tanpa harus menggunakan command.

# 11. DATABASE DESIGN

Database menggunakan SQLite.

Tabel utama:

### agents

- id
- name
- role
- description
- openclaw_agent_id
- department
- status
- created_at

### tasks

- id
- title
- description
- assigned_agent_id
- priority
- status
- deadline
- result
- created_at
- updated_at

### task_events

- id
- task_id
- event_type
- description
- created_at

### campaigns

- id
- name
- target_market
- target_services
- keywords
- platform
- status
- created_at

### leads

- id
- business_name
- username
- platform
- source_url
- country
- content
- service_requirement
- lead_score
- status
- created_at

### lead_activities

- id
- lead_id
- activity_type
- description
- created_at

### outreach_drafts

- id
- lead_id
- channel
- content
- approval_status
- created_at

### approvals

- id
- agent_id
- task_id
- action_type
- payload
- status
- approved_at
- created_at

### activity_logs

- id
- agent_id
- task_id
- activity_type
- details
- created_at

### projects

- id
- name
- description
- status
- created_at

Database harus mendukung transaksi, validasi, relasi, dan mekanisme backup.

# 12. OBSIDIAN KNOWLEDGE BASE

Lokasi:

`/opt/nifserver-vault/`

Struktur:

```text
nifserver-vault/
│
├── 00-System/
│   ├── AI-INSTRUCTIONS.md
│   └── USER-PROFILE.md
│
├── 01-Personal/
│   ├── Profile.md
│   ├── Preferences.md
│   └── Goals.md
│
├── 02-Tasks/
│
├── 03-Projects/
│
├── 04-Knowledge/
│
├── 05-Journal/
│
├── 06-Business/
│   ├── Business-Profile.md
│   ├── Services.md
│   ├── Pricing.md
│   └── Outreach-Templates.md
│
├── 07-Reports/
│
└── 99-Archive/
```

Obsidian menjadi knowledge base dan tidak menggantikan database operasional.

# 13. SECURITY REQUIREMENTS

1. Telegram hanya dapat diakses oleh pengguna yang diotorisasi.
2. Dashboard menggunakan autentikasi.
3. Setiap agent memiliki batas akses tools.
4. Tidak memberikan akses root bebas.
5. File sensitif tidak boleh dibaca oleh agent tanpa kebutuhan dan izin.
6. Pengiriman komunikasi eksternal membutuhkan approval. Sesuai instruksi pemilik 9 November 2026, pilihan **Posting langsung ke @akun** saat memberi tugas Content Creator merupakan otorisasi di muka untuk satu posting teks hasil tugas tersebut; tidak memerlukan approval draf kedua. Tugas biasa tidak memberikan izin publikasi. Akun tujuan dikunci saat penugasan dan keberhasilan harus berasal dari bukti API Meta. [Spesifikasi implementasi](docs/THREADS-PUBLISHING.md).
7. Penghapusan data membutuhkan konfirmasi.
8. Seluruh aktivitas penting tercatat.
9. Credential disimpan dengan aman.
10. Backup database dan Vault dilakukan secara berkala.

# 14. PROJECT STRUCTURE

```text
/opt/nifserver-ai/
│
├── apps/
│   ├── dashboard/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   └── public/
│   │
│   └── backend/
│       └── src/
│
├── packages/
│   ├── shared/
│   ├── database/
│   └── agent-integrations/
│
├── docs/
├── scripts/
├── tests/
├── .env.example
├── package.json
└── README.md
```

Obsidian Vault tetap berada secara terpisah:

`/opt/nifserver-vault/`

OpenClaw menggunakan instalasi Gateway yang sudah ada.

# 15. DEPLOYMENT

Dashboard akan menggunakan domain terpisah:

`ai.nifserver.cloud`

NIFSERVER Dashboard tetap berada di:

`panel.nifserver.cloud`

Ketentuan deployment:

- Menggunakan Apache sebagai reverse proxy sesuai konfigurasi server.
- OpenClaw Gateway tidak diekspos langsung ke publik.
- Dashboard berkomunikasi dengan backend melalui koneksi yang diamankan.
- Telegram tetap dapat bekerja meskipun dashboard tidak dibuka.
- 3D rendering dilakukan pada browser pengguna.
- Backend dan agent dapat berjalan secara independen.

# 16. DEVELOPMENT ROADMAP

## Phase 1 — Foundation

- [ ] Verifikasi OpenClaw.
- [ ] Verifikasi Telegram.
- [ ] Membuat project Nix.
- [ ] Membuat Obsidian Vault.
- [ ] Mengatur agent instructions.
- [ ] Menguji Telegram interaction.

## Phase 2 — Personal Assistant

- [ ] Personal memory.
- [ ] Task management.
- [ ] Reminder.
- [ ] Journal.
- [ ] Knowledge management.

## Phase 3 — Workforce Foundation

- [ ] Agent registry.
- [ ] Agent configuration.
- [ ] Task assignment.
- [ ] Task execution tracking.
- [ ] Agent status management.
- [ ] Activity logging.

## Phase 4 — Client Acquisition

- [ ] Lead discovery.
- [ ] Threads integration.
- [ ] Lead qualification.
- [ ] CRM database.
- [ ] Outreach drafts.
- [ ] Approval workflow.
- [ ] Conversion tracking.

## Phase 5 — 3D Office Dashboard

- [x] Office-first layout tanpa sidebar; kontrol melalui employee.
- [x] 3D office environment di browser dan fallback daftar.
- [x] Rigged human AI Employee avatars.
- [x] Employee workstations dalam lima zona awal.
- [x] Interactive avatar dan panel employee.
- [ ] Agent status visualization.
- [x] Task monitoring dari database; belum eksekusi live OpenClaw.
- [x] Office department zones: Executive, Research, Sales, Creative, Analysis.

Status avatar menampilkan data database (Unknown tanpa telemetri). Status agent live, animasi pekerjaan lengkap, serta eksekusi otomatis belum tersedia. Arahan visual lengkap: [brief pengguna](docs/3D-OFFICE-BRIEF.md). Menu modul di PRD adalah kapabilitas sistem; tampilkan lewat panel/overlay kontekstual sesuai [konsep interaksi](docs/INTERACTION-CONCEPT.md).

## Phase 6 — Workforce Management

- [ ] Multi-agent orchestration.
- [ ] Employee task assignment.
- [ ] Agent communication.
- [ ] Task dependency management.
- [ ] Approval center.
- [ ] Performance reporting.

## Phase 7 — Integration & Optimization

- [ ] Telegram and dashboard synchronization.
- [ ] Real-time updates.
- [ ] Database backup.
- [ ] Security testing.
- [ ] 3D performance optimization.
- [ ] Production deployment.

# 17. NON-FUNCTIONAL REQUIREMENTS

## Performance

- Menyesuaikan dengan RAM server 4 GB.
- Tidak menjalankan model AI lokal besar.
- Mengoptimalkan penggunaan CPU.
- Rendering 3D dilakukan di client.
- Mendukung perangkat desktop dengan WebGL.
- Menyediakan alternatif tampilan non-3D.

## Reliability

- Telegram tetap berjalan tanpa dashboard.
- OpenClaw Gateway tidak bergantung pada browser dashboard.
- Status agent harus berasal dari data operasional aktual.
- Kegagalan dashboard tidak boleh menghentikan pekerjaan agent.
- Kegagalan agent harus tercatat.

## Maintainability

- Modular architecture.
- TypeScript.
- Git version control.
- Automated tests.
- Dokumentasi teknis.

# 18. SUCCESS CRITERIA

Nix dinyatakan berhasil apabila:

1. Pengguna dapat berkomunikasi dengan Nix melalui Telegram.
2. Pengguna dapat mengelola tugas dan catatan pribadi.
3. AI Employee dapat menerima pembagian pekerjaan.
4. Dashboard menampilkan seluruh AI Employee.
5. Avatar 3D menunjukkan status kerja yang aktual.
6. Pengguna dapat melihat progres pekerjaan.
7. Pengguna dapat mengakses detail setiap agent.
8. Client Acquisition Agent mampu mengelola prospek.
9. Approval workflow berjalan.
10. Telegram dan dashboard menggunakan data yang konsisten.
11. Sistem tetap berfungsi meskipun dashboard ditutup.
12. Aplikasi berjalan stabil di NIFSERVER.

---

**PROJECT:** Nix — AI Employee Workspace  
**DOCUMENT:** PRD.md  
**VERSION:** 1.2  
**STATUS:** Product Development Specification
# Pembaruan kebutuhan — Telegram semua peran (9 November 2026)

Semua tujuh peran pada `konsep.md` harus dapat diberi instruksi lewat slash command bot Telegram OpenClaw existing: Personal Assistant, Second Brain, Business Development, Social/Marketing, Research, Work/Data, dan Personal Development. Peran merupakan kemampuan logis yang memakai employee existing. Tugas, hasil, aktivitas dan rutinitas menggunakan sumber data Nix yang sama dengan dashboard. `/` menampilkan command native setelah plugin server diaktifkan. Publikasi Threads mengikuti draft → review teks/akun → persetujuan eksplisit → bukti Meta; outreach tidak dikirim otomatis. Kontrak implementasi/batas saat ini: [TELEGRAM-COMMANDS.md](docs/TELEGRAM-COMMANDS.md).

# Pembaruan kantor dan knowledge center — 10 November 2026

Kantor harus mendukung tujuh role konsep dan profil employee tambahan, interaksi klik orang/meja, pose duduk menghadap komputer ketika bukti kerja terverifikasi, dan ruang rapat yang aktif berdasarkan record briefing nyata. Briefing awal berupa satu sintesis lintas perspektif dengan agenda/notulen dan usulan action items, tanpa klaim percakapan agent independen atau rapat otonom. Knowledge Center menyediakan struktur/format Obsidian beserta apa yang perlu diisi. Vault yang dipilih pemilik `/opt/nifserver-vault/`; template tidak otomatis mengaktifkan akses AI. Sumber kebenaran operasional tetap SQLite Nix. [Detail implementasi dan batas](docs/OFFICE-STUDIO.md).

