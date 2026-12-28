import { input, password } from "@inquirer/prompts";
import { readGatewayConfig, validateGatewayUrl } from "@nix/agent-integrations";
import { saveGatewayEnvironment } from "../packages/agent-integrations/src/setup.ts";

try {
  let current;
  try {
    current = readGatewayConfig();
  } catch {
    current = readGatewayConfig({});
  }
  const url = await input({
    message: "Alamat Gateway lokal hasil SSH tunnel:",
    default: current.url,
    validate: (value) => {
      try {
        validateGatewayUrl(value);
        return true;
      } catch {
        return "Gunakan URL ws/wss pada 127.0.0.1 atau [::1].";
      }
    },
  });
  const token = await password({
    message: "Token Gateway yang sudah ada (tidak ditampilkan):",
    mask: "*",
    validate: (value) => value.trim().length > 0 || "Token wajib diisi.",
  });
  await saveGatewayEnvironment(process.cwd(), { ...current, url, token });
  console.log(
    "Konfigurasi disimpan di .env lokal; file sebelumnya dibackup jika ada. Tidak ada perubahan Gateway atau Telegram.",
  );
  console.log(
    "Jalankan npm run openclaw:check. Restart npm run dev agar backend membaca konfigurasi baru.",
  );
} catch {
  console.error(
    "Setup tidak selesai. Pastikan URL/token valid dan folder proyek dapat ditulis. Credential tidak dicetak.",
  );
  process.exitCode = 1;
}
