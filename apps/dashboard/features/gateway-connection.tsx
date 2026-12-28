"use client";
import { useCallback, useEffect, useState } from "react";
import { Cable, LoaderCircle, RefreshCw } from "lucide-react";
import type { GatewayStatus } from "@nix/shared";
import { Modal } from "../components/modal";
import { api } from "./api";
import { formatDate } from "./labels";

const labels: Record<GatewayStatus["status"], string> = {
  CONNECTED: "Gateway terverifikasi · baca",
  NOT_CONFIGURED: "OpenClaw belum disiapkan",
  UNVERIFIED: "OpenClaw belum diperiksa",
  CHECKING: "Memeriksa OpenClaw…",
  STALE: "Koneksi perlu diperiksa ulang",
  UNREACHABLE: "Gateway tidak terjangkau",
  AUTH_FAILED: "Autentikasi Gateway ditolak",
  PAIRING_REQUIRED: "Pairing Gateway diperlukan",
  UNSUPPORTED_PROTOCOL: "Protokol Gateway belum cocok",
  READ_ACCESS_DENIED: "Izin baca Gateway ditolak",
  AGENT_NOT_FOUND: "Agent tidak ditemukan",
  IDENTITY_ERROR: "Identitas perangkat perlu diperiksa",
  ERROR: "Pemeriksaan Gateway gagal",
};
export function GatewayConnection({ initial }: { initial: GatewayStatus }) {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState<GatewayStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const latest =
    checked &&
    (!initial.checkedAt ||
      (checked.checkedAt && checked.checkedAt >= initial.checkedAt))
      ? checked
      : initial;
  const expired = latest.validUntil && now >= Date.parse(latest.validUntil);
  const state = expired ? "STALE" : latest.status;
  useEffect(() => {
    if (!latest.validUntil) return;
    const delay = Date.parse(latest.validUntil) - Date.now();
    if (delay <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), delay + 10);
    return () => clearTimeout(timer);
  }, [latest.validUntil]);
  const close = useCallback(() => {
    if (!busy) setOpen(false);
  }, [busy]);
  async function check() {
    setBusy(true);
    setError("");
    try {
      const data = await api<{ integration: GatewayStatus }>(
        "/integrations/openclaw/check",
        { method: "POST", body: "{}" },
      );
      setChecked(data.integration);
      setNow(Date.now());
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Pemeriksaan belum berhasil.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className={`gateway-indicator ${state === "CONNECTED" ? "verified" : ""}`}
        aria-label="Koneksi OpenClaw"
        title={labels[state]}
        onClick={() => setOpen(true)}
      >
        <i />
        <span>{labels[state]}</span>
        <Cable size={14} className="gateway-mobile-icon" />
      </button>
      {open && (
        <Modal title="Koneksi OpenClaw" onClose={close}>
          <div className="gateway-panel">
            <span
              className={`gateway-state ${state === "CONNECTED" ? "verified" : ""}`}
              role="status"
            >
              {busy ? "Memeriksa OpenClaw…" : labels[state]}
            </span>
            <p>
              {expired
                ? "Pemeriksaan terakhir sudah lebih dari satu menit. Periksa ulang untuk mendapatkan hasil terbaru."
                : latest.note}
            </p>
            <dl className="detail-meta">
              <div>
                <dt>Agent tujuan</dt>
                <dd>{latest.agentId}</dd>
              </div>
              <div>
                <dt>Gateway terverifikasi</dt>
                <dd>{latest.serverVersion ?? "Belum diketahui"}</dd>
              </div>
              <div>
                <dt>Protokol</dt>
                <dd>{latest.protocol ?? "Belum diketahui"}</dd>
              </div>
              <div>
                <dt>Terakhir diperiksa</dt>
                <dd>
                  {latest.checkedAt
                    ? formatDate(latest.checkedAt)
                    : "Belum pernah"}
                </dd>
              </div>
              <div>
                <dt>Eksekusi tugas</dt>
                <dd>
                  {latest.executionEnabled
                    ? "Antrean otomatis diaktifkan"
                    : "Belum diaktifkan"}
                </dd>
              </div>
              {latest.deviceId && (
                <div>
                  <dt>ID perangkat Nix</dt>
                  <dd style={{ overflowWrap: "anywhere" }}>
                    {latest.deviceId}
                  </dd>
                </div>
              )}
              {latest.pairingRequestId && (
                <div>
                  <dt>Permintaan pairing</dt>
                  <dd style={{ overflowWrap: "anywhere" }}>
                    {latest.pairingRequestId}
                  </dd>
                </div>
              )}
              {latest.failedMethod && (
                <div>
                  <dt>Tahap yang ditolak</dt>
                  <dd>{latest.failedMethod}</dd>
                </div>
              )}
            </dl>
            <button
              className="button primary"
              disabled={busy}
              onClick={() => void check()}
            >
              {busy ? (
                <LoaderCircle size={15} className="spin" />
              ) : (
                <RefreshCw size={15} />
              )}
              Periksa koneksi
            </button>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <details className="gateway-setup">
              <summary>Persiapan koneksi</summary>
              <p>
                1. Pertahankan SSH tunnel dari laptop ke NIFSERVER melalui
                Tailscale. Ikuti panduan OPENCLAW-INTEGRATION.md di proyek.
              </p>
              <p>
                2. Di terminal proyek, jalankan{" "}
                <code>npm run openclaw:setup</code>. Masukkan token Gateway yang
                sudah ada pada prompt lokal yang disamarkan.
              </p>
              <p>
                3. Jalankan <code>npm run openclaw:check</code>, lalu restart
                dev server untuk membaca konfigurasi baru.
              </p>
              <p>
                Token disimpan pada backend. Jangan menyalinnya ke browser,
                chat, atau log.
              </p>
            </details>
            <p className="result-note">
              Pemeriksaan ini hanya membaca Gateway dan daftar agent. Status
              employee tetap mengikuti data aktivitasnya. Pemeriksaan tidak
              menjalankan AI, mengirim pesan, atau mengubah bot Telegram.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
