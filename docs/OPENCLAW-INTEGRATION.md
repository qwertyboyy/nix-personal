# Baseline Integrasi OpenClaw

Source 9 November 2026 menambahkan plugin command native untuk tujuh peran konsep pada Telegram existing, tanpa agent/Gateway/bot baru. Kontrak `registerCommand`, private sender context dan reserved names diverifikasi dari source resmi tag v2026.10.7. Instalasi plugin memerlukan pemeriksaan ulang versi, Gateway, agent/workspace/auth dan channel aktual; sesi ini tidak dapat SSH ke server. Lihat [TELEGRAM-COMMANDS.md](TELEGRAM-COMMANDS.md). Source lokal sudah diuji, plugin/menu/delivery live belum.

Pembaruan source 8 November 2026: eksekusi memakai cron native v2026.10.7, declaration key, tool cap, dan operator.admin setelah setup. Laporan Nix memakai delivery Telegram existing pukul 08.00 WIB. Probe baca tetap terpisah. Native scheduler nyata aktif dengan dua job existing yang dipertahankan; eksekusi/delivery baru menunggu update/setup server. Lihat [AUTOMATION.md](AUTOMATION.md).

Tanggal snapshot: 6 November 2026 (Asia/Bangkok).

Sumber: informasi pengguna dan output CLI yang disalin dari NIFSERVER. Tidak ada pemeriksaan langsung atau perubahan server dari workspace lokal.

## Gateway yang sudah tersedia

| Item                                | Hasil dari output CLI                                         |
| ----------------------------------- | ------------------------------------------------------------- |
| OpenClaw CLI                        | `2026.10.7 (157d8c2)`                                         |
| Versi Gateway                       | `2026.10.7`                                                   |
| User Linux                          | `hanifsr`                                                     |
| Hostname                            | `nifserver`                                                   |
| Pengelola service                   | systemd user; enabled                                         |
| Service file                        | `/home/hanifsr/.config/systemd/user/openclaw-gateway.service` |
| Runtime saat diperiksa              | `running`, state `active`, substate `running`, last exit `0`  |
| Connectivity check                  | `ok`                                                          |
| Capability pemeriksaan              | `read-only`                                                   |
| Bind                                | `loopback` / `127.0.0.1`                                      |
| Port                                | `18789`, dari argumen service                                 |
| Endpoint WebSocket lokal            | `ws://127.0.0.1:18789`                                        |
| Control UI OpenClaw                 | `http://127.0.0.1:18789/`                                     |
| Listening                           | `127.0.0.1:18789`                                             |
| Mode autentikasi                    | `token`                                                       |
| Config CLI dan service              | `/home/hanifsr/.openclaw/openclaw.json`                       |
| Working directory service           | `/home/hanifsr`                                               |
| Environment service yang dilaporkan | `OPENCLAW_GATEWAY_PORT=18789`                                 |
| File log saat snapshot              | `/tmp/openclaw/openclaw-2026-11-06.log`                       |
| Host desktop                        | disabled                                                      |

Command service yang dilaporkan:

```text
/usr/bin/node --max-old-space-size=2048 /home/hanifsr/.npm-global/lib/node_modules/openclaw/dist/index.js gateway --port 18789
```

CLI berada di `/home/hanifsr/.npm-global/bin/openclaw`. Batas old-space Node pada command adalah 2048 MiB; angka tersebut bukan ukuran penggunaan RAM aktual. Output juga melaporkan physical capacity 3807 MiB dan runtime V8 ceiling belum diukur.

Pembacaan konfigurasi terpisah menghasilkan:

```text
gateway.port      = 18789
gateway.bind      = loopback
gateway.auth.mode = token
```

Alamat `127.0.0.1` merujuk ke mesin/tempat proses berjalan. Endpoint di atas tersedia bagi klien lokal server; endpoint ini bukan alamat akses langsung dari laptop. Dalam rencana deploy backend pada host yang sama, backend menggunakan koneksi lokal tersebut. Jika development membutuhkan akses dari laptop, tentukan koneksi privat atau SSH tunnel tanpa membuka Gateway ke publik. Jika memakai container, jaringan container perlu diperiksa tersendiri.

## Agent yang tersedia

Hanya satu agent yang terlihat dalam output `openclaw agents list --bindings`:

| Item                           | Hasil                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------ |
| Agent ID                       | `main`                                                                         |
| Default                        | Ya                                                                             |
| Identitas                      | Nix, ikon petir, dari config                                                   |
| Workspace                      | `/home/hanifsr/.openclaw/workspace`                                            |
| Agent directory                | `/home/hanifsr/.openclaw/agents/main/agent`                                    |
| Model ID                       | `deepseek/deepseek-v4-pro`                                                     |
| Referensi model terkonfigurasi | `deepseek/deepseek-v4-pro@deepseek:setup-a10c9e27-effb-4fd9-b3c9-6d2c7f91a81b` |
| Routing rules eksplisit        | `0`                                                                            |
| Routing                        | default, tanpa aturan eksplisit                                                |
| Provider/channel               | `Telegram default: configured`                                                 |

Referensi model di atas adalah identifier konfigurasi yang muncul pada CLI, bukan API key. Tidak ada token, password, atau API key yang diterima maupun disimpan dalam dokumen ini.

Pernyataan awal pengguna bahwa memakai agent "openclaw" diperjelas oleh CLI: ID agent aktual adalah `main`, sedangkan OpenClaw adalah engine-nya.

## Telegram

Pengguna menyatakan bot sudah terhubung ke OpenClaw di server. CLI menunjukkan akun Telegram `default` terkonfigurasi dan agent `main` adalah default tanpa binding eksplisit.

Itu belum merupakan hasil live probe atau bukti pengujian interaksi end-to-end pada sesi ini. Jangan menganggap command Telegram dalam PRD sudah diimplementasikan atau data Telegram sudah tersinkron dengan database Nix.

Gunakan channel yang ada. Jangan membuat bot lain atau consumer polling/webhook tambahan yang bersaing dengan OpenClaw. Metode integrasi Nix dengan jalur Telegram perlu diverifikasi terhadap interface yang tersedia.

## Makna capability dan batas bukti

`Connectivity check: ok` membuktikan Gateway dapat dihubungi dari lingkungan CLI server saat diperiksa.

`Capability: read-only` menyatakan kemampuan autentikasi/akses yang dapat dibuktikan pemeriksaan tersebut. Hasil ini tidak membuktikan konektor Nix sudah memiliki hak mengirim pekerjaan, dan tidak menyatakan bahwa seluruh tools agent dibatasi hanya membaca. Periksa scope dan jalur autentikasi yang benar saat mengimplementasikan konektor.

Referensi pembacaan: [Gateway query](https://docs.openclaw.ai/cli/gateway/query), [Gateway ports and remote mode](https://docs.openclaw.ai/help/faq/gateway-ports-and-remote-mode), [Agents CLI](https://docs.openclaw.ai/cli/agents), dan [Config CLI](https://docs.openclaw.ai/cli/config). Dokumentasi online dapat berubah; konfirmasi perilaku terhadap versi terpasang `2026.10.7`.

## Perintah yang sudah dijalankan pengguna

```bash
openclaw gateway status
openclaw config get gateway.port
openclaw config get gateway.bind
openclaw config get gateway.auth.mode
openclaw agents list --bindings
```

Perintah live probe yang disebut oleh CLI, tetapi belum diberikan hasilnya:

```bash
openclaw channels status --probe
```

Jalankan pemeriksaan dengan user, profile, dan environment yang sama dengan service. Hindari menyalin seluruh config atau nilai credential ke chat, log, atau repository.

## Langkah integrasi berikutnya

1. Verifikasi interface dan kebutuhan autentikasi yang didukung versi terpasang; jangan menebak endpoint submit atau format event.
2. Tentukan korelasi employee/task dengan session/run pada agent `main` dan isolasi konteks pekerjaan.
3. Simpan credential konektor hanya di server, di luar Git dan frontend.
4. Uji pengiriman tugas yang aman, penerimaan hasil, error handling, dan event lifecycle.
5. Terapkan approval dan audit pada jalur tindakan eksternal.
6. Uji konsistensi data Telegram/dashboard dan operasi ketika browser ditutup.

Detail arsitektur awal dan kebutuhan lain tersimpan di [PROJECT-CONTEXT.md](PROJECT-CONTEXT.md).

## Status aplikasi setelah fondasi lokal

Per 7 November 2026, `packages/agent-integrations` sudah menyediakan probe WebSocket read-only: handshake, health, dan agent tujuan. Token kosong menghasilkan NOT_CONFIGURED tanpa akses jaringan. Indikator header kantor dapat memicu pemeriksaan dan menampilkan hasil tersaring yang kedaluwarsa setelah satu menit. Koneksi live NIFSERVER masih memerlukan SSH tunnel/token dan izin baca yang valid. Setup lokal dan kontrak source `v2026.10.7` dijelaskan di [OPENCLAW-SETUP.md](OPENCLAW-SETUP.md).

User menyatakan server memakai Tailscale, IP `100.80.201.22`. Setelah pengguna menyiapkan tunnel/token lokal, handshake awal tanpa identitas perangkat kehilangan scope dan gagal pada `agents.list`. Perbaikan client menambahkan proof Ed25519 v3 dengan identitas Nix persisten. Probe langsung 7 November 2026 pukul 23:41 Asia/Bangkok berhasil CONNECTED (Gateway `2026.10.7`, protokol 4, agent `main`). Token tetap berada dalam environment lokal; tidak dicetak. Probe tidak mengirim tugas, membuat Gateway/bot, mengaktifkan jadwal, atau memperbarui status employee.

Lima profil employee hasil seed dipetakan awal ke `main` dengan status `UNKNOWN`. Mapping ini belum menyediakan isolasi session atau orkestrasi. Tidak ada konfigurasi OpenClaw atau Telegram di server yang diubah. Lihat [IMPLEMENTATION-STATUS.md](IMPLEMENTATION-STATUS.md) untuk batas fitur saat ini.
