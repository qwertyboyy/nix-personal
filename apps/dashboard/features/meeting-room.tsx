"use client";
import { useRef, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  LoaderCircle,
  Users,
  Send,
} from "lucide-react";
import { nixRoles, type MeetingSummary } from "@nix/shared";
import { api } from "./api";
import { taskLabels, formatDate } from "./labels";

export function MeetingRoomPanel({
  meetings,
  onChanged,
  onTask,
}: {
  meetings: MeetingSummary[];
  onChanged: () => Promise<void>;
  onTask: (id: string) => void;
}) {
  const [topic, setTopic] = useState("");
  const [agenda, setAgenda] = useState("");
  const [participants, setParticipants] = useState<string[]>([
    "personal",
    "business",
    "social",
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const identity = useRef<{ key: string; id: string } | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const key = JSON.stringify([
      topic.trim(),
      agenda.trim(),
      [...participants].sort(),
    ]);
    if (identity.current?.key !== key)
      identity.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/office/meetings", {
        method: "POST",
        body: JSON.stringify({
          clientRequestId: identity.current.id,
          topic,
          agenda,
          participants,
        }),
      });
      identity.current = null;
      setTopic("");
      setAgenda("");
      setNotice(
        "Briefing masuk antrean. Ruangan akan terisi saat eksekusi terverifikasi. Hasil notulen tersimpan di tugas dan dikirim ke Telegram pribadi.",
      );
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Briefing belum berhasil disimpan.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="meeting-panel">
      <div className="room-intro">
        <span className="feature-icon">
          <Users size={24} />
        </span>
        <div>
          <p className="eyebrow">THE COMMON ROOM</p>
          <h3>Satukan perspektif. Tentukan langkah.</h3>
          <p>
            Pilih peran dan siapkan agenda. Nix merangkum perspektif terpilih
            dalam satu briefing, lalu menyiapkan usulan keputusan dan tindak
            lanjut untuk lo tinjau.
          </p>
        </div>
      </div>
      <div className="meeting-columns">
        <form onSubmit={submit} className="meeting-form">
          <label>
            Topik briefing
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              minLength={3}
              maxLength={140}
              required
              placeholder="Misalnya: strategi konten dan penawaran bulan ini"
            />
          </label>
          <fieldset>
            <legend>
              Perspektif peran <small>pilih minimal 2</small>
            </legend>
            <div className="participant-grid">
              {nixRoles.map((role) => (
                <label
                  key={role.command}
                  className={
                    participants.includes(role.command) ? "is-selected" : ""
                  }
                >
                  <input
                    type="checkbox"
                    checked={participants.includes(role.command)}
                    onChange={(e) =>
                      setParticipants((items) =>
                        e.target.checked
                          ? [...items, role.command]
                          : items.filter((r) => r !== role.command),
                      )
                    }
                  />
                  <span>
                    {role.name}
                    <small>/{role.command}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            Agenda & data pendukung
            <textarea
              rows={5}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              minLength={10}
              maxLength={6000}
              required
              placeholder="Tujuan, konteks, fakta yang tersedia, pilihan yang perlu dibahas, dan hasil yang lo harapkan…"
            />
          </label>
          <p className="muted">
            Keputusan dan tugas lanjutan tetap berupa usulan. Briefing ini tidak
            mengirim outreach atau menerbitkan konten.
          </p>
          {error && (
            <p role="alert" className="alert">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="form-notice">
              {notice}
            </p>
          )}
          <button
            className="button primary"
            disabled={
              busy ||
              participants.length < 2 ||
              topic.trim().length < 3 ||
              agenda.trim().length < 10
            }
          >
            {busy ? (
              <LoaderCircle size={16} className="spin" />
            ) : (
              <Send size={16} />
            )}
            Jalankan briefing
          </button>
        </form>
        <section className="meeting-history" aria-label="Riwayat briefing">
          <div className="section-title">
            <CalendarDays size={16} />
            <h3>Agenda & notulen</h3>
          </div>
          {meetings.length === 0 ? (
            <div className="meeting-empty">
              <Users size={32} />
              <strong>Belum ada briefing tercatat</strong>
              <p>
                Mulai dengan satu topik yang jelas. Avatar tidak akan berkumpul
                sebelum ada eksekusi yang terverifikasi.
              </p>
            </div>
          ) : (
            meetings.map((m) => (
              <button
                key={m.id}
                className="meeting-record"
                onClick={() => onTask(m.taskId)}
              >
                <span className={m.live ? "live-status" : "muted"}>
                  {m.live
                    ? "Briefing berlangsung"
                    : m.executionState === "RUNNING"
                      ? "Status aktivitas belum terverifikasi"
                      : (taskLabels[m.status] ?? m.status)}
                </span>
                <strong>
                  {m.topic}
                  <ArrowUpRight size={15} />
                </strong>
                <small>{m.participants.map((r) => `/${r}`).join(" · ")}</small>
                <small>{formatDate(m.createdAt)}</small>
              </button>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
