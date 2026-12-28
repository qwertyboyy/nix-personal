"use client";
import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  ShieldCheck,
  X,
} from "lucide-react";
import type { ApprovalItem, ApprovalPage } from "@nix/shared";
import { api } from "./api";
import { actionLabels, approvalLabels, formatDate } from "./labels";
import { Modal } from "../components/modal";

export function ApprovalsPanel({
  refreshKey,
  onChanged,
  employeeId,
}: {
  refreshKey: string;
  onChanged: () => Promise<void>;
  employeeId?: string;
}) {
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState<{
    key: string;
    data: ApprovalPage;
  } | null>(null);
  const [selected, setSelected] = useState<ApprovalItem | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const close = useCallback(() => {
    if (!busy) setSelected(null);
  }, [busy]);
  const path = `/approvals?${new URLSearchParams({ status, page: String(page), ...(employeeId ? { employee: employeeId } : {}) })}`;
  const key = `${path}:${refreshKey}:${retry}`;
  useEffect(() => {
    const controller = new AbortController();
    void api<ApprovalPage>(path, { signal: controller.signal })
      .then((data) => {
        setLoaded({ key, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error ? error.message : "Approval gagal dimuat.",
          );
      });
    return () => controller.abort();
  }, [path, key]);
  async function decide(decision: "APPROVED" | "REJECTED") {
    if (!selected) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/approvals/${selected.id}/decision`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          expectedPayloadHash: selected.payloadHash,
        }),
      });
      setSelected(null);
      await onChanged();
      setRetry((value) => value + 1);
      setNotice(
        decision === "APPROVED"
          ? "Persetujuan dicatat. Tindakan belum dikirim atau dipublikasikan."
          : "Draft ditolak. Keputusan tercatat di aktivitas.",
      );
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Keputusan gagal disimpan.",
      );
      setSelected(null);
      setRetry((value) => value + 1);
      await onChanged();
    } finally {
      setBusy(false);
    }
  }
  const data = loaded?.key === key ? loaded.data : null;
  return (
    <>
      <div className="info-strip">
        <ShieldCheck size={15} />
        Tinjau tujuan dan isi draft sebelum mengambil keputusan. Pengiriman
        eksternal belum tersedia.
      </div>
      <div className="filter-tabs approval-tabs">
        {[
          ["PENDING", "Menunggu"],
          ["APPROVED", "Disetujui"],
          ["REJECTED", "Ditolak"],
          ["EXPIRED", "Kedaluwarsa"],
          ["ALL", "Semua"],
        ].map(([value, label]) => (
          <button
            key={value}
            className={status === value ? "selected" : ""}
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <div className="alert error" role="alert">
          {error}
          <button
            onClick={() => {
              setError("");
              setRetry((value) => value + 1);
            }}
          >
            Muat ulang
          </button>
        </div>
      )}
      {notice && (
        <div className="alert notice" role="status">
          {notice}
          <button
            aria-label="Tutup pesan approval"
            onClick={() => setNotice("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
      <section className="panel">
        {!data && !error ? (
          <div className="detail-loading">
            <LoaderCircle className="spin" />
          </div>
        ) : data?.approvals.length ? (
          <div className="approval-list">
            {data.approvals.map((item) => (
              <button
                className="approval-card"
                key={item.id}
                onClick={() => {
                  setSelected(item);
                  setReviewed(false);
                }}
              >
                <span className="approval-icon">
                  <ShieldCheck size={19} />
                </span>
                <span className="approval-card-content">
                  <strong>
                    {actionLabels[item.actionType] ?? item.actionType}
                  </strong>
                  <span>
                    {item.payload?.target ?? "Draft tanpa format yang dikenali"}
                  </span>
                  <small>
                    {item.task?.title ?? "Tanpa tugas"} ·{" "}
                    {formatDate(item.createdAt)}
                  </small>
                </span>
                <span
                  className={`status approval-${item.status.toLowerCase()}`}
                >
                  {approvalLabels[item.status]}
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        ) : (
          <div className="empty">
            <span className="empty-icon">
              <ShieldCheck size={25} />
            </span>
            <h3>
              {status === "PENDING"
                ? "Semua tenang di sini"
                : "Belum ada approval pada filter ini"}
            </h3>
            <p>
              Siapkan draft tindakan dari detail tugas untuk ditinjau di sini.
            </p>
          </div>
        )}
      </section>
      {data && (
        <div className="pagination">
          <span>
            {data.total} approval · halaman {data.page} /{" "}
            {Math.max(1, Math.ceil(data.total / data.pageSize))}
          </span>
          <div>
            <button
              className="icon-button"
              aria-label="Halaman approval sebelumnya"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              className="icon-button"
              aria-label="Halaman approval berikutnya"
              disabled={page * data.pageSize >= data.total}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      )}
      {selected && (
        <Modal title="Tinjau draft tindakan" onClose={close}>
          <div className="approval-review">
            <span
              className={`status approval-${selected.status.toLowerCase()}`}
            >
              {approvalLabels[selected.status]}
            </span>
            <h3>{actionLabels[selected.actionType] ?? selected.actionType}</h3>
            <dl className="detail-meta">
              <div>
                <dt>Tujuan</dt>
                <dd>{selected.payload?.target ?? "Tidak tersedia"}</dd>
              </div>
              <div>
                <dt>Employee</dt>
                <dd>{selected.agent?.name ?? "Belum ditugaskan"}</dd>
              </div>
              <div>
                <dt>Tugas</dt>
                <dd>
                  {selected.payload?.taskTitle ??
                    selected.task?.title ??
                    "Tidak tersedia"}
                </dd>
              </div>
              <div>
                <dt>Dibuat</dt>
                <dd>{formatDate(selected.createdAt)}</dd>
              </div>
            </dl>
            <h4>Isi draft</h4>
            <pre className="result-content">
              {selected.payload?.content ??
                "Format payload tidak dikenali. Persetujuan tidak tersedia."}
            </pre>
            {selected.status === "PENDING" ? (
              <>
                <label className="review-checkbox">
                  <input
                    type="checkbox"
                    checked={reviewed}
                    onChange={(event) => setReviewed(event.target.checked)}
                    disabled={busy || !selected.payload}
                  />
                  Saya sudah meninjau tujuan dan isi draft ini.
                </label>
                <p className="result-note">
                  Keputusan akan dicatat. Pengiriman atau publikasi belum
                  tersedia.
                </p>
                <div className="modal-actions">
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() => void decide("REJECTED")}
                  >
                    <X size={15} />
                    Tolak draft
                  </button>
                  <button
                    className="button primary"
                    disabled={busy || !reviewed || !selected.payload}
                    onClick={() => void decide("APPROVED")}
                  >
                    {busy ? (
                      <LoaderCircle className="spin" size={15} />
                    ) : (
                      <Check size={15} />
                    )}
                    Setujui draft
                  </button>
                </div>
              </>
            ) : (
              <p className="info-strip">
                Keputusan {approvalLabels[selected.status].toLowerCase()} sudah
                tercatat.
                {selected.approvedAt
                  ? ` Disetujui ${formatDate(selected.approvedAt)}.`
                  : ""}{" "}
                Tidak ada bukti pengiriman dari aplikasi.
              </p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
