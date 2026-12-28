# Koneksi privat OpenClaw

Status: 7 November 2026. Konektor aplikasi saat ini **hanya memeriksa akses baca**, belum menjalankan pekerjaan atau menerima event agent.

## Jalur Tailscale dan SSH

Pengguna memberikan IP Tailscale NIFSERVER `100.80.201.22`. Gateway sebelumnya terverifikasi bind `127.0.0.1:18789` di server. IP Tailscale bukan loopback laptop dan tidak membuat listener loopback server menerima koneksi pada `100.80.201.22:18789` secara otomatis.

Periksa ketersediaan port lokal terlebih dahulu. Bila kosong, buka PowerShell terpisah:

```powershell
ssh -N -T -o ExitOnForwardFailure=yes -L 127.0.0.1:18789:127.0.0.1:18789 hanifsr@100.80.201.22
```

Pertahankan terminal terbuka. Target SSH adalah host Tailscale (port SSH yang sudah ada); tujuan forwarding di server adalah Gateway loopback. Jangan hentikan proses yang tidak diketahui jika port lokal dipakai. Tidak perlu mengubah bind Gateway, Apache, Cloudflare, atau bot Telegram.

Konektor fase ini hanya menerima literal `127.0.0.1` atau `[::1]` dengan `ws/wss`, tanpa credential/path/query di URL. Domain, IP publik, dan IP Tailscale langsung ditolak. Backend yang nanti berjalan pada NIFSERVER dapat memakai loopback langsung.

Pada pemeriksaan awal, SSH non-interaktif ditolak dan port forward belum aktif. Pengguna kemudian menyelesaikan tunnel dan memasukkan token secara lokal. Setelah perbaikan device handshake, probe langsung pada 7 November 2026 pukul 23:41 Asia/Bangkok menghasilkan CONNECTED: Gateway `2026.10.7`, protokol 4, dan agent `main` terverifikasi. Ini bukti pemeriksaan pada waktu tersebut, bukan status live yang berlaku selamanya.

## Setup lokal

```powershell
npm run openclaw:setup
npm run openclaw:check
```

Setup menanyakan URL lokal dan token Gateway yang sudah ada melalui input tersamarkan. Jangan kirim token ke chat, browser, command arguments, screenshot, atau log.

`.env` diperbarui dengan override pada bagian akhir, sambil mempertahankan seluruh isi sebelumnya. Jika sudah ada, salinan dibuat dahulu di `data/config-backups/`. Folder backup berisi credential dan harus tetap privat serta diabaikan Git. Setup menolak `.env` berupa symlink dan menguji hasil decoding yang sama antara loader Node dan dotenv. Tidak ada reset akun/database.

Restart `npm run dev` setelah setup, karena dev runner membaca environment saat mulai. Alamat login harus sama dengan `PUBLIC_APP_URL`, default `http://127.0.0.1:3000` (bukan `localhost`). `openclaw:check` mencetak hasil tersaring dan exit code 1 bila belum CONNECTED.

## Kontrak pemeriksaan

Implementasi dipatok pada source OpenClaw `v2026.10.7`, bukan menebak endpoint HTTP:

- [Versi protokol](https://github.com/openclaw/openclaw/blob/v2026.10.7/packages/gateway-protocol/src/version.ts): protokol 4.
- [Handshake/frame](https://github.com/openclaw/openclaw/blob/v2026.10.7/packages/gateway-protocol/src/schema/frames.ts) dan [identitas probe](https://github.com/openclaw/openclaw/blob/v2026.10.7/packages/gateway-protocol/src/client-info.ts).
- [Metode health](https://github.com/openclaw/openclaw/blob/v2026.10.7/src/gateway/server-methods/health.ts), [schema agent](https://github.com/openclaw/openclaw/blob/v2026.10.7/packages/gateway-protocol/src/schema/agents-models-skills.ts), dan [panduan protokol](https://docs.openclaw.ai/gateway/protocol).

Client menunggu `connect.challenge`, lalu mengirim `connect` sebagai `gateway-client`/`backend` dengan scope `operator.read` dan proof perangkat Ed25519 v3. Proof mengikat fingerprint public key, identitas client, role, scope, token, nonce, waktu dari challenge server, dan platform. Setelah handshake diterima, client hanya memanggil `health` dan `agents.list`. CONNECTED memerlukan handshake cocok, health OK, dan agent tujuan ditemukan. Tidak ada `agent`, `chat.send`, perubahan config, scheduler/model run, atau pengiriman Telegram.

Perbaikan ini mengatasi kegagalan awal READ_ACCESS_DENIED: client tanpa device proof dapat melewati shared-token authentication tetapi Gateway mengosongkan scope; pada kasus NIFSERVER health berhasil dan agents.list ditolak. [Kebijakan source versi terpasang](https://github.com/openclaw/openclaw/blob/v2026.10.7/src/gateway/server/ws-connection/connect-auth.ts) dan [kontrak proof v3](https://github.com/openclaw/openclaw/blob/v2026.10.7/packages/gateway-client/src/device-auth.ts) menjadi acuan.

Identitas Nix dibuat atomik di `data/openclaw/device-identity.json` saat check pertama dengan token. CLI dan backend memakai file yang sama; dapat diatur melalui `OPENCLAW_DEVICE_IDENTITY_PATH`. File berisi private key: tetap privat, diabaikan Git, dan sertakan dalam backup privat konfigurasi. File lama yang rusak, symlink, key yang tidak cocok, atau permission Unix yang terbuka ditolak tanpa regenerasi otomatis. Identitas baru ini milik aplikasi Nix; tidak mengganti identitas/config OpenClaw di server.

Jika Gateway meminta pairing, output tersaring menyertakan public device ID dan request ID. Di server, jalankan `openclaw devices list`, cocokkan client Nix dan scope **operator.read** saja, kemudian setujui request yang tepat dengan `openclaw devices approve <requestId>`. Client tidak mengirim metode approval atau meminta admin/write. Jangan menyetujui perangkat yang tidak dikenali, mengganti client menjadi CLI untuk melewati pemeriksaan, atau menonaktifkan autentikasi. Lihat [panduan devices](https://docs.openclaw.ai/cli/devices).

Token/private key hanya dibaca backend/CLI. Browser tidak menerima URL Gateway, credential, payload mentah, path workspace server, atau respons error upstream. Hasil dibatasi pada status/penjelasan tetap, agent ID tujuan, versi/protokol, waktu pemeriksaan, public device ID, request ID pairing yang tervalidasi, tahap RPC yang ditolak, dan `executionEnabled: false`.

## Antarmuka dan API

Klik indikator **Koneksi OpenClaw** pada header kantor, lalu **Periksa koneksi**. Tersedia juga pada HP. Tidak ada probe otomatis saat backend dimulai atau ketika kantor dibuka.

| Endpoint owner-only | Fungsi |
| --- | --- |
| `GET /api/integrations/openclaw` | Hasil tersimpan tanpa akses jaringan baru |
| `POST /api/integrations/openclaw/check` | Body kosong, proteksi session/Origin/CSRF, maksimum 6 permintaan/menit |

Probe serentak berbagi promise. Hasil dicache 10 detik dan kedaluwarsa setelah 60 detik. GET/snapshot dan UI menampilkan STALE bila bukti terlalu lama. Timeout default 15 detik, dapat disesuaikan lewat `OPENCLAW_CHECK_TIMEOUT_MS` (maksimum 30 detik). Close backend membatalkan pemeriksaan aktif. Tidak ada polling terus menerus atau daemon baru.

| Status | Makna |
| --- | --- |
| NOT_CONFIGURED | Token belum diisi; tidak menghubungi jaringan |
| UNVERIFIED / CHECKING | Belum diperiksa / sedang diperiksa |
| CONNECTED | Handshake, health, dan agent tujuan lolos pemeriksaan baca |
| STALE | Hasil pemeriksaan sudah kedaluwarsa |
| UNREACHABLE | Jaringan/tunnel putus atau timeout; bukan bukti semua agent offline |
| AUTH_FAILED / PAIRING_REQUIRED / READ_ACCESS_DENIED | Autentikasi atau hak baca belum memenuhi syarat |
| UNSUPPORTED_PROTOCOL | Kontrak Gateway belum sesuai |
| AGENT_NOT_FOUND / ERROR | Agent tidak ditemukan atau respons tidak dapat diverifikasi |
| IDENTITY_ERROR | Identitas lokal rusak/tidak dapat disimpan; key tidak direset otomatis |

CONNECTED tidak berarti tugas dikirim, Telegram sehat, atau employee sedang bekerja. Status employee tidak diubah oleh probe. Eksekusi/event lifecycle, isolasi session, pembatasan tools, dan penegakan approval pada jalur eksternal masih harus diverifikasi sebelum pekerjaan dijalankan.
