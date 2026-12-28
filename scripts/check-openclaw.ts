import { GatewayMonitor } from "@nix/agent-integrations";

let monitor: GatewayMonitor | undefined;
try {
  monitor = new GatewayMonitor();
  const status = await monitor.check();
  console.log(JSON.stringify(status, null, 2));
  if (status.status !== "CONNECTED") process.exitCode = 1;
} catch {
  console.error(
    "Konfigurasi OpenClaw tidak valid. Jalankan npm run openclaw:setup; jangan menyalin credential ke chat.",
  );
  process.exitCode = 1;
} finally {
  monitor?.close();
}
