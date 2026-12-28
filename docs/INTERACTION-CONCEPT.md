# Konsep Interaksi Kantor Nix

Arahan 10 November 2026 memperluas kantor ke tujuh role, pose bekerja duduk di depan komputer, ruang rapat, dan Obsidian sebagai knowledge center. Source kini menyediakan workstation multi-role, pemisahan status/tugas per role, briefing beragenda/notulen, serta 23 template dan installer vault. Rapat awal satu sintesis lintas perspektif; rapat otonom/multi-agent dan akses AI ke vault belum aktif. Panduan terkini [OFFICE-STUDIO.md](OFFICE-STUDIO.md) memperbarui batas implementasi historis di bawah.

Tanggal: 6 November 2026. Dokumen ini mencatat klarifikasi arah produk dari pengguna setelah implementasi awal Core Workspace.

## Arahan pengguna

- Kantor 3D menjadi layar utama aplikasi setelah login.
- Hindari banyak menu utama seperti dashboard admin yang ada saat ini.
- Klik employee untuk membuka kontrol yang terkait employee tersebut, termasuk memberikan perintah.
- Employee dapat melanjutkan tugas yang sudah diberikan tanpa harus diperintah ulang atau menunggu avatar diklik.

Arahan ini memperjelas pengalaman produk dalam PRD: modul operasional tetap ada di belakang layar, tetapi tidak perlu menjadi halaman/menu navigasi utama terpisah. Kantor 3D dan panel employee kini tersedia; pekerjaan otomatis masih menunggu integrasi OpenClaw. [Brief visual pengguna](3D-OFFICE-BRIEF.md) melengkapi ketentuan ini. Preferensi UI sederhana mengungguli daftar sidebar panjang dalam brief tersebut.

## Rancangan interaksi yang diusulkan

Setelah login, pengguna masuk ke kantor 3D dengan lima area kerja employee. Avatar dan workstation menjadi pintu masuk ke pekerjaannya. Jangan tampilkan sidebar modul permanen sebagai navigasi utama.

Ketika employee dipilih, kamera dapat mendekat dengan lembut dan satu panel kontekstual terbuka. Panel berisi:

- Identitas, peran, serta status operasional yang dapat diverifikasi.
- Kolom perintah/percakapan yang ditujukan ke employee tersebut.
- Tugas aktif, antrean tugas, deadline, dan prioritas.
- Hasil pekerjaan serta riwayat aktivitas employee.
- Draft atau tindakan employee yang menunggu approval.
- Pengaturan tanggung jawab dan aturan kerja otomatis employee.

Informasi ringkas tampil lebih dahulu; detail tugas, kanban, riwayat, dan pengaturan dibuka saat diperlukan di dalam panel/overlay. Jangan memindahkan semua menu sidebar ke banyak tab baru sekaligus.

Menutup panel membawa pengguna kembali ke kantor. Menutup dashboard tidak menghentikan pekerjaan. Indikator pada avatar/meja dapat menunjukkan adanya hasil baru, gangguan, atau permintaan approval berdasarkan data operasional nyata.

Untuk urusan lintas employee, meja/karakter Nix sebagai koordinator dapat membuka ringkasan kantor dan kotak approval. Ini usulan penempatan, bukan permintaan untuk menambahkan menu utama baru. Detail posisi visual masih dapat disesuaikan saat implementasi.

Fallback non-3D tetap disediakan sesuai PRD untuk WebGL yang tidak tersedia dan kebutuhan aksesibilitas, dengan interaksi pilih employee yang sama.

## Dua cara employee menerima pekerjaan

### Perintah langsung

Pengguna memilih employee lalu memberi instruksi, misalnya kepada Content Creator: "Buat lima ide konten untuk jasa pembuatan website."

Sistem perlu membentuk tugas yang terstruktur, menempatkannya dalam antrean employee, menjalankannya melalui OpenClaw, menyimpan hasil/event, lalu memberitahu pengguna. Pemahaman perintah natural language belum tersedia pada aplikasi saat ini.

### Pekerjaan yang berjalan otomatis

Pisahkan tiga hal:

- **Jobdesk:** ruang tanggung jawab dan kemampuan employee.
- **Tugas aktif/antrean:** pekerjaan konkret yang sudah diberikan dan dapat dilanjutkan oleh worker ketika memenuhi syarat.
- **Aturan kerja rutin:** tugas berulang atau pemicu yang disetujui pengguna, dengan jadwal/kondisi, sumber, batas pekerjaan, dan hasil yang diharapkan.

Contoh ilustrasi aturan rutin: Lead Researcher mencari maksimal sepuluh prospek setiap hari pada waktu yang ditentukan; Business Analyst membuat rangkuman mingguan; Sales Assistant menyiapkan draft dari lead yang sudah memenuhi kriteria. Contoh ini belum merupakan jadwal yang diaktifkan atau integrasi sumber yang sudah tersedia.

Jobdesk saja tidak cukup untuk mendefinisikan kapan pekerjaan dimulai dan kapan berhenti. Eksekusi otomatis perlu antrean persisten, scheduler/pemicu di server, batas konkurensi, deduplikasi run, penanganan gagal/retry, serta kontrol aktif/nonaktif. Gunakan mekanisme OpenClaw yang sudah tersedia bila sesuai setelah diverifikasi; jangan membangun scheduler kedua yang bersaing untuk tugas yang sama.

Employee dapat mengambil pekerjaan yang sudah masuk antrean ketika mode otomatis diizinkan. Pekerjaan rutin menghasilkan tugas konkret pada jadwal/pemicu, bukan loop model yang terus berpikir tanpa batas. Jika belum ada tugas yang memenuhi syarat, sistem tidak perlu membuat aktivitas AI palsu.

## Koordinasi dan approval

Contoh alur yang diusulkan: Lead Researcher menemukan prospek dengan sumber yang diizinkan → data tersimpan dan terkualifikasi → Sales Assistant menyiapkan draft → pengguna meninjau draft dari employee atau meja Nix → tindakan eksternal hanya dijalankan melalui jalur yang menegakkan approval.

Tindakan internal yang sudah diotorisasi dapat berjalan sesuai aturan. Komunikasi eksternal, publikasi, dan penghapusan mengikuti persetujuan/konfirmasi yang diwajibkan PRD. Approval harus terikat pada tujuan dan isi yang benar-benar akan dieksekusi serta dicegah dari pemakaian ulang yang tidak sah.

Telegram tetap menjadi akses alternatif ke workforce dan data yang sama, termasuk saat dashboard ditutup.

## Hubungan dengan implementasi yang sudah ada

Fondasi autentikasi, SQLite, employee, tugas, hasil/riwayat, dan approval tetap dipakai. Daftar/kanban dan form yang sudah dibuat dapat digunakan kembali sebagai isi panel kontekstual. Perubahan utama pada UI adalah mengganti navigasi modul dengan interaksi di kantor.

Yang belum tersedia dan tidak boleh diklaim sudah bekerja:

- Konektor eksekusi/event live OpenClaw dan sinkronisasi Telegram.
- Percakapan natural language di panel employee.
- Worker antrean, jadwal rutin, dan eksekusi otomatis.
- Orkestrasi perpindahan pekerjaan antarperan dan pengiriman eksternal.

Instalasi saat ini hanya membuktikan satu agent OpenClaw `main` dengan identitas Nix. Lima employee masih peran logis. Isolasi session, korelasi task/run, dan konkurensi perlu diverifikasi sebelum menampilkan pekerjaan independen per employee. Animasi/status tetap mengikuti bukti aktual; gunakan Unknown saat belum diketahui.
