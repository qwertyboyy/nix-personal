"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  LockKeyhole,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import { Brand } from "../../components/brand";
import { api } from "../../features/api";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: data.get("email"),
          password: data.get("password"),
        }),
      });
      router.replace("/");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Gagal masuk.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-layout">
      <section className="login-story">
        <Brand />
        <div className="login-message">
          <span className="eyebrow">YOUR PERSONAL AI WORKFORCE</span>
          <h1>
            Ide besar.
            <br />
            Tim yang
            <br />
            <span>selalu siap.</span>
          </h1>
          <p>
            Satu ruang untuk merencanakan pekerjaan,
            <br />
            mengelola tim AI, dan melangkah lebih jauh.
          </p>
          <div className="story-orbit" aria-hidden="true">
            <span className="orbit-core">n↗</span>
            <span className="orbit-dot one" />
            <span className="orbit-dot two" />
            <span className="orbit-dot three" />
          </div>
        </div>
        <div className="story-footer">
          <span>Built for the way you work.</span>
          <ArrowUpRight size={19} />
        </div>
      </section>
      <section className="login-form-side">
        <div className="login-form-wrap">
          <div className="login-lock">
            <LockKeyhole size={21} />
          </div>
          <span className="eyebrow">NIX WORKSPACE</span>
          <h2>Selamat datang kembali.</h2>
          <p className="muted">Masuk untuk melanjutkan pekerjaan lo.</p>
          <form onSubmit={login} className="login-form">
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="username"
                placeholder="nama@email.com"
                maxLength={254}
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Masukkan password"
                maxLength={256}
                required
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button primary" disabled={busy} type="submit">
              {busy ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <>
                  Masuk ke workspace
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
          <p className="login-footnote">
            <LockKeyhole size={12} /> Akses pribadi untuk pemilik workspace.
          </p>
          <div className="threads-policy-links">
            <a href="/public">Lihat demo kantor</a>
            <a href="/privacy">Privasi</a>
            <a href="/data-deletion">Penghapusan data</a>
          </div>
        </div>
        <span className="login-copyright">
          Nix AI Employee Workspace · 2026
        </span>
      </section>
    </main>
  );
}
