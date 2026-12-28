import { createDatabase, initializeDatabase } from "@nix/database";
import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";

const config = readConfig();
const database = createDatabase();
await initializeDatabase(database);
await database.user.count(); // Refuse startup against a database without migrations.
const app = await createApp(database, config);
app.addHook("onClose", async () => {
  await database.$disconnect();
});

let closing = false;
const shutdown = async () => {
  if (closing) return;
  closing = true;
  await app.close();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
await app.listen({ host: config.BACKEND_HOST, port: config.BACKEND_PORT });
