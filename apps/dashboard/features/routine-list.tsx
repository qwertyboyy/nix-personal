"use client";
import { useState } from "react";
import type { AutomationStatus } from "@nix/shared";
import { api } from "./api";
import { formatDate } from "./labels";

export function RoutineList({
  automation,
  onChanged,
}: {
  automation: AutomationStatus | null;
  onChanged: () => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <section
      className="drawer-section routine-section"
      aria-label="Rutinitas Nix"
    >
      <h3>Rutinitas & Telegram</h3>
      <p className="muted">
        {automation?.telegramConfigured
          ? "Hasil Nix dikirim ke Telegram pribadi yang telah dikonfirmasi."
          : "Telegram pribadi belum dikonfirmasi. Jalankan setup automation di server."}
      </p>
      {automation?.lastError && (
        <p className="alert" role="alert">
          {automation.lastError}
        </p>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {automation?.routines.map((routine) => (
        <article className="routine-item" key={routine.id}>
          <strong>
            {routine.kind === "WORKSPACE_REPORT"
              ? "Laporan ringkasan tugas"
              : routine.instruction.slice(0, 90)}
          </strong>
          <p>
            Setiap hari {routine.timeOfDay} · {routine.timezone}
          </p>
          <p className="muted">
            {routine.syncedVersion !== routine.version
              ? "Menunggu konfirmasi scheduler"
              : !automation.connected
                ? "Status Gateway belum terverifikasi"
                : routine.enabled
                  ? "Terjadwal"
                  : "Dijeda"}
            {routine.enabled &&
            automation.connected &&
            routine.syncedVersion === routine.version &&
            routine.nextRunAt
              ? ` · Berikutnya ${formatDate(routine.nextRunAt)}`
              : ""}
          </p>
          {routine.lastRunAt && (
            <p className="muted">
              Terakhir {formatDate(routine.lastRunAt)} ·{" "}
              {routine.lastRunStatus ?? "Unknown"} · Pengiriman:{" "}
              {routine.deliveryStatus ?? "Unknown"}
            </p>
          )}
          {routine.syncError && (
            <p className="alert" role="alert">
              {routine.syncError}
            </p>
          )}
          <button
            className="button secondary"
            disabled={busy !== null}
            onClick={() => {
              setBusy(routine.id);
              setError("");
              void api(`/automation/routines/${routine.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                  enabled: !routine.enabled,
                  expectedVersion: routine.version,
                }),
              })
                .then(onChanged)
                .catch((error: unknown) =>
                  setError(
                    error instanceof Error
                      ? error.message
                      : "Rutinitas gagal diperbarui.",
                  ),
                )
                .finally(() => setBusy(null));
            }}
          >
            {busy === routine.id
              ? "Menyimpan…"
              : routine.enabled
                ? "Jeda rutinitas"
                : "Aktifkan rutinitas"}
          </button>
        </article>
      ))}
    </section>
  );
}
