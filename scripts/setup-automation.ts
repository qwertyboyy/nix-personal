import "dotenv/config";
import { select } from "@inquirer/prompts";
import {
  access,
  appendFile,
  chmod,
  copyFile,
  lstat,
  mkdir,
  readFile,
} from "node:fs/promises";
import { constants } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  createDatabase,
  initializeDatabase,
  databasePath,
} from "@nix/database";
import {
  GatewayRpcClient,
  GatewayRpcError,
  NativeAutomation,
  readGatewayConfig,
} from "@nix/agent-integrations";
import { z } from "zod";
import { parseEnv } from "node:util";

const database = createDatabase();
const gateway = readGatewayConfig();
const rpc = new GatewayRpcClient(gateway, true);
try {
  if (
    process.platform !== "linux" ||
    process.cwd() !== "/opt/nifserver-ai/shared"
  )
    throw new Error("Run from /opt/nifserver-ai/shared on the server.");
  const envFile = path.resolve(".env");
  if (
    !(await lstat(envFile)).isFile() ||
    (await lstat(envFile)).isSymbolicLink()
  )
    throw new Error("Expected regular shared .env.");
  await access("/opt/nifserver-ai/current/dist/reports/daily-report.mjs");
  await initializeDatabase(database);
  await database.user.findFirstOrThrow();
  const settings = await database.automationSettings.upsert({
    where: { id: "workspace" },
    create: { id: "workspace" },
    update: {},
  });
  const native = new NativeAutomation(
    rpc,
    settings.instanceId,
    gateway.agentId,
  );
  const scheduler = z
    .object({ enabled: z.boolean() })
    .parse(await native.status());
  if (!scheduler.enabled)
    throw new Error(
      "Existing OpenClaw scheduler is disabled; inspect configuration without changing it automatically.",
    );
  const destinations = await native.destinations(); // Non-mutating admin RPC verifies grant.
  if (!destinations.length)
    throw new Error(
      "No existing private Telegram conversation on the default bot. Chat with the existing bot first.",
    );
  const destination =
    destinations.find(
      (entry) =>
        settings.telegramAuthorizedAt && entry.target === settings.telegramTo,
    ) ??
    (await select({
      message:
        "Pilih Telegram PRIBADI lo untuk hasil Nix dan laporan otomatis 08.00 WIB:",
      choices: destinations.map((entry) => ({
        name: `${entry.label} · …${entry.target.slice(-4)}`,
        value: entry,
      })),
    }));
  const priorSettings = await database.automationSettings.findUniqueOrThrow({
    where: { id: "workspace" },
  });
  if (
    priorSettings.telegramTo &&
    priorSettings.telegramTo !== destination.target &&
    (await database.routine.count()) > 0
  )
    throw new Error(
      "Existing routines use another private target. Review the destination change before setup.",
    );
  await database.$transaction(async (tx) => {
    await tx.automationSettings.update({
      where: { id: "workspace" },
      data: {
        telegramTo: destination.target,
        telegramAccountId: destination.accountId,
        telegramAuthorizedAt: new Date(),
      },
    });
    await tx.routine.upsert({
      where: { id: "daily-workspace-report" },
      create: {
        id: "daily-workspace-report",
        agentId: "personal-assistant",
        kind: "WORKSPACE_REPORT",
        instruction:
          "Kirim ringkasan tugas selesai, tugas tertunda, dan approval ke Telegram pribadi.",
        timeOfDay: "08:00",
        timezone: "Asia/Jakarta",
      },
      update: {},
    });
    await tx.activityLog.create({
      data: {
        agentId: "personal-assistant",
        activityType: "AUTOMATION_AUTHORIZED",
        details:
          "Pemilik mengonfirmasi Telegram pribadi untuk hasil Nix dan laporan 08.00 WIB. Rutinitas existing yang dijeda tidak diaktifkan ulang.",
      },
    });
  });
  const previous = await readFile(envFile, "utf8");
  if (parseEnv(previous).NIX_EXECUTION_ENABLED !== "1") {
    const backups = path.join(path.dirname(databasePath()), "config-backups");
    await mkdir(backups, { recursive: true, mode: 0o700 });
    const backup = path.join(
      backups,
      `.env-automation-${Date.now()}-${randomUUID()}.bak`,
    );
    await copyFile(envFile, backup, constants.COPYFILE_EXCL);
    await chmod(backup, 0o600);
    await appendFile(
      envFile,
      "\n# Nix authorized automation\nNIX_EXECUTION_ENABLED=1\n",
      { mode: 0o600 },
    );
    await chmod(envFile, 0o600);
  }
  console.log(
    "AUTOMATION_CONFIGURED. Database dan env diperbarui; token tidak dicetak. Restart nix-backend.service, lalu lihat konfirmasi jadwal di panel Nix. Belum ada laporan yang dikirim oleh setup.",
  );
} catch (error) {
  if (error instanceof GatewayRpcError) {
    console.error(
      JSON.stringify({
        status: error.code,
        ...(error.pairingRequestId
          ? { pairingRequestId: error.pairingRequestId }
          : {}),
        note: "Perangkat Nix memerlukan operator.admin untuk cron OpenClaw. Tinjau/approve grant perangkat di server; jangan menonaktifkan auth atau mengganti token.",
      }),
    );
  } else {
    console.error(
      error instanceof Error &&
        /Run from|regular shared|scheduler is disabled|No existing private|Setup cancelled|Existing routines/.test(
          error.message,
        )
        ? error.message
        : "Setup automation gagal. Pastikan migrasi/build terbaru, token Gateway existing, dan grant perangkat sudah benar. Credential tidak dicetak.",
    );
  }
  process.exitCode = 1;
} finally {
  rpc.close();
  await database.$disconnect();
}
