# Koneksi Threads Nix

Status 9 November 2026: pengguna mengonfirmasi koneksi manual dan pencarian posting milik sendiri berhasil. Diagnosis sebelumnya membuktikan token/profil dan app-authenticated debug valid tanpa field `app_id`; parser telah diperbaiki. Refresh nyata dan Advanced Access belum diverifikasi. Perluasan token OAuth HTTP 400 / Meta 200 masih terpisah. Source terbaru menambahkan [posting langsung Content Creator](THREADS-PUBLISHING.md), belum dideploy/diuji publikasi nyata. [Paket review](THREADS-APP-REVIEW.md).

## Perilaku yang tersedia

Klik Lead Researcher → Threads. Pemilik dapat menghubungkan akun lewat OAuth, membaca posting sendiri, mencoba pencarian kata kunci, membuka permalink sumber, memuat halaman berikutnya, dan menghapus koneksi. Tidak ada menu utama baru, auto-outreach, penyimpanan hasil ke CRM, scraping, atau penerusan hasil ke OpenClaw/DeepSeek/Telegram dalam fitur ini.

OAuth Lead Researcher meminta `threads_basic,threads_keyword_search`. Dari Content Creator, opsi publishing menambahkan `threads_content_publish`; scope publishing existing dipertahankan saat login ulang. Backend memeriksa token dengan Meta sebelum menyimpan, memverifikasi app/account/scopes/expiry, dan mengenkripsi token dengan AES-256-GCM. Scope bukan bukti Advanced Access; UI tetap menulis `belum diverifikasi Nix` untuk pencarian. API bisa membatasi keyword search ke posting pengguna sendiri sebelum izin disetujui.

## 1. Update source di server

Gunakan updater Nix yang sudah ada, jangan installer pertama atau snapshot database laptop. Dari PowerShell di root proyek, setelah arsip terbaru dibuat:

```powershell
scp .local/deploy/nix-source.tar.gz .local/deploy/nix-source.tar.gz.sha256 .local/deploy/nix-update.sh .local/deploy/nix-update.sh.sha256 hanifsr@100.80.201.22:~/
```

Di SSH server:

```bash
cd ~
sha256sum -c nix-update.sh.sha256 && bash nix-update.sh
```

Tunggu `NIX_UPDATE_READY`. Updater memigrasikan database produksi setelah backup. Migrasi baru `202611080002_threads` menambah tabel koneksi/state/bukti penghapusan saja; akun, tugas, automation, dan data existing dipertahankan. Tidak ada perubahan Gateway/Telegram/Apache/Tunnel/port existing.

Di laptop jangan jalankan migrasi ke database yang masih dipakai dev runner. Hentikan runner terlebih dahulu, backup database, lalu `npm run db:migrate`. Pengujian otomatis memakai database terpisah dan tidak memigrasikan database pengguna.

## 2. Daftarkan URL yang sudah dideploy di aplikasi Meta

| Field Meta                                          | Nilai produksi Nix                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------- |
| Valid OAuth Redirect URI                            | `https://nix.nifserver.cloud/api/integrations/threads/callback`      |
| Deauthorize Callback URL                            | `https://nix.nifserver.cloud/api/integrations/threads/deauthorize`   |
| Data Deletion Callback URL                          | `https://nix.nifserver.cloud/api/integrations/threads/data-deletion` |
| Privacy Policy URL                                  | `https://nix.nifserver.cloud/privacy`                                |
| Data Deletion Instructions URL, jika field tersedia | `https://nix.nifserver.cloud/data-deletion`                          |
| App Domains, jika diminta                           | `nix.nifserver.cloud`                                                |

Callback OAuth harus sama persis; bukan root domain, halaman login, URL Gateway, atau alamat `127.0.0.1`. Endpoint deauthorize/data-deletion menerima POST bertanda tangan, sehingga dibuka biasa di browser bukan uji callback yang benar. Callback OAuth dibuka tanpa state/cookie sah akan redirect ke hasil error yang aman.

Kebijakan publik memakai kontak yang disetujui pemilik: `hanifsalmizah0@gmail.com`. Tinjau kebenaran isi sebelum App Review, terutama penanganan backup oleh pengelola. Kedua halaman kebijakan dapat dibaca tanpa login.

## 3. Simpan konfigurasi dengan prompt lokal SSH

Jalankan dari direktori shared, tempat `.env` produksi berada:

```bash
cd /opt/nifserver-ai/shared
../current/node_modules/.bin/tsx --env-file-if-exists=.env ../current/scripts/setup-threads.ts
systemctl --user restart nix-backend.service
```

Masukkan **Threads App ID** dan **Threads App Secret** dari use case Threads. Secret disamarkan; jangan kirim melalui chat, command-line argument, atau screenshot. Setup membackup `.env` sebelum append, mempertahankan konfigurasi OpenClaw dan key enkripsi existing, lalu mengaktifkan `THREADS_ENABLED=1`. Jika app ID existing berbeda, setup menolak pergantian otomatis. Mengganti app memerlukan pelepasan koneksi lama dan peninjauan konfigurasi secara terpisah.

Environment backend:

```dotenv
THREADS_ENABLED=0
THREADS_APP_ID=
THREADS_APP_SECRET=
THREADS_TOKEN_ENCRYPTION_KEY=
```

Setup menghasilkan kunci 32-byte berbentuk 64 karakter hex satu kali. Simpan key dengan aman bersama backup konfigurasi; backup database saja tidak cukup untuk memulihkan token. Jangan merotasi key tanpa migrasi token. Jangan menyalin `.env` lokal ke server. Setup tidak membuat atau mengirim posting/pesan.

Untuk pengembangan lokal yang memakai HTTP, biarkan Threads nonaktif dan gunakan fixture pengujian. OAuth nyata memerlukan origin HTTPS yang sudah dideploy. Nix dapat memperoleh token melalui tombol Hubungkan Threads atau alternatif CLI token resmi di bawah; token tidak ditempel ke browser Nix.

## 4. Hubungkan akun dari kantor

1. Pastikan akun sudah menjadi Threads Tester dan menerima undangan.
2. Login ke Nix, klik Lead Researcher, lalu Hubungkan Threads.
3. Periksa akun dan izin pada halaman Meta, setujui, lalu kembali melalui callback.
4. Buka kembali Lead Researcher untuk memeriksa username, expiry, dan status koneksi yang tersimpan.
5. Klik Lihat posting akun sendiri. Uji kata kunci melalui Cari posting; hasil kosong tidak membuktikan tidak ada posting publik yang cocok.

State OAuth acak di-hash di SQLite, berlaku 10 menit, terikat ke sesi pemilik dan cookie HttpOnly SameSite=Lax khusus callback. Cookie sesi utama tetap SameSite=Strict. Callback memerlukan sesi asal yang masih aktif, mengonsumsi state sekali sebelum exchange, dan menolak hasil jika logout/disconnect/login yang lebih baru membatalkannya.

Meta token debug diverifikasi server-side; app/account berbeda, token kedaluwarsa, atau tanpa `threads_basic` ditolak. Token, App Secret, dan error mentah Meta tidak dikirim ke frontend. Logger request backend menghilangkan semua query string; logging dev Next mengabaikan callback/status penghapusan. Pengelola proxy tambahan wajib menjaga agar query OAuth tidak disalin ke log lain.

## 5. Masa berlaku, pembatasan, dan penghapusan

- Token tidak dianggap berlaku selamanya. Refresh berjalan saat diperlukan dan pemeriksaan ringan setiap jam; hanya token aktif berumur minimal 24 jam dengan sisa masa berlaku maksimal tujuh hari yang dicoba diperbarui. Token kedaluwarsa/dicabut harus dihubungkan ulang.
- Permintaan API dibatasi timeout 12 detik per request dan respons maksimal 2 MiB. Pencarian mengambil 20 posting per halaman; hanya cursor diteruskan ke host API tetap, tidak mengikuti URL `paging.next` dari respons.
- Error izin/429 ditampilkan tanpa retry pencarian otomatis. Batas enam permintaan pencarian per menit di Nix adalah batas aplikasi sendiri, bukan klaim kuota Meta. Kuota Meta tetap berlaku.
- Hapus koneksi & data Threads menghapus koneksi, token, dan pending OAuth di database aktif. Cabut juga izin aplikasi melalui Threads → Website permissions; penghapusan lokal tidak mengklaim sudah mencabut otorisasi Meta.
- Callback deauthorize/penghapusan memeriksa HMAC-SHA256 dengan Threads App Secret. Request tanpa signature valid tidak menghapus data. Bukti penghapusan memakai kode acak dan HMAC subjek selama 30 hari, tanpa ID asli/token/username; callback login yang mendahului penghapusan ditolak.
- Backup lama tidak dibersihkan tombol. Saat restore, pengelola harus menerapkan kembali permintaan penghapusan sebelum integrasi aktif. Akun login Nix dan tugas tidak ikut dihapus.

## Alternatif token resmi dari dashboard (9 November 2026)

Pengguna sudah mengonfirmasi `threads_basic` dan undangan Threads Tester diterima. Log terbaru masih menunjukkan TOKEN_EXTENSION_FAILED, HTTP 400 / Meta code 200. Code 200 tidak menjelaskan permission atau kondisi yang tepat; jangan menyimpulkan ada outage Meta atau bahwa Advanced Access tertentu dibutuhkan hanya dari angka tersebut.

Tool `scripts/connect-threads-token.mjs` dapat memakai token resmi dari **User Token Generator** pada aplikasi Threads yang sama. Ini merupakan alternatif koneksi pemilik; tidak mengubah callback OAuth atau melewati validasi API. Sampel resmi Meta juga mendukung initial access token untuk menguji pembacaan. Token tidak dikirim lewat argumen shell, chat, browser Nix, atau environment baru; prompt lokal menyamarkannya. Buat artefak portable dari laptop dengan `npm run threads:token:package`; bundle ini membawa validator terbaru sehingga tidak memakai parser lama pada source server. Dependency native, Prisma, dan enkripsi tetap memakai instalasi Nix server.

Unggah tool kecil dan checksum dari PowerShell root proyek (artefak tersedia di `.local/deploy/` setelah persiapan):

```powershell
scp .local/deploy/nix-threads-token.mjs .local/deploy/nix-threads-token.mjs.sha256 hanifsr@100.80.201.22:~/
```

Jalankan di SSH; tidak perlu rebuild aplikasi atau restart service untuk metode ini:

```bash
cd ~
sha256sum -c nix-threads-token.mjs.sha256 &&
cd /opt/nifserver-ai/current &&
node --import tsx --env-file=/opt/nifserver-ai/shared/.env "$HOME/nix-threads-token.mjs" --connect
```

Salin token dari Meta → use case Threads → Settings → User Token Generator untuk akun tester yang benar, lalu masukkan di prompt SSH. Tool memperoleh app access token dengan credential konfigurasi Nix, memakainya untuk debug user token, dan memeriksa jenis USER, validitas, scope, expiry, serta kecocokan profil. Jika `app_id` dikembalikan nilainya wajib cocok; jika tidak ada, autentikasi debug memakai app token tetap wajib berhasil. Tidak ada fallback ke debug dengan user token sendiri. API posting akun sendiri juga harus berhasil. Masa berlaku tersisa minimal dua hari; token jangka pendek/nyaris habis ditolak dengan `GENERATE_FRESH_LONG_LIVED_TOKEN`. Buat token baru melalui generator bila itu terjadi.

`--connect` memilih pemilik Nix yang sudah ada (otomatis jika hanya satu), membuat online backup database dengan integrity check, lalu menyimpan token AES-GCM dan metadata melalui transaksi Prisma serta membatalkan state OAuth lama. Race dengan disconnect/penghapusan Meta atau konflik akun pemilik lain menolak penyimpanan. Kunci enkripsi, `.env`, database schema, Gateway dan Telegram tidak diubah. Tidak ada pengiriman posting/pesan.

Hasil `THREADS_TOKEN_CONNECTED` berarti verifikasi serta penyimpanan berhasil pada server yang menjalankan tool. Buka ulang panel Lead Researcher dan pilih **Lihat posting akun sendiri**. Status Advanced Access tetap belum diverifikasi dan pencarian publik masih mengikuti izin Meta. Jangan memulai OAuth lagi untuk menguji hasil impor token; periksa koneksi yang sudah tersimpan.

Opsi `--check` melakukan verifikasi API tanpa menyimpan token/database. Opsi `--self-check` hanya memeriksa loader, dependency, dan konfigurasi, tanpa request Meta atau perubahan database; hasil mencantumkan `validator: APP_AUTHENTICATED_DEBUG` untuk bundle terbaru. Bila gagal, bagikan JSON diagnosis tersaring saja; error mentah tidak dicetak.

### TOKEN_DEBUG_FAILED tanpa kode HTTP/Meta

Diagnosis pengguna 9 November membuktikan respons debug HTTP 200 tidak menyertakan `app_id`, tetapi token valid bertipe USER, scope dasar/pencarian tersedia, expiry masih berlaku, dan profil cocok. Credential aplikasi serta debug dengan app token juga berhasil. Penyebab penolakan parser lama sudah teridentifikasi: `app_id` diwajibkan. Validator terbaru memakai autentikasi app token dan menerima field tersebut tidak ada, sambil tetap menolak mismatch jika dikembalikan. Unggah ulang bundle/checksum terbaru, lalu jalankan `--connect` untuk verifikasi dan penyimpanan; tidak perlu mengulang diagnosis yang sama.

Tool portable terbaru menyediakan `--diagnose`, tanpa membuka/menulis database. Unggah ulang dua file tool/checksum seperti di atas, lalu ganti flag terakhir menjadi `--diagnose`. Masukkan token Threads yang sama melalui prompt lokal tersamarkan. Tool melakukan maksimal empat request GET berurutan: debug dengan token pengguna, baca profil, periksa credential aplikasi melalui endpoint app token resmi, dan debug dengan autentikasi app token jika tersedia. Setiap request dibatasi 12 detik/2 MiB dan redirect ditolak.

Hasil `THREADS_TOKEN_DIAGNOSIS` hanya berisi tipe dari daftar field tetap, enum jenis token yang diizinkan, boolean validitas/kecocokan, serta kode HTTP/Meta numerik. ID, username, scope tak dikenal, nilai field, nama key tak dikenal, URL, token, App Secret, dan pesan Meta mentah tidak dicetak. App ID yang tidak dikembalikan dilaporkan `configuredAppMatchesIfReturned: null`, bukan dianggap cocok atau salah. Hasil ini dipakai untuk memperbaiki parser atau konfigurasi setelah struktur nyata diketahui; tidak mengklaim koneksi berhasil.

Metode ini belum membuktikan penyebab kegagalan perluasan token OAuth. Bukti API nyata berasal dari diagnosis tersaring yang dijalankan pengguna dan konfirmasi connected pada 9 November; tampilan posting di panel serta refresh nyata masih menunggu konfirmasi. Masa berlaku/refresh tetap tunduk pada Meta. Rujukan: [dukungan initial token pada sampel resmi](https://github.com/fbsamples/threads_api/blob/main/.env.template) dan [pemeriksaan/pembacaan pada sampel](https://github.com/fbsamples/threads_api/blob/main/src/index.js).

## Diagnosis callback login

### Koneksi berubah setelah mencoba login ulang

Laporan pengguna 9 November: koneksi manual sebelumnya berhasil dan pencarian mengembalikan hasil kosong; setelah menekan hubungkan kembali, panel menampilkan belum terhubung. Penyebab perubahan data pada server belum diketahui. Source lokal `ThreadsService.begin` hanya mengganti generation dan state OAuth, tanpa menghapus token/profil/expiry. Kegagalan pertukaran token atau pembatalan login tidak semestinya menghapus koneksi lama; callback penghapusan Meta yang sah dan penghapusan eksplisit tetap berlaku.

Pulihkan lewat tool portable `--connect` di atas; tool memverifikasi token dan membuat backup sebelum menyimpan. Jika verifikasi gagal, bagikan hanya reason/kode numerik tersaring. Jangan menganggap hasil pencarian kosong atau status Advanced Access sebagai alasan menghapus/menghubungkan ulang akun.

Source UI terbaru menampilkan **Cek status koneksi** untuk koneksi aktif. Tombol ini hanya membaca status tersimpan di backend, tanpa OAuth atau request baru ke Meta. Login ulang ada pada **Ubah akun atau izin → Lanjutkan login Meta**; penghapusan juga memerlukan konfirmasi terpisah. Halaman hasil OAuth menjelaskan hasil percobaan terbaru, bukan menyatakan status koneksi lama. Perubahan UI memerlukan update source/build di server; pemulihan CLI tidak memerlukan rebuild.

Perbaikan kontrak request token 8 November: client memakai host canonical `graph.threads.com` / `www.threads.com` dan mengirim `access_token` sebagai parameter GET backend sesuai [sampel resmi Meta terbaru](https://github.com/fbsamples/threads_api/blob/main/src/index.js). Exchange awal tetap POST form tanpa credential di query. Perbaikan 9 November menambahkan app access token untuk autentikasi debug; field `app_id` opsional tetapi mismatch tetap ditolak. Validitas, jenis token, account/scope/expiry tetap diperiksa, redirect ditolak, serta URL Graph yang memuat token/secret tidak pernah dikirim ke browser atau log. Refresh dan pembacaan memakai kontrak GET yang sama.

Kode lama hanya mengirim token pada header Bearer; fixture sekarang menolak exchange tanpa parameter `access_token` dan menguji kebocoran credential dari exception URL. Kegagalan pengguna tercatat HTTP 400 / Meta `452` / subcode `4279019`; angka itu sendiri belum membuktikan penyebab tertentu. Setelah update source, lakukan satu login baru. Bila masih gagal dengan reason/kode yang sama, periksa pasangan **Threads App ID/Threads App Secret**, bukan pasangan umum Meta, lalu bagikan hanya event diagnosis tersaring. Tidak ada migrasi database atau perubahan credential otomatis pada perbaikan ini.

Update diagnosis 8 November 2026: halaman hasil OAuth menampilkan `Kode diagnosis` dari daftar tetap. Error mentah Meta, authorization code, state, token, App Secret, dan URL upstream tidak diteruskan ke halaman. Backend menulis event `THREADS_OAUTH_FAILED` dengan reason tetap dan hanya kode HTTP/Meta/subcode numerik yang valid bila tersedia.

| Kode                                              | Pemeriksaan berikutnya                                                                                                                        |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `COOKIE_MISSING`                                  | Gunakan browser/domain Nix yang sama untuk seluruh alur; izinkan cookie situs dan mulai login baru.                                           |
| `STATE_INVALID`                                   | Callback sudah dipakai, lewat 10 menit, atau diganti percobaan baru. Mulai sekali dari Lead Researcher, jangan reload callback lama.          |
| `SESSION_EXPIRED`                                 | Masuk kembali ke Nix sebelum memulai koneksi baru.                                                                                            |
| `CODE_EXCHANGE_FAILED`                            | Periksa log kode respons Meta, konektivitas server, pasangan Threads App ID/Secret dan callback; kode sekali pakai memerlukan percobaan baru. |
| `TOKEN_EXTENSION_FAILED`                          | Penukaran kode berhasil tetapi pertukaran token jangka panjang gagal; lihat kode Meta di log aman.                                            |
| `APP_TOKEN_FAILED`                                | Pengambilan app access token gagal; periksa pasangan Threads App ID/Secret dan kode respons Meta pada log aman.                               |
| `TOKEN_DEBUG_FAILED`                              | Pemeriksaan token ditolak/gagal; lihat kode respons Meta pada log aman.                                                                       |
| `APP_ID_MISMATCH` / `ACCOUNT_ID_MISMATCH`         | Identitas pada token tidak cocok dengan aplikasi/profil; verifikasi tetap menolak koneksi.                                                    |
| `BASIC_SCOPE_MISSING` / `PROVIDER_DENIED`         | Periksa izin aplikasi, undangan tester, dan persetujuan akun di Meta.                                                                         |
| `STATE_STORAGE_FAILED` / `SAVE_CONNECTION_FAILED` | Periksa migrasi SQLite, akses tulis/lock database, dan kemungkinan akun sudah dimiliki koneksi Nix lain.                                      |

Jika login sudah gagal sebelum layar persetujuan terlihat, itu sendiri belum membuktikan penyebabnya. Meta juga dapat menggunakan otorisasi sebelumnya. Gunakan reason aktual, jangan otomatis mengganti scope, secret, atau pengaturan server.

Setelah meng-update source lewat updater yang sama, coba satu login baru. Jangan ulangi `threads:setup` atau mengganti key hanya untuk diagnosis. Untuk melihat event aman di SSH:

```bash
journalctl --user -u nix-backend.service --since "10 minutes ago" --grep THREADS_OAUTH_FAILED --no-pager
```

Bagikan hanya kode diagnosis atau baris event tersebut; jangan membagikan seluruh URL callback, `.env`, atau payload respons Meta. Interoperabilitas live masih memerlukan pengujian di server pemilik.

## Referensi dan batas verifikasi

Kontrak OAuth, exchange/refresh/debug, profil, serta keyword search dirujuk dari [sampel resmi Meta terbaru](https://github.com/fbsamples/threads_api/blob/main/src/index.js), [koleksi resmi Meta](https://github.com/fbsamples/threads_api/blob/main/postman/threads-api.postman_collection.json), dan [workspace resmi Postman](https://www.postman.com/meta/threads/collection/dht3nzz/threads-api). Sampel terbaru memakai `graph.threads.com` dan otorisasi `www.threads.com`, sementara koleksi Postman masih memuat `.net`; client mengikuti host canonical pada sampel terbaru dan tidak mengikuti redirect. [Sampel resmi](https://github.com/fbsamples/threads_api) menjelaskan ID/secret khusus Threads dan callback HTTPS. [Penjelasan kontributor Meta](https://github.com/fbsamples/threads_api/issues/72) membedakan scope dan Advanced Access.

Halaman developer utama mengembalikan HTTP 429 saat inspeksi 8 November 2026. Menu dan persyaratan review akhir perlu dicocokkan lagi dengan dashboard akun. Implementasi callback signed_request mengikuti format HMAC-SHA256 Meta; interoperabilitas live callback Meta belum diuji. [Implementasi format signature resmi Meta](https://github.com/facebookarchive/php-graph-sdk/blob/5.x/src/Facebook/SignedRequest.php).
