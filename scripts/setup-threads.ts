import { input, password } from "@inquirer/prompts";
import { saveThreadsEnvironment } from "../apps/backend/src/threads/setup.ts";

try {
  const appId = await input({
    message: "Threads App ID (khusus use case Threads):",
    validate: (value) =>
      /^\d{5,40}$/.test(value.trim()) ||
      "Masukkan Threads App ID berupa angka.",
  });
  const secret = await password({
    message: "Threads App Secret (disamarkan):",
    mask: "*",
    validate: (value) => !!value.trim() || "App Secret wajib diisi.",
  });
  const { origin } = await saveThreadsEnvironment(process.cwd(), appId, secret);
  console.log(
    "THREADS_CONFIGURED. .env dibackup; kunci enkripsi existing dipertahankan. Credential tidak dicetak. Restart backend Nix, lalu hubungkan akun dari Lead Researcher.",
  );
  console.log(
    JSON.stringify(
      {
        redirectUri: `${origin}/api/integrations/threads/callback`,
        deauthorizeCallback: `${origin}/api/integrations/threads/deauthorize`,
        dataDeletionCallback: `${origin}/api/integrations/threads/data-deletion`,
        privacyPolicy: `${origin}/privacy`,
        deletionInstructions: `${origin}/data-deletion`,
      },
      null,
      2,
    ),
  );
} catch {
  console.error(
    "Setup Threads tidak selesai. Jalankan dari folder .env Nix yang sudah memakai HTTPS; pastikan App ID/Secret valid dan App ID existing tidak berubah. Credential tidak dicetak.",
  );
  process.exitCode = 1;
}
