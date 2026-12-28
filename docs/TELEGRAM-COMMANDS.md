# Mengatur semua peran Nix melalui Telegram

Source 9 November 2026. Pengguna mengonfirmasi baca akun dan posting Threads sudah berhasil. Router command ini sudah tersedia di source lokal; **belum dipasang atau diuji pada bot server**. SSH dari sesi pengembangan ditolak, sehingga kesehatan Gateway/channel saat ini belum diperiksa ulang. Jangan menganggap command sudah aktif hanya karena aplikasi dibuild.

## Perintah dan pemetaan peran

Ketika plugin aktif, ketik `/` di chat pribadi bot OpenClaw existing. Menu command native OpenClaw mencakup:

| Command | Peran dalam `konsep.md` | Profil employee existing |
| --- | --- | --- |
| `/personal <instruksi>` | Personal Assistant | Personal Assistant |
| `/knowledge <instruksi>` | Second Brain & Knowledge Manager | Personal Assistant |
| `/business <instruksi>` | Business Development Assistant | Sales Assistant |
| `/social <instruksi>` | Social Media & Marketing Assistant | Content Creator |
| `/research <instruksi>` | Research Assistant | Lead Researcher |
| `/work <instruksi>` | Work & Data Assistant | Business Analyst |
| `/growth <instruksi>` | Personal Development Assistant | Personal Assistant |

Ini tujuh kemampuan logis pada workforce existing, bukan tujuh proses/model baru. `Task.nixRole` dan `Routine.nixRole` menyimpan spesialisasi; profil kantor yang sudah ada dipertahankan. Konteks peran, bahasa Indonesia, gaya komunikasi, batas data/tool, dan prinsip anti-fabrikasi berasal dari `konsep.md`. Identitas/profil lengkap dan catatan pribadi tidak otomatis diunggah ke model atau ditulis ulang ke workspace OpenClaw.

Contoh:

```text
/personal Susun prioritas dari data tugas yang tersedia
/knowledge Susun catatan keputusan berikut: ...
/business Siapkan draft proposal website untuk UMKM berdasarkan brief ini: ...
/social Buat kalender konten edukasi API selama seminggu
/research Bandingkan dokumentasi resmi dua library berikut: ...
/work Periksa duplikasi pada data teks berikut: ...
/growth Latihan interview backend Node.js
```

Command peran tanpa instruksi menampilkan penjelasan, tanpa membuat tugas. `/assign <peran> <instruksi>` setara dengan command peran. Setiap instruksi baru adalah tugas baru; command tidak mengganti role percakapan natural-language berikutnya secara permanen. Chat biasa tetap diproses OpenClaw existing.

| Command | Perilaku |
| --- | --- |
| `/nix` | Bantuan dan tujuh peran |
| `/nix status`, `/report` | Hitungan tugas/approval dari SQLite dan status worker terakhir |
| `/employees` | Profil employee dan status terverifikasi; status stale menjadi Unknown |
| `/tasks [peran] [halaman]` | Delapan tugas per halaman; mencakup dashboard dan Telegram |
| `/result <id> [halaman]` | Status, hasil tersimpan, error dan URL publikasi bila tersedia |
| `/today` | Tugas dibuat hari ini menurut Asia/Jakarta; bukan klaim semua deadline hari ini |
| `/activity` | Sepuluh aktivitas tercatat terbaru |
| `/approvals [id]` | Daftar pending atau payload lengkap satu approval dengan kode review |
| `/nix approve\|reject <id> <kode>` | Policy/hash/expiry sama dengan dashboard; keputusan dicatat, outreach belum dikirim |
| `/findclients <kriteria>` | Tugas Research Assistant dengan sumber dan batas riset eksplisit |
| `/leads`, `/pipeline` | Delapan lead terbaru dan hitungan per tahap CRM yang benar-benar tersimpan |
| `/nix cancel <id-tugas>` | Hanya membatalkan antrean yang belum dikirim ke Gateway |
| `/nix routines` | Hingga 20 rutinitas, versi, jam dan status sinkronisasi |
| `/nix daily <peran> <HH:mm> <instruksi>` | Rutinitas setiap hari WIB untuk salah satu tujuh peran; hasil ke chat pribadi |
| `/nix pause\|resume <id-rutin> <versi>` | Perubahan dengan kontrol versi; menunggu konfirmasi scheduler |

`/help` dan `/status` adalah command bawaan OpenClaw yang tidak ditimpa plugin. `/nix` dan `/nix status` mengakses aplikasi Nix. Jika nama command bertabrakan dengan plugin/skill existing, selesaikan konflik sebelum mengaktifkan plugin; jangan hapus/menimpa handler lama secara otomatis. Semua subcommand tetap dapat diakses melalui `/nix <command> ...`.

## Draft dan approval Threads

```text
/threads
/threads draft Buat satu posting edukasi tentang pentingnya backup untuk UMKM
/tasks social
/result ID_TUGAS
/threads publish ID_TUGAS KODE_REVIEW_DARI_RESULT
/result ID_TUGAS
```

`/social` membuat draft/strategi biasa. `/threads draft` khusus satu posting teks JSON dengan batas teks yang sama dengan publisher existing. Tidak ada izin terbit ketika membuat draft. `/result` menampilkan teks dan kode review terikat pada ID tugas, versi tugas, teks persis dan generation akun. Perintah publish mengotorisasi satu outbox existing; token tidak diberikan ke model/plugin. Akun/teks yang berubah membuat kode review lama ditolak. Request yang sama tidak membuat publikasi kedua. Status belum disebut terbit sampai publisher menerima bukti Meta. Hasil akhir dan URL publikasi diperiksa melalui `/result`; belum ada notifikasi final publish khusus Telegram.

Approval email/DM memakai policy dashboard yang sama dan tidak menjalankan pengiriman. Payload panjang yang tidak muat utuh di Telegram harus direview di dashboard; plugin tidak memberikan kode persetujuan untuk preview parsial.

## Arsitektur dan akses

`Telegram existing → api.registerCommand → plugin Nix → Unix socket privat → service command backend → transaksi SQLite → worker OpenClaw existing`.

Plugin berada di `deploy/openclaw-plugin`, tanpa dependency atau token bot. Backend membuka Unix socket hanya jika `NIX_TELEGRAM_SOCKET_PATH` diisi. Parent harus dimiliki user service dan mode 0700; socket mode 0600. Endpoint `/command` hanya ada pada listener socket terpisah, tidak pada HTTP dashboard. Tidak membuka port, webhook, polling Telegram atau proses backend kedua. Gateway dan backend harus berjalan pada host serta akun OS yang sama. Akun OS tersebut merupakan batas kepercayaan; user lain dengan akses sebagai akun itu sudah memiliki akses ke database/config existing.

Manifest secara eksplisit menyetel `activation.onStartup: true` dan `activation.onChannels: ["telegram"]`, agar handler command tersedia ketika Gateway menyiapkan channel/menu. Manifest awal 9 November belum memuat deklarasi ini. Menurut [kontrak aktivasi v2026.10.7](https://github.com/openclaw/openclaw/blob/v2026.10.7/docs/plugins/manifest/capabilities.md), menghilangkan `onStartup` tidak lagi mengaktifkan import startup secara implisit. Perbaikan source 10 November belum membuktikan bahwa plugin live sudah termuat.

Jika `/nix` ditanggapi seperti chat biasa, periksa `openclaw plugins info nix-telegram-commands`, `openclaw plugins inspect nix-telegram-commands --runtime --json`, serta setting menu `commands.native` dan `channels.telegram.commands.native` sebelum mengubah konfigurasi. Cold info/inspect tidak membuktikan Gateway aktif telah mengimpor plugin. Setelah memperbaiki manifest pada lokasi plugin yang benar dan membackup file lama, gunakan reload plugin resmi. Jangan menambahkan menu lewat BotFather sebagai pengganti handler: menu saja tidak menjalankan command Nix. Jika `/nix` sudah memberikan menu deterministik Nix tetapi pilihan `/` belum muncul, periksa log `setMyCommands`, limit menu dan kesehatan channel sesuai [troubleshooting Telegram resmi](https://docs.openclaw.ai/channels/telegram/troubleshooting).

Handler mensyaratkan channel `telegram`, account `default`, pengirim diotorisasi OpenClaw, sumber private yang cocok dan tanpa thread/group. Service mengecek ulang identitas terhadap `AutomationSettings.telegramTo` dan otorisasi setup pada **setiap command**, termasuk read/replay. Scope pairing bot saja tidak cukup untuk membaca data pemilik.

Mutasi dan receipt request UUID tersimpan dalam satu transaksi. Retry transport memakai request ID yang sama; fingerprint berbeda ditolak. Receipt tidak dihapus otomatis agar request lama tidak bisa mengulang efek. Update Telegram yang duplikat sebelum masuk handler tetap bergantung pada deduplikasi inbound OpenClaw; handler resmi tidak menyediakan ID pesan/update pada kontrak versi ini. Mengetik ulang command sebagai pesan baru menghasilkan tugas baru. Bila status koneksi belum jelas, cek `/tasks` sebelum mengirim penugasan ulang.

Hasil semua tugas dari command dikirim melalui delivery native ke tujuan pribadi setup. Tugas dashboard employee non-personal mempertahankan delivery existing. Delivery belum pasti membuat tugas Telegram BLOCKED/UNKNOWN; keberhasilan model saja tidak cukup. Tidak ada izin tool tambahan: researcher/analyst hanya riset publik, peran lainnya teks saja.

## Aktivasi di NIFSERVER

Jalankan sebagai akun yang menjalankan Nix dan OpenClaw (`hanifsr` pada snapshot lama). Langkah ini belum dijalankan oleh sesi pengembangan. Gunakan updater existing dengan backup/migrasi, bukan instalasi pertama/import ulang database.

1. **Sebelum perubahan OpenClaw**, inspeksi instalasi saat ini:

   ```bash
   openclaw --version
   openclaw gateway status
   openclaw agents list --bindings
   openclaw channels status --probe
   openclaw config get gateway.auth.mode
   openclaw config get agents.defaults.workspace
   openclaw plugins list
   ```

   Cocokkan source plugin dengan versi `2026.10.7`, agent `main`, channel/default account, direktori workspace, private pairing/allowlist, dan auth existing. Jangan cetak token atau seluruh config ke chat/log. Periksa command existing melalui `/help` sebelum instalasi. Jika versi atau bentuk `senderId/from/accountId` berbeda, periksa kontrak host lebih dulu; plugin menolak konteks yang tidak cocok.

2. Update release Nix melalui [runbook deployment](../deploy/README.md). Migration `202611090002_telegram_roles` bersifat aditif. Updater membackup database sebelum migrasi. Akun/token Threads dan data existing tidak diimpor ulang. Pastikan setup automation sudah mengonfirmasi satu chat pribadi dan execution enabled, mengikuti [AUTOMATION.md](AUTOMATION.md).

3. Siapkan direktori privat dan backup environment sebelum edit:

   ```bash
   umask 077
   install -d -m 0700 /opt/nifserver-ai/shared/data/telegram-bridge
   cp -p /opt/nifserver-ai/shared/.env "/opt/nifserver-ai/shared/.env.before-telegram-$(date +%Y%m%d-%H%M%S).bak"
   ```

   Edit shared `.env`, tambahkan/perbarui satu field berikut tanpa mengganti field lain:

   ```dotenv
   NIX_TELEGRAM_SOCKET_PATH=/opt/nifserver-ai/shared/data/telegram-bridge/commands.sock
   ```

   Restart **backend Nix** dan pastikan socket/private mode tersedia:

   ```bash
   systemctl --user restart nix-backend.service
   stat -c '%a %U %F' /opt/nifserver-ai/shared/data/telegram-bridge /opt/nifserver-ai/shared/data/telegram-bridge/commands.sock
   ```

4. Backup file konfigurasi OpenClaw **aktual** yang dilaporkan gateway status (snapshot lama `/home/hanifsr/.openclaw/openclaw.json`). Jika path tersebut masih cocok:

   ```bash
   cp -p /home/hanifsr/.openclaw/openclaw.json "/home/hanifsr/.openclaw/openclaw.json.before-nix-commands-$(date +%Y%m%d-%H%M%S).bak"
   openclaw plugins install --link /opt/nifserver-ai/current/deploy/openclaw-plugin
   openclaw plugins enable nix-telegram-commands
   openclaw plugins info nix-telegram-commands
   ```

   Link menunjuk symlink `current` sehingga release source ikut updater; lihat resolved plugin path saat update berikutnya karena host dapat mengkanonisasi link ke release tertentu. Ini hanya menambahkan plugin Nix, tidak mengganti `channels.telegram`, bot token, routing agent, workspace notes, atau auth. Hormati consent/capability policy yang ditampilkan CLI. Jangan memakai `--force` atau mengubah allowlist existing untuk melewati penolakan. Jika CLI meminta reload, gunakan lifecycle plugin resmi sesuai versi terpasang; hindari restart Gateway keseluruhan tanpa meninjau dampaknya terhadap job aktif.

5. Uji private owner chat: ketik `/`, `/nix`, `/employees`, `/tasks`, lalu satu tugas aman `/research Cari dokumentasi resmi Node.js tentang event loop`. Cocokkan ID dan source Telegram di dashboard, cek hasil delivery dan status aktual. Coba akun lain/group untuk memastikan data tidak terbuka. Dashboard dapat ditutup. Untuk Threads, uji draft tanpa publish dahulu; publish hanya setelah membaca teks, akun dan kode review. Setelah instalasi, probe channel lagi dan pastikan chat biasa existing tetap berfungsi.

Rollback: disable hanya `nix-telegram-commands` melalui CLI resmi; kosongkan field socket pada env setelah backup dan restart backend Nix. Jangan restore seluruh config/SQLite otomatis. Rutinitas native yang sudah diterima tetap ada; pause dahulu bila memang ingin menghentikannya. Tidak menghapus schema/tugas/audit/receipt.

## Batas fitur dan bukti

- Konteks peran dari konsep bukan bukti bahwa Obsidian, calendar, Excel/file upload, memory lintas sesi, pencarian publik Threads atau pengiriman email sudah terhubung. Input command saat ini teks; catatan tersimpan sebagai tugas/hasil Nix, bukan write otomatis ke Vault. File/CRM mutasi lanjutan memerlukan implementasi sendiri.
- `/findclients` menghasilkan riset dan tidak otomatis menambahkan record CRM atau menghubungi prospek. `/leads` dan `/pipeline` hanya membaca data tersimpan.
- Perubahan rutin baru belum aktif sebelum versi tersinkron dan job native terbaca; pause tidak menghentikan run yang telah berjalan. Laporan standar harian existing tetap dipertahankan.
- Pengujian lokal mencakup auth/private context, tujuh role, idempotency, delivery unknown, transaksi tugas, rutinitas, approval, account-bound publish review dan transport socket aktual (Windows named pipe). Mode/ownership Unix socket Linux dan menu/delivery bot live masih perlu diuji pada host target. Tidak ada request Meta publikasi nyata dari tes ini.

Kontrak diverifikasi dari source resmi tag [`v2026.10.7` (command context)](https://github.com/openclaw/openclaw/blob/v2026.10.7/src/plugins/plugin-command.types.ts), [nama reserved/registrasi](https://github.com/openclaw/openclaw/blob/v2026.10.7/src/plugins/command-registration.ts), [plugin API](https://github.com/openclaw/openclaw/blob/v2026.10.7/src/plugins/plugin-api.types.ts), [manifest](https://github.com/openclaw/openclaw/blob/v2026.10.7/docs/plugins/manifest.md), serta [CLI plugin resmi](https://docs.openclaw.ai/cli/plugins).
