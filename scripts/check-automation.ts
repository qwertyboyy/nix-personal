import "dotenv/config";
import { createDatabase } from "@nix/database";
import {
  GatewayRpcClient,
  NativeAutomation,
  readGatewayConfig,
  GatewayRpcError,
} from "@nix/agent-integrations";
import { z } from "zod";
const database = createDatabase();
const config = readGatewayConfig();
const rpc = new GatewayRpcClient(config);
try {
  const settings = await database.automationSettings.findUniqueOrThrow({
    where: { id: "workspace" },
  });
  const routine = await database.routine.findUnique({
    where: { id: "daily-workspace-report" },
  });
  const native = new NativeAutomation(rpc, settings.instanceId, config.agentId);
  const status = z
    .object({ enabled: z.boolean() })
    .parse(await native.status());
  const job = routine?.cronJobId
    ? await native.get(routine.cronJobId, native.key("routine", routine.id))
    : null;
  const ready =
    process.env.NIX_EXECUTION_ENABLED === "1" &&
    settings.telegramTo &&
    settings.telegramAuthorizedAt &&
    status.enabled &&
    job &&
    routine?.version === routine?.syncedVersion;
  console.log(
    JSON.stringify(
      {
        status: ready
          ? job.enabled
            ? "AUTOMATION_READY"
            : "ROUTINE_PAUSED"
          : "PENDING_SETUP_OR_SYNC",
        executionEnabled: process.env.NIX_EXECUTION_ENABLED === "1",
        nativeSchedulerEnabled: status.enabled,
        privateTelegramConfirmed: Boolean(
          settings.telegramTo && settings.telegramAuthorizedAt,
        ),
        dailyReport: routine
          ? {
              time: routine.timeOfDay,
              timezone: routine.timezone,
              enabled: job?.enabled ?? null,
              nextRunAt: job?.state.nextRunAtMs
                ? new Date(job.state.nextRunAtMs).toISOString()
                : null,
              lastRunStatus: routine.lastRunStatus,
              deliveryStatus: routine.deliveryStatus,
              syncError: routine.syncError,
            }
          : null,
        note: "Pemeriksaan baca saja; tidak menjalankan tugas atau mengirim laporan uji.",
      },
      null,
      2,
    ),
  );
  if (!ready) process.exitCode = 1;
} catch (error) {
  console.error(
    JSON.stringify({
      status: error instanceof GatewayRpcError ? error.code : "NOT_VERIFIED",
      note: "Periksa migrasi, setup automation, dan service backend. Token/tujuan Telegram tidak dicetak.",
    }),
  );
  process.exitCode = 1;
} finally {
  rpc.close();
  await database.$disconnect();
}
