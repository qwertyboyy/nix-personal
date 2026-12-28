import Fastify from "fastify";
import { chmod, lstat, unlink } from "node:fs/promises";
import { createConnection } from "node:net";
import path from "node:path";
import { ZodError } from "zod";
import type { TelegramCommands } from "./commands.ts";
import { WorkspaceError } from "../routes/core.ts";

/** Separate listener: this route is never mounted on the dashboard HTTP server. */
export function createTelegramBridge(commands: TelegramCommands) {
  const bridge = Fastify({ logger: false, bodyLimit: 24 * 1024 });
  let windowStart = Date.now();
  let requests = 0;
  bridge.addHook("onRequest", async (_request, reply) => {
    if (Date.now() - windowStart > 60000) {
      windowStart = Date.now();
      requests = 0;
    }
    if (++requests > 60)
      return reply
        .code(429)
        .send({ text: "Terlalu banyak command. Coba lagi sebentar." });
  });
  bridge.setErrorHandler((error, _request, reply) => {
    const status =
      error instanceof WorkspaceError
        ? error.statusCode
        : error instanceof ZodError
          ? 400
          : 500;
    void reply
      .code(status)
      .send({
        text:
          error instanceof WorkspaceError
            ? error.message
            : status === 400
              ? "Identitas atau format command tidak valid."
              : "Command gagal. Cek /tasks sebelum mengulang penugasan; data tidak dihapus.",
      });
  });
  bridge.post("/command", (request) => commands.execute(request.body));
  return bridge;
}

/** Private 0700 parent + 0600 socket: access stays within the existing OS account. */
export async function listenTelegramBridge(
  bridge: ReturnType<typeof createTelegramBridge>,
  socketPath: string,
) {
  if (
    process.platform !== "linux" ||
    !path.isAbsolute(socketPath) ||
    Buffer.byteLength(socketPath) > 100
  )
    throw new Error(
      "Telegram bridge requires a short absolute Linux Unix socket path.",
    );
  const parent = await lstat(path.dirname(socketPath));
  if (
    !parent.isDirectory() ||
    parent.isSymbolicLink() ||
    parent.uid !== process.getuid!() ||
    (parent.mode & 0o077) !== 0
  )
    throw new Error(
      "Telegram socket parent must be an owner-only directory (0700).",
    );
  const existing = await lstat(socketPath).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    },
  );
  if (existing) {
    if (!existing.isSocket() || existing.uid !== process.getuid!())
      throw new Error("Refusing to replace a non-owned socket path.");
    const stale = await new Promise<boolean>((resolve) => {
      const client = createConnection(socketPath);
      client.setTimeout(1000, () => {
        client.destroy();
        resolve(false);
      });
      client.once("connect", () => {
        client.destroy();
        resolve(false);
      });
      client.once("error", (error: NodeJS.ErrnoException) => {
        client.destroy();
        resolve(error.code === "ECONNREFUSED");
      });
    });
    if (!stale)
      throw new Error(
        "Telegram socket is already in use or cannot be verified.",
      );
    await unlink(socketPath);
  }
  try {
    await bridge.listen({ path: socketPath });
    await chmod(socketPath, 0o600);
  } catch (error) {
    await bridge.close();
    throw error;
  }
}
