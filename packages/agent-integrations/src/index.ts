import type { GatewayStatus } from "@nix/shared";
import { readGatewayConfig, type GatewayConfig } from "./config.ts";
import { probeGateway, type ProbeResult } from "./probe.ts";
export { readGatewayConfig, validateGatewayUrl } from "./config.ts";
export type { GatewayConfig } from "./config.ts";
export type { ProbeResult } from "./probe.ts";
export { GatewayRpcClient, GatewayRpcError } from "./rpc.ts";
export type { AutomationRpc } from "./rpc.ts";
export {
  NativeAutomation,
  agentPayload,
  telegramTarget,
} from "./automation.ts";
export type { CronJob, CronRun, TelegramDestination } from "./automation.ts";

const messages: Record<GatewayStatus["status"], string> = {
  NOT_CONFIGURED:
    "Token Gateway belum dikonfigurasi pada backend. Jalankan npm run openclaw:setup di terminal lokal.",
  UNVERIFIED: "Koneksi belum diperiksa oleh aplikasi.",
  CHECKING: "Memeriksa autentikasi, kesehatan Gateway, dan agent yang dituju…",
  CONNECTED:
    "Gateway dan agent berhasil diverifikasi melalui akses baca. Probe ini tidak menguji eksekusi tugas.",
  STALE:
    "Hasil pemeriksaan sudah kedaluwarsa. Periksa kembali untuk mengetahui koneksi saat ini.",
  UNREACHABLE:
    "Gateway tidak dapat dijangkau atau melewati batas waktu. Periksa SSH tunnel dan status Gateway di server.",
  AUTH_FAILED:
    "Gateway menolak autentikasi. Periksa token pada backend melalui setup lokal.",
  PAIRING_REQUIRED:
    "Gateway memerlukan identitas/pairing perangkat. Verifikasi izin pada server; jangan menonaktifkan autentikasi.",
  UNSUPPORTED_PROTOCOL:
    "Gateway tidak cocok dengan kontrak pemeriksaan protokol 4. Verifikasi versi sebelum mengubah server.",
  READ_ACCESS_DENIED:
    "Gateway menolak hak baca perangkat Nix. Periksa pairing/grant operator.read untuk device ID yang dilaporkan; tidak perlu mengganti token jika handshake berhasil.",
  IDENTITY_ERROR:
    "Identitas perangkat lokal tidak dapat dibaca atau dibuat. Periksa izin/integritas file identitas Nix; key lama tidak diganti otomatis.",
  AGENT_NOT_FOUND:
    "Gateway dapat diperiksa tetapi agent yang dituju tidak ditemukan.",
  ERROR:
    "Gateway mengembalikan respons yang tidak dapat diverifikasi atau health tidak OK.",
};

export class GatewayMonitor {
  private latest: GatewayStatus;
  private pending?: Promise<GatewayStatus>;
  private controller?: AbortController;
  private closed = false;
  constructor(
    private config: GatewayConfig = readGatewayConfig(),
    private probe: (
      config: GatewayConfig,
      signal?: AbortSignal,
    ) => Promise<ProbeResult> = (config, signal) =>
      probeGateway(config, undefined, signal),
    private now = () => Date.now(),
  ) {
    const status = config.token ? "UNVERIFIED" : "NOT_CONFIGURED";
    this.latest = {
      status,
      note: messages[status],
      agentId: config.agentId,
      checkedAt: null,
      validUntil: null,
      executionEnabled: false,
    };
  }
  status(): GatewayStatus {
    if (this.pending)
      return { ...this.latest, status: "CHECKING", note: messages.CHECKING };
    if (
      this.latest.checkedAt &&
      this.now() >= Date.parse(this.latest.validUntil!)
    )
      return { ...this.latest, status: "STALE", note: messages.STALE };
    return { ...this.latest };
  }
  check(): Promise<GatewayStatus> {
    if (this.closed || !this.config.token)
      return Promise.resolve(this.status());
    if (this.pending) return this.pending;
    if (
      this.latest.checkedAt &&
      this.now() - Date.parse(this.latest.checkedAt) < 10000
    )
      return Promise.resolve(this.status());
    this.controller = new AbortController();
    this.pending = Promise.resolve()
      .then(() => this.probe(this.config, this.controller!.signal))
      .catch((): ProbeResult => ({ status: "ERROR" }))
      .then((result) => {
        const checked = this.now();
        this.latest = {
          ...result,
          note: messages[result.status],
          agentId: this.config.agentId,
          checkedAt: new Date(checked).toISOString(),
          validUntil: new Date(checked + 60000).toISOString(),
          executionEnabled: false,
        };
        this.pending = undefined;
        return this.status();
      });
    return this.pending;
  }
  close() {
    this.closed = true;
    this.controller?.abort();
  }
}
