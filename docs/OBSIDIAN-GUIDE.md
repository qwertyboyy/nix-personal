# Obsidian sebagai knowledge center Nix

Lokasi yang dipilih pemilik: `/opt/nifserver-vault/`. Pemilik menyatakan belum ada vault pada 10 November 2026. Keberadaan dan izin server tetap diperiksa installer sebelum menulis.

## Yang perlu diisi dulu

1. **01-Personal/IDENTITY.md**: profil yang benar, bahasa, zona waktu, pekerjaan/tanggung jawab, pengalaman relevan dan tautan profesional yang boleh disebut. Isi hanya informasi yang diperlukan; tidak perlu nomor identitas/alamat rumah.
2. **01-Personal/PREFERENCES.md**: gaya jawaban, cara belajar, jam notifikasi, format laporan, batas approval dan data yang boleh/dilarang dikirim ke model AI.
3. **01-Personal/GOALS.md**: maksimal tiga prioritas, hasil terukur, target tanggal, waktu/anggaran yang tersedia dan aksi berikutnya.
4. **03-Projects/PROJECT.md**: salin menjadi satu catatan per proyek, isi tujuan, scope, stakeholder, repo/dokumen berizin, batas perubahan, keputusan, risiko dan langkah berikutnya.
5. **01-Personal/SKILLS.md**: kemampuan berbasis bukti, kontribusi proyek, hasil terverifikasi, izin portofolio, gap dan rencana latihan.
6. **06-Business/SERVICES.md**: layanan yang benar-benar ditawarkan, scope paket, batas revisi, estimasi dan harga yang disetujui. Jangan mengarang testimoni atau keberhasilan klien.

Setelah itu gunakan DAILY untuk jurnal, NOTE untuk riset, CLIENT untuk konteks prospek bersumber, CONTENT untuk brief/draft, DECISIONS untuk alasan keputusan, dan MEETING/WEEKLY untuk notulen/laporan.

## Struktur folder

| Folder | Isi | Role yang banyak memakainya |
| --- | --- | --- |
| 00-System | Aturan Nix, izin, role, kebijakan memori dan template | Semua peran |
| 01-Personal | Identitas, skill, preferensi, tujuan | Personal, Growth |
| 02-Tasks | Catatan konteks dan referensi ID tugas Nix | Semua peran |
| 03-Projects | Tujuan, scope, keputusan dan referensi proyek | Personal, Business, Work |
| 04-Knowledge | Riset bersumber, SOP, pengetahuan teknis, keputusan | Knowledge, Research |
| 05-Journal | Prioritas harian, hasil nyata, refleksi dan ide sementara | Personal, Growth |
| 06-Business | Layanan, konteks prospek/klien, draft konten | Business, Social, Research |
| 07-Reports | Notulen briefing dan evaluasi mingguan | Work, Personal, Business |
| 99-Archive | Catatan nonaktif beserta alasan dan referensi pengganti | Knowledge |

## Pasang di server setelah update Nix

Jalankan sebagai user pemilik Nix. Perintah pertama hanya memeriksa; tidak membuat atau menimpa catatan:

```bash
node /opt/nifserver-ai/current/scripts/setup-vault.mjs
```

Periksa `vault`, `existed`, `existingEntries`, `missing` dan `preserved`. Jika folder belum ada dan `/opt` tidak dapat ditulis user, buat direktori baru dengan pemilik yang benar:

```bash
sudo install -d -m 0700 -o "$(id -un)" -g "$(id -gn)" /opt/nifserver-vault
node /opt/nifserver-ai/current/scripts/setup-vault.mjs --apply
```

Jangan menjalankan `install -d` tersebut untuk mengubah owner/permission vault existing tanpa meninjau kondisinya. Installer sendiri menolak symlink/path tidak aman dan memakai write eksklusif: file yang sudah ada dilewati, bukan diganti. Menjalankan ulang tidak mereset notes yang telah lo isi. Template source ada di `docs/obsidian-vault/`.

## Pakai di Obsidian

Unduh starter ZIP dari Knowledge Center di kantor Nix atau dari `/downloads/nix-obsidian-starter.zip`. Ekstrak, lalu buka folder `nix-obsidian-vault` sebagai vault pada perangkat Obsidian. Ini salinan lokal; tidak otomatis sinkron dengan folder server. Jangan menjalankan aplikasi desktop Obsidian di home server hanya untuk membaca Markdown.

Gunakan satu salinan kerja yang jelas. Jika nantinya menghubungkan storage/sinkronisasi privat existing, tinjau akses, backup dan konflik file lebih dulu. Tidak ada WebDAV/public route/Cloudflare/config Obsidian baru yang dibuat oleh starter ini. ZIP berisi template umum dan placeholder, bukan catatan pribadi atau credential.

Opsional: aktifkan core plugin **Templates**, set folder template ke `00-System/Templates`, lalu gunakan `Templates: Insert template`. Placeholder judul/tanggal tersedia pada template. Lihat [panduan Templates resmi](https://help.obsidian.md/plugins/templates).

## Cara mengisi metadata

Properties berada dalam YAML di awal catatan:

```yaml
---
type: project
status: draft
verified: false
owner: Hanif
updated: null
sources: []
tags: [project]
---
```

`type` mengelompokkan catatan; `status` menunjukkan tahap dokumen; `verified` hanya true setelah dicek; `updated` diisi tanggal ISO saat benar-benar diperbarui; `sources` memuat URL/dokumen/ID tugas; `tags` untuk navigasi. Isi `[isi]` dan placeholder lain setelah informasi tersedia. Properti bertipe tanggal yang belum diketahui dibiarkan kosong/null. Template variables tanggal diberi tanda kutip. Rujukan: [Properties resmi](https://help.obsidian.md/properties).

## Sumber kebenaran dan batas integrasi

- SQLite Nix: tugas, status agent, antrean, approval, CRM, run ID dan bukti publikasi.
- Obsidian: konteks panjang, pengetahuan, brief, keputusan, jurnal dan notulen bersumber.
- Telegram/dashboard: antarmuka untuk memberi tugas dan meninjau hasil pada data Nix yang sama.

Vault tidak menggantikan SQLite. Mengedit Markdown tidak menandai task selesai, mengaktifkan reminder, menyetujui publikasi atau mengirim outreach. Template tidak otomatis dibaca agent: akses read/write dan pemilihan konteks ke model perlu integrasi terpisah yang dapat diverifikasi. Jangan menyatakan vault sudah tersambung hanya karena path environment atau file tersedia.

Briefing ruang rapat saat ini satu sintesis yang mewakili perspektif terpilih, bukan tujuh agent independen saling berbicara. Tautkan ID meeting/task ke notulen, pisahkan rekomendasi dari keputusan yang telah disetujui pemilik.

## Kebersihan data

Jangan masukkan token, password, private key, OTP atau dump konfigurasi. Kontak/requirements prospek harus bersumber dan berizin; purchasing intent tidak boleh diasumsikan. Backup sebelum perubahan besar, pertahankan sejarah keputusan, dan review konteks lama secara berkala. Backup operasional vault belum otomatis dijadwalkan oleh fitur ini.
