import { workspaceReport } from "../apps/backend/src/automation/report.ts";
import path from "node:path";
try {
  const filename = process.argv[2];
  if (!filename || !path.isAbsolute(filename))
    throw new Error("Invalid database filename");
  console.log(workspaceReport(filename));
} catch {
  // Native cron may deliver stderr on failure. Never include SQL, env, or secrets.
  console.error(
    "Laporan Nix gagal membaca database. Periksa service dan izin database di server.",
  );
  process.exitCode = 1;
}
