"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ThreadsResults, ThreadsStatus } from "@nix/shared";
import { api } from "./api";

const path = "/integrations/threads";

export function ThreadsPanel({
  publishing = false,
  onStatus,
}: {
  publishing?: boolean;
  onStatus?: (status: ThreadsStatus) => void;
}) {
  const [status, setStatus] = useState<ThreadsStatus | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [connectionAction, setConnectionAction] = useState<
    "RECONNECT" | "DISCONNECT" | null
  >(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ThreadsResults | null>(null);
  const lastSearch = useRef<{
    mode: "OWN_POSTS" | "KEYWORD";
    query?: string;
  } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const disconnecting = useRef(false);
  useEffect(() => {
    const abort = new AbortController();
    void api<ThreadsStatus>(path, { signal: abort.signal })
      .then((data) => {
        setStatus(data);
        onStatus?.(data);
      })
      .catch((error: unknown) => {
        if (!abort.signal.aborted)
          setError(
            error instanceof Error
              ? error.message
              : "Koneksi Threads gagal dimuat.",
          );
      });
    return () => {
      abort.abort();
      controller.current?.abort();
    };
  }, [onStatus]);

  async function connect() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await api<{ authorizationUrl: string }>(`${path}/connect`, {
        method: "POST",
        body: JSON.stringify({ publishing }),
      });
      window.location.assign(data.authorizationUrl);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Login Threads gagal dimulai.",
      );
      setBusy(false);
    }
  }
  async function checkStatus() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setConnectionAction(null);
    try {
      const current = await api<ThreadsStatus>(path);
      setStatus(current);
      onStatus?.(current);
      if (!current.connected) {
        setResults(null);
        lastSearch.current = null;
      }
      setNotice(
        current.connected
          ? "Koneksi tersimpan masih aktif. Tidak ada login ulang."
          : "Tidak ada koneksi aktif yang tersimpan. Hubungkan akun untuk melanjutkan.",
      );
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Status koneksi gagal dimuat.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function disconnect() {
    if (busy || disconnecting.current) return;
    disconnecting.current = true;
    controller.current?.abort();
    setBusy(true);
    setConnectionAction(null);
    setError("");
    setResults(null);
    lastSearch.current = null;
    try {
      await api(`${path}/disconnect`, { method: "POST", body: "{}" });
      const current = await api<ThreadsStatus>(path);
      setStatus(current);
      onStatus?.(current);
      setNotice(
        "Koneksi dan token telah dihapus dari Nix. Cabut juga izin aplikasi di pengaturan Website permissions Threads.",
      );
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Penghapusan koneksi gagal.",
      );
    } finally {
      setBusy(false);
      disconnecting.current = false;
    }
  }
  async function load(mode: "OWN_POSTS" | "KEYWORD", more = false) {
    if (busy) return;
    const input = more
      ? lastSearch.current
      : { mode, ...(mode === "KEYWORD" ? { query: query.trim() } : {}) };
    if (!input) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError("");
    setNotice("");
    if (!more) setResults(null);
    try {
      const data = await api<ThreadsResults>(`${path}/posts`, {
        method: "POST",
        signal: abort.signal,
        body: JSON.stringify({
          ...input,
          ...(more && results?.after ? { after: results.after } : {}),
        }),
      });
      if (!abort.signal.aborted) {
        lastSearch.current = input;
        setResults((previous) =>
          more && previous
            ? {
                ...data,
                posts: [...previous.posts, ...data.posts].filter(
                  (post, index, list) =>
                    list.findIndex((other) => other.id === post.id) === index,
                ),
              }
            : data,
        );
      }
    } catch (error) {
      if (!abort.signal.aborted)
        setError(
          error instanceof Error ? error.message : "Posting gagal dimuat.",
        );
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  function search(event: FormEvent) {
    event.preventDefault();
    void load("KEYWORD");
  }

  return (
    <details
      className="drawer-details threads-section"
      id={publishing ? "threads-publishing" : "threads"}
      open={
        !publishing ||
        !status?.connected ||
        !status.grantedScopes.includes("threads_content_publish")
      }
    >
      <summary>
        Threads{" "}
        <span>
          {status?.connected ? `@${status.username}` : "Belum terhubung"}
        </span>
      </summary>
      <div className="threads-content">
        {!status && !error && (
          <p className="muted">Memuat koneksi Threads...</p>
        )}
        {status && (
          <>
            <p className="muted">
              {status.connected
                ? `Terhubung sebagai @${status.username}.`
                : status.reconnectRequired
                  ? "Akses akun berakhir atau dicabut. Hubungkan ulang untuk melanjutkan."
                  : "Hubungkan akun untuk membaca posting melalui API resmi Threads."}
            </p>
            {!status.configured && (
              <p className="muted">
                Setup Threads pada server belum selesai. Pemilik dapat mengikuti
                docs/THREADS-SETUP.md.
              </p>
            )}
            {status.expiresAt && (
              <small>
                Berlaku sampai{" "}
                {new Date(status.expiresAt).toLocaleString("id-ID")}
              </small>
            )}
            <div className="threads-actions">
              <button
                className="button"
                disabled={busy || !status.configured}
                onClick={() =>
                  void (status.connected ? checkStatus() : connect())
                }
              >
                {status.connected ? "Cek status koneksi" : "Hubungkan Threads"}
              </button>
              {status.connected && (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => setConnectionAction("RECONNECT")}
                >
                  Ubah akun atau izin
                </button>
              )}
              {!status.connected && status.configured && (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => void checkStatus()}
                >
                  Cek status koneksi
                </button>
              )}
              {(status.connected ||
                status.username ||
                status.reconnectRequired) && (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => setConnectionAction("DISCONNECT")}
                >
                  Hapus koneksi & data Threads
                </button>
              )}
            </div>
            {connectionAction && (
              <div role="group" aria-label="Konfirmasi perubahan koneksi">
                <p className="muted">
                  {connectionAction === "RECONNECT"
                    ? "Mulai login Meta untuk mengubah akun atau izin? Percobaan login ini tidak menghapus koneksi tersimpan."
                    : "Hapus koneksi dan token Threads dari Nix? Untuk menggunakannya lagi, akun perlu dihubungkan kembali."}
                </p>
                <div className="threads-actions">
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() =>
                      void (connectionAction === "RECONNECT"
                        ? connect()
                        : disconnect())
                    }
                  >
                    {connectionAction === "RECONNECT"
                      ? "Lanjutkan login Meta"
                      : "Ya, hapus koneksi"}
                  </button>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => setConnectionAction(null)}
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
            {!publishing && (
              <p className="threads-limit">
                Advanced Access belum diverifikasi Nix. Sebelum izin pencarian
                disetujui Meta, hasil dapat terbatas pada posting akun sendiri.
                Menghubungkan akun tidak membuktikan App Review disetujui.
              </p>
            )}
            {publishing &&
              status.connected &&
              !status.grantedScopes.includes("threads_content_publish") && (
                <p className="threads-limit">
                  Izin posting belum tersedia pada token. Tambahkan
                  threads_content_publish di aplikasi Meta dan perbarui token
                  melalui tool koneksi server.
                </p>
              )}
            {status.connected && (
              <>
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => void load("OWN_POSTS")}
                >
                  Lihat posting akun sendiri
                </button>
                {!publishing && (
                  <form onSubmit={search} className="threads-search">
                    <label htmlFor="threads-query">Kata kunci Threads</label>
                    <input
                      id="threads-query"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      maxLength={200}
                      required
                      placeholder="Contoh: butuh website"
                    />
                    <button
                      className="button primary"
                      disabled={busy || !query.trim()}
                    >
                      Cari posting
                    </button>
                  </form>
                )}
              </>
            )}
          </>
        )}
        {busy && (
          <p role="status" className="muted">
            Memproses permintaan Threads...
          </p>
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="form-notice">
            {notice}
          </p>
        )}
        {results && (
          <div aria-label="Hasil Threads">
            <p className="muted">{results.notice}</p>
            {results.posts.length === 0 && (
              <p>
                Tidak ada posting yang dikembalikan API. Ini tidak membuktikan
                tidak ada posting publik yang cocok.
              </p>
            )}
            {results.posts.map((post) => (
              <article className="threads-post" key={post.id}>
                <strong>
                  {post.username
                    ? `@${post.username}`
                    : "Username tidak tersedia"}
                </strong>
                <p>{post.text || "Posting tanpa teks."}</p>
                {post.timestamp && (
                  <time dateTime={post.timestamp}>
                    {new Date(post.timestamp).toLocaleString("id-ID")}
                  </time>
                )}
                {post.permalink && (
                  <a
                    href={post.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Buka sumber di Threads ↗
                  </a>
                )}
              </article>
            ))}
            {results.after && (
              <button
                className="button"
                disabled={busy}
                onClick={() => void load(results.mode, true)}
              >
                Muat posting berikutnya
              </button>
            )}
          </div>
        )}
        <small>
          {publishing ? (
            "Beri instruksi posting melalui Content Creator di bawah. Akun ini menjadi tujuan publikasi."
          ) : (
            <>
              Hasil ditampilkan selama panel terbuka; belum disimpan sebagai
              lead atau dikirim ke AI. Penilaian kebutuhan bisnis tetap perlu
              bukti dari sumber.
            </>
          )}
        </small>
        <div className="threads-policy-links">
          <a href="/privacy" target="_blank" rel="noopener noreferrer">
            Privasi
          </a>
          <a href="/data-deletion" target="_blank" rel="noopener noreferrer">
            Penghapusan data
          </a>
        </div>
      </div>
    </details>
  );
}
