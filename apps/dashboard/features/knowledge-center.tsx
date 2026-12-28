"use client";
import {
  BookOpen,
  Download,
  FileText,
  FolderOpen,
  Check,
  ArrowUpRight,
} from "lucide-react";

const sections = [
  [
    "00-System",
    "Aturan Nix",
    "Batas tindakan, gaya komunikasi, sumber kebenaran, kebijakan approval dan jobdesk tujuh role.",
  ],
  [
    "01-Personal",
    "Tentang lo",
    "Profil terkonfirmasi, keahlian, preferensi, tujuan dan prioritas. Mulai dari sini.",
  ],
  [
    "02-Tasks",
    "Konteks pekerjaan",
    "Catatan pendukung dan tautan ID tugas Nix. Status eksekusi tetap mengikuti Nix.",
  ],
  [
    "03-Projects",
    "Proyek",
    "Tujuan, scope, stakeholder, tautan repo, keputusan dan langkah berikutnya.",
  ],
  [
    "04-Knowledge",
    "Pengetahuan",
    "Catatan teknis, sumber resmi, pembelajaran, SOP dan keputusan beserta alasannya.",
  ],
  [
    "05-Journal",
    "Jurnal",
    "Agenda harian, hasil nyata, hambatan, ide dan refleksi. Gunakan tanggal setempat.",
  ],
  [
    "06-Business",
    "Bisnis & konten",
    "Layanan, paket, prospek bersumber, kebutuhan terverifikasi, draft konten dan hasil publikasi.",
  ],
  [
    "07-Reports",
    "Laporan & rapat",
    "Ringkasan mingguan, notulen briefing, keputusan yang disetujui dan action items.",
  ],
  [
    "99-Archive",
    "Arsip",
    "Catatan yang sudah tidak aktif. Pertahankan sejarah dan tautan sumber.",
  ],
];
export function KnowledgeCenter() {
  return (
    <div className="knowledge-panel">
      <div className="room-intro">
        <span className="feature-icon">
          <BookOpen size={24} />
        </span>
        <div>
          <p className="eyebrow">NIX KNOWLEDGE CENTER</p>
          <h3>Konteks yang rapi. Kerja yang nyambung.</h3>
          <p>
            Obsidian menyimpan pengetahuan dan konteks jangka panjang. Tugas,
            status kerja, approval, dan bukti publikasi tetap tercatat di Nix.
          </p>
        </div>
      </div>
      <div className="vault-banner">
        <div>
          <FolderOpen size={20} />
          <div>
            <strong>Lokasi vault yang disepakati</strong>
            <code>/opt/nifserver-vault/</code>
          </div>
        </div>
        <span className="vault-state">
          Template siap · koneksi belum diverifikasi
        </span>
      </div>
      <div className="knowledge-start">
        <div>
          <p className="eyebrow">MULAI DARI YANG PENTING</p>
          <h3>Isi empat catatan pertama</h3>
          <ul>
            {[
              "IDENTITY.md — profil dan fakta yang sudah lo konfirmasi",
              "PREFERENCES.md — gaya kerja, bahasa, batas dan approval",
              "GOALS.md — prioritas, target dan ukuran keberhasilan",
              "PROJECT.md — satu proyek yang sedang aktif",
            ].map((t) => (
              <li key={t}>
                <Check size={15} />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="vault-download">
          <FileText size={30} />
          <strong>Starter vault Nix</strong>
          <p>
            Struktur folder, template tujuh role, proyek, riset, prospek,
            konten, notulen dan panduan pengisian. Semua contoh belum dianggap
            fakta pribadi.
          </p>
          <a
            className="button primary"
            href="/downloads/nix-obsidian-starter.zip"
            download
          >
            <Download size={16} />
            Unduh template Obsidian
          </a>
          <a
            href="/downloads/nix-obsidian-guide.md"
            download
            className="text-button"
          >
            Panduan pengisian & pemasangan <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
      <div className="vault-folders">
        {sections.map(([folder, title, description]) => (
          <article key={folder}>
            <FolderOpen size={20} />
            <div>
              <code>{folder}/</code>
              <h4>{title}</h4>
              <p>{description}</p>
            </div>
          </article>
        ))}
      </div>
      <p className="knowledge-footnote">
        Template ini belum membaca atau menulis vault server. Jangan simpan
        password, token API, atau data rahasia klien di catatan konteks AI.
        Gunakan sumber, tanggal verifikasi dan label asumsi pada setiap catatan
        penting.
      </p>
    </div>
  );
}
