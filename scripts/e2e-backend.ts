import { fixture } from "../tests/fixtures.ts";
import { createApp } from "../apps/backend/src/app.ts";
import { readConfig } from "../apps/backend/src/config.ts";
import { tokenHash } from "../apps/backend/src/auth.ts";

if (!process.env.NIX_E2E_PASSWORD || !process.env.NIX_E2E_SESSION_TOKEN)
  throw new Error("Use npm run test:e2e to start the isolated test workspace.");
const setup = await fixture("browser", process.env.NIX_E2E_PASSWORD);
const owner = await setup.database.user.findUniqueOrThrow({
  where: { email: setup.email },
});
// Only this isolated fixture receives the test session; production routes are unchanged.
await setup.database.session.create({
  data: {
    userId: owner.id,
    tokenHash: tokenHash(process.env.NIX_E2E_SESSION_TOKEN),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  },
});
const config = readConfig({
  ...process.env,
  OPENCLAW_GATEWAY_TOKEN: "",
  DATABASE_URL: setup.url,
  NIX_EXECUTION_ENABLED: "0",
  THREADS_ENABLED: "0",
});
const app = await createApp(setup.database, config, false);
app.addHook("onClose", async () => {
  await setup.database.$disconnect();
});
process.on("SIGINT", () => void app.close());
process.on("SIGTERM", () => void app.close());
await app.listen({ host: config.BACKEND_HOST, port: config.BACKEND_PORT });
