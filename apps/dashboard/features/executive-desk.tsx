"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  CheckCheck,
  Crown,
  FileText,
  LoaderCircle,
} from "lucide-react";
import { nixRoles, type CEOReport } from "@nix/shared";
import { api } from "./api";
import { formatDate } from "./labels";

export function ExecutiveDesk({
  name,
  reports,
  onChanged,
  onTask,
}: {
  name: string;
  reports: CEOReport[];
  onChanged: () => Promise<void>;
  onTask: (id: string) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = reports.find((r) => r.taskId === selected) ?? reports[0];
  async function acknowledge() {
    if (!current || busy) return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/office/reports/${encodeURIComponent(current.taskId)}/acknowledge`,
        {
          method: "POST",
          body: JSON.stringify({ revision: current.revision }),
        },
      );
      await onChanged();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Laporan belum berhasil ditandai.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="executive-panel">
      <div className="room-intro">
        <span className="feature-icon executive-icon">
          <Crown size={24} />
        </span>
        <div>
          <p className="eyebrow">FOUNDER&apos;S OFFICE</p>
          <h3>{name}, arah tim ada di tangan lo.</h3>
          <p>
            Hasil kerja agent masuk ke meja pimpinan untuk ditinjau. Buka hasil
            lengkap sebelum menentukan langkah berikutnya.
          </p>
        </div>
      </div>
      <div className="executive-summary">
        <span>PIMPINAN / CEO</span>
        <strong>{reports.length}</strong>
        <span>laporan menunggu tinjauan</span>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!current ? (
        <div className="executive-empty">
          <CheckCheck size={28} />
          <h4>Meja laporan sudah bersih</h4>
          <p>
            Tugas dengan eksekusi berhasil dan hasil tersimpan akan muncul di
            sini. Agent melapor bergiliran setelah pekerjaan aktifnya selesai.
          </p>
        </div>
      ) : (
        <div className="executive-columns">
          <div className="executive-queue" aria-label="Antrean laporan CEO">
            {reports.map((r) => (
              <button
                key={r.taskId}
                aria-pressed={current.taskId === r.taskId}
                onClick={() => {
                  setSelected(r.taskId);
                  setError("");
                }}
              >
                <FileText size={17} />
                <span>
                  <small>
                    {nixRoles.find((role) => role.command === r.roleKey)
                      ?.name ?? r.roleKey}
                  </small>
                  <strong>{r.title}</strong>
                </span>
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
          <article className="executive-report" key={current.taskId}>
            <p className="eyebrow">HASIL TUGAS · BERHASIL</p>
            <h4>{current.title}</h4>
            <time dateTime={current.completedAt}>
              {formatDate(current.completedAt)}
            </time>
            <p className="report-excerpt">
              {current.excerpt}
              {current.excerpt.length >= 500 ? "…" : ""}
            </p>
            <div className="executive-report-actions">
              <button
                className="button secondary"
                onClick={() => onTask(current.taskId)}
              >
                Baca hasil lengkap <ArrowUpRight size={14} />
              </button>
              <button
                className="button"
                disabled={busy}
                onClick={() => void acknowledge()}
              >
                {busy ? (
                  <LoaderCircle className="spin" size={15} />
                ) : (
                  <CheckCheck size={15} />
                )}{" "}
                Sudah ditinjau
              </button>
            </div>
            <small>
              Tinjauan ini mencatat laporan sudah dibaca. Publikasi dan
              komunikasi eksternal tetap memakai persetujuan masing-masing.
            </small>
          </article>
        </div>
      )}
    </div>
  );
}
