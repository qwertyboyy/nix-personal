# Aset kantor dan avatar

## Default sederhana — 9 November 2026

Atas permintaan terbaru pemilik, kantor default kini open-plan dengan lima meja di `minimal-office.tsx`. Manusia bergaya sederhana dibuat dari geometri lokal di `simple-avatar.tsx`, dengan rambut, kacamata, warna pakaian dan skin tone berbeda. Tidak ada model/tekstur avatar baru yang perlu diunduh. Lima GLB lama tetap disimpan beserta lisensinya, tetapi tidak dimuat oleh tampilan default.

Gerak napas, menoleh, langkah pendek di area meja, dan sapaan saat dipilih merupakan animasi visual. Status tetap mengikuti backend; Unknown tidak diubah menjadi Idle/Working. Gesture kerja/berpikir hanya memakai status yang benar-benar diterima. `avatar-motion.tsx` memakai satu timer bersama maksimal 25 fps pada demand rendering, berhenti saat tab/canvas tidak terlihat atau pengguna menjeda, dan mengikuti prefers-reduced-motion. DPR 1–1.25, shadow map 1024px, environment lokal sekali render. Shadow tidak dibekukan agar mengikuti posisi avatar yang bergerak.

Meja dan avatar dapat diklik. Nameplate menampilkan nama ringkas; status terlihat saat hover/fokus/dipilih dan tetap tersedia sebagai deskripsi aksesibilitas. Fallback daftar dan kontrol dock keyboard tetap ada. Tidak ada aktivitas/tugas palsu atau model baru di Gateway.

Bagian berikut mendokumentasikan aset dan lingkungan detail lama yang disimpan sebagai arsip, bukan konfigurasi default aktif.

Verifikasi default baru: delapan tes browser lulus, termasuk animasi yang dibuktikan dengan perubahan pixel Canvas, penghentian gambar saat jeda, klik pad meja, reduced-motion, viewport mobile, dan fallback context loss. TypeScript, lint, build, dan smoke backend lulus. Preview lokal ada di `.local/deploy/nix-office-preview.png`. Tampilan baru belum dideploy otomatis; gunakan updater existing dengan source/checksum terbaru dan reload browser. Tidak ada kebutuhan token/env/port baru untuk perubahan visual ini.

Kantor memakai Three.js, React Three Fiber 9, dan Drei 10, dengan React 19. Semua model dan tekstur dilayani dari aplikasi sendiri. Tidak ada URL model, HDR, font, Draco, atau texture CDN pada runtime.

## Sumber avatar

- Pembuat: **Quaternius**.
- Paket: **Universal Base Characters [Standard]**.
- Halaman resmi: https://quaternius.com/packs/universalbasecharacters.html
- Unduhan resmi: https://quaternius.itch.io/universal-base-characters
- Lisensi asli paket menyatakan **CC0 1.0**. Salinan: `apps/dashboard/public/models/employees/LICENSE-Quaternius.txt`.

Model manusia memakai mesh wajah, mata, topology tubuh, skeleton, dan rambut dari paket tersebut. Tidak memakai karakter kotak/voxel. Varian Nix menggunakan model male/female, rambut berbeda, proporsi yang disesuaikan, material kaus/celana/sepatu, kerah, dan pose netral dengan lengan diturunkan. Model dasar tidak dipakai langsung sebagai avatar tanpa pakaian. Pakaian saat ini adalah region material pada mesh dengan kerah tambahan, belum simulasi kain atau kostum terpisah.

Lima GLB mandiri berukuran sekitar 1.9–2.2 MiB per file (sekitar 10 MiB seluruhnya). Tekstur PNG dikecilkan hingga 512px. `manifest.json` di direktori model mencatat sumber, ukuran, dan SHA-256. Model dimuat hanya setelah login dan saat tampilan 3D digunakan. Avatar netral statis untuk status Unknown/Offline. Gerakan halus untuk status yang diketahui merupakan prosedural sederhana, belum animation clips duduk/mengetik/berjalan lengkap.

## Membangun ulang

1. Unduh paket Standard dari halaman resmi; verifikasi lisensinya.
2. Ekstrak GLTF karakter male/female full body beserta BIN, texture kulit/mata/rambut/normal, rambut SimpleParted/Buzzed/Buns/Long dan Beard beserta BIN, serta `License_Standard.txt` ke satu folder lokal yang diabaikan Git.
3. Jalankan `node scripts/prepare-office-avatars.mjs <folder-input>` setelah memasang dependency pengembangan.
4. Periksa lima GLB di browser serta manifest yang diperbarui. Jangan memasukkan ZIP/temp/cookie unduhan ke Git.

Pipeline default membaca `.local/assets/selected`. Script tidak mengunduh atau mengubah server. `sharp` hanya dipakai saat persiapan aset, bukan proses background.

## Lingkungan kantor

Furniture/arsitektur dibuat sebagai komponen mesh lokal: meja, kursi dengan roda dan sandaran, monitor, keyboard, mouse, laptop, buku, lemari, tanaman, lounge, reception, dan meeting room berpartisi kaca. Material PBR dan pencahayaan studio dipakai dengan shadow lokal. Lantai kayu dan signage memakai tekstur canvas deterministik. Ornamen layar monitor bukan data bisnis atau indikator aktivitas agent.

`frameloop="demand"`, DPR 1–1.5, environment 128px sekali render, contact shadow sekali render, shadow kantor statis yang dibekukan, geometri furniture dengan bevel terbatas, serta instancing daun mengurangi beban browser. Performa GPU/HP pengguna dan perangkat produksi belum dapat disimpulkan dari tes software WebGL desktop; fallback daftar tetap tersedia.
# Office Studio — 10 November 2026

Default scene diperluas menjadi tujuh workstation, ruang rapat kaca, kursi, komputer dan lounge dari geometri lokal existing. Tidak ada unduhan model/tekstur baru. SimpleAvatar mempunyai pose duduk dengan kaki ditekuk dan lengan di keyboard; brief meeting memakai kursi yang terpetakan. Status kerja dan penempatan rapat berasal dari bukti backend yang belum kedaluwarsa. Label Html ditempatkan pada portal khusus untuk menjaga lifecycle saat resize/beralih daftar. [Perilaku dan batas](OFFICE-STUDIO.md).

