# Persiapan App Review Threads — Nix Workspace

Status: **paket persiapan, belum diajukan dan belum disetujui Meta**. Kode tersedia lokal; deploy, credential, uji akun nyata, serta kelayakan penggunaan oleh Meta masih harus diverifikasi. Pengajuan dilakukan pemilik di dashboard aplikasi Meta. Nama menu/persyaratan mengikuti dashboard terbaru.

## Cakupan yang benar-benar dibuat

Lead Researcher membuka koneksi Threads, OAuth meminta `threads_basic` dan `threads_keyword_search`, backend memeriksa token, lalu pemilik dapat membaca posting sendiri atau mencoba pencarian kata kunci dan membuka permalink. Hasil tidak disimpan ke CRM, diekspor, dikirim ke model, atau dipakai menghubungi pengguna secara otomatis.

Source 9 November menambahkan Content Creator dengan `threads_content_publish`. Pemilik memberi instruksi satu posting, memilih akun/opsi Posting langsung, dan menekan Buat & posting. Itu mengotorisasi satu hasil AI sebelum ditulis; tidak ada approval ulang isi draf. Backend membuat container, memeriksa status, dan publish; token tidak diberikan ke model. Fitur ini belum dideploy/diuji publikasi nyata. Alur OAuth normal masih gagal pada perluasan token, sementara koneksi manual sudah berhasil; perbaiki dan uji OAuth normal sebelum mengklaim reviewer dapat menyambung akun melalui UI. [Runbook publikasi](THREADS-PUBLISHING.md).

Advanced Access tidak disimpulkan dari scope token, perubahan mode aplikasi, atau hasil pencarian tunggal. UI selalu menyatakan persetujuan publik belum diverifikasi Nix. Tanpa persetujuan, pencarian dapat dibatasi Meta ke posting pengguna sendiri. Lihat [penjelasan di repositori resmi Meta](https://github.com/fbsamples/threads_api/issues/72).

## Checklist sebelum tombol Submit

- Terapkan source/migrasi lewat updater dan konfigurasi aplikasi sesuai [THREADS-SETUP.md](THREADS-SETUP.md).
- Buka `/privacy` dan `/data-deletion` dari browser tanpa sesi; pastikan HTTPS dan kontak publik benar.
- Daftarkan redirect, deauthorize, dan deletion callback dengan URL persis dalam runbook.
- Verifikasi login OAuth nyata dari akun tester, username/expiry dari Meta, pembacaan posting sendiri, dan pencarian sesuai izin saat ini.
- Uji pencabutan akses/penghapusan dan callback Meta nyata; jangan menganggap fixture HMAC telah membuktikan interoperabilitas Meta.
- Konfirmasi penggunaan peninjauan konten untuk kebutuhan bisnis/riset prospek memang termasuk penggunaan yang diizinkan pada permission tersebut. Jika Meta membatasi penggunaan tersebut, sesuaikan fitur atau hentikan pengajuan. Jangan mengganti deskripsi menjadi use case lain agar lolos.
- Siapkan akses reviewer tanpa membuka data pribadi/tugas pemilik. Nix saat ini bukan aplikasi multi-tenant: **jangan membuat akun reviewer pada database produksi yang berisi data pribadi**, karena akun pemilik memiliki akses workspace. Bila reviewer meminta akses aplikasi, gunakan deployment/database uji terisolasi tanpa credential Gateway/Telegram produksi, atau jalur pengujian yang secara eksplisit diterima Meta. Penyiapan lingkungan review belum dilakukan otomatis oleh paket ini.
- Ikuti permintaan tambahan seperti verifikasi bisnis, detail aplikasi, identitas pengelola, atau ketentuan data yang benar-benar muncul. Jangan isi nilai fiktif atau URL placeholder.

## Izin yang diajukan

| Permission               | Alasan fitur                                                                                                                                  | Bukti demo                                                                       |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `threads_basic`          | Mengidentifikasi akun yang menyetujui akses dan membaca posting akun itu                                                                      | OAuth → username yang sesuai → posting akun sendiri                              |
| `threads_keyword_search` | Pencarian kata kunci untuk peninjauan manual konten yang relevan dengan layanan pengembangan web, sesuai akses/penggunaan yang diizinkan Meta | Input kata kunci → request API → hasil/empty/error yang nyata → permalink sumber |
| `threads_content_publish` | Menerbitkan satu posting teks hasil instruksi pemilik, berdasarkan pilihan Posting langsung pada akun sendiri | Checkbox akun tujuan → Buat & posting → konfirmasi Meta → permalink posting |

`threads_profile_discovery`, replies, dan DM bukan bagian implementasi ini; jangan mengajukannya untuk fitur yang belum ada. Approval draft CRM tetap tidak berarti pengiriman outreach tersedia. Pengajuan publishing hanya setelah deployment dan pengujian nyata alur Content Creator.

## Draf jawaban penggunaan aplikasi (English)

Sesuaikan dengan pertanyaan dashboard dan penggunaan nyata. Ini menjelaskan implementasi saat ini, bukan jaminan bahwa use case akan diterima:

> Nix Workspace is a private AI employee workspace operated by its owner. The integration identifies the authorized Threads account, displays its own posts, and provides manual keyword search within Meta's approved access level and permitted purposes. Search results are not persisted as CRM records or sent to AI providers. The owner may also instruct Content Creator to write one text post, explicitly select direct publication to the displayed account, and submit the task. This authorizes that single generated post in advance; there is no second approval of the generated text. The AI receives the owner's writing instruction without Threads credentials. The backend validates the resulting text and uses threads_content_publish to create and publish the post through Meta's API. It records publication status and the permalink when available, and does not resend an ambiguous publish request. Tokens are encrypted server-side. Disconnect and signed Meta deletion callbacks remove connection and publication metadata; independent writing-task instructions and results remain workspace data as disclosed in the privacy policy. Replies, direct messages and automated prospect outreach are not implemented.

Jangan menyatakan aplikasi sudah memiliki Advanced Access atau telah menjalankan pencarian publik jika belum ada bukti. Bila diminta alasan retensi, jelaskan hasil pencarian hanya di memori browser, sedangkan token/identitas akun tersimpan untuk koneksi dan pembaruan token sampai koneksi dihapus. Kebijakan backup harus sesuai praktik pengelola.

## Naskah rekaman layar

Rekam setelah deploy dan uji nyata. Hindari menampilkan `.env`, developer console yang berisi credential, App Secret, token, password, dan data pribadi workspace.

1. Buka halaman login Nix dan tunjukkan tautan Privasi/Penghapusan. Buka kedua halaman, lalu kembali.
2. Masuk ke workspace uji dengan data aman. Klik Lead Researcher → Threads.
3. Klik Hubungkan Threads. Tunjukkan nama aplikasi, akun tester yang benar, serta izin yang diminta di layar Meta. Selesaikan persetujuan.
4. Kembali ke kantor. Tunjukkan username koneksi dan masa berlaku yang benar-benar diperoleh dari Meta.
5. Klik Lihat posting akun sendiri dan buka satu permalink sumber, jika ada posting.
6. Isi kata kunci yang ada pada posting uji yang sah, lalu Cari posting. Tunjukkan hasil nyata beserta sumber, atau error/hasil kosong bila itulah respons API. Jangan mengganti hasil dengan data buatan untuk rekaman review.
7. Jelaskan pembatasan Standard Access jika Advanced Access belum diberikan. Ikuti prosedur pengujian khusus dari Meta jika disediakan; jangan bypass batas akses untuk merekam fitur publik.
8. Klik Hapus koneksi & data Threads. Tunjukkan status belum terhubung. Tunjukkan petunjuk mencabut Website permissions pada Threads.

Untuk `threads_content_publish`, rekam juga alur Content Creator setelah deployment: akun tujuan dan scope tersedia, instruksi satu posting, opsi Posting langsung awalnya tidak terpilih, pemilik memilihnya lalu Buat & posting, hasil PUBLISHED dan permalink yang benar-benar berasal dari Meta. Jelaskan otorisasi di muka untuk teks AI, tanpa mengklaim pemilik meninjau draf yang belum ditampilkan. Jangan memakai respons fixture sebagai rekaman publikasi nyata.

Keterangan waktu/narasi bebas; tidak ada jaminan durasi rekaman atau waktu persetujuan tertentu. Jika fitur belum bisa diuji menurut prosedur yang diminta Meta, selesaikan kendala tersebut sebelum Submit.

## Pengajuan melalui dashboard Meta

1. Pilih aplikasi Nix yang benar dan use case Threads.
2. Cari App Review/Permissions and Features atau pengajuan Advanced Access pada use case.
3. Pilih permission yang dibutuhkan, lengkapi detail penggunaan dan tautan kebijakan, lalu lampirkan rekaman/alur pengujian sesuai form.
4. Tinjau semua data dan persyaratan tambahan. Pemilik menekan Submit dari akun Meta sendiri setelah paket aktual lengkap.
5. Simpan status permohonan dan catatan reviewer tanpa menyimpan credential di repository. Perbaiki hal yang diminta sebelum mengajukan ulang.
6. Jika disetujui, hubungkan ulang bila perlu untuk memperbarui scope, uji hasil sesuai Advanced Access, dan simpan bukti status dari dashboard. Scope tetap bukan bukti persetujuan. Jika ditolak, pertahankan pembatasan API; tidak ada fallback scraping.

Rujukan utama: [alur otorisasi resmi Meta](https://www.postman.com/meta/threads/collection/dht3nzz/threads-api), [sampel resmi](https://github.com/fbsamples/threads_api), dan [batas Advanced Access](https://github.com/fbsamples/threads_api/issues/72). Dokumentasi utama Meta terkena rate limit saat inspeksi; daftar form/kelayakan final wajib dicocokkan pemilik di dashboard yang sedang digunakan.
