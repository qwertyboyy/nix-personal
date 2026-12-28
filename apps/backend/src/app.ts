import Fastify from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { ZodError, z } from "zod";
import type { Database } from "@nix/database";
import { loginSchema } from "@nix/shared";
import {
  employeeVersion,
  registerCoreRoutes,
  WorkspaceError,
} from "./routes/core.ts";
import { GatewayMonitor } from "@nix/agent-integrations";
import type { Config } from "./config.ts";
import { AutomationService } from "./automation/service.ts";
import { registerAutomationRoutes } from "./automation/routes.ts";
import { verifiedEmployee } from "./automation/status.ts";
import { ThreadsService, threadsCallbackPaths } from "./threads/service.ts";
import { ThreadsPublisher } from "./threads/publisher.ts";
import { TelegramCommands } from "./telegram/commands.ts";
import { officeActivity, registerOfficeRoutes } from "./office/service.ts";
import {
  createTelegramBridge,
  listenTelegramBridge,
} from "./telegram/bridge.ts";
import {
  isThreadsPublicRoute,
  registerThreadsRoutes,
} from "./threads/routes.ts";
import {
  hashPassword,
  verifyPassword,
  newSessionToken,
  tokenHash,
  SESSION_COOKIE,
  SESSION_SECONDS,
} from "./auth.ts";

declare module "fastify" {
  interface FastifyRequest {
    owner: { id: string; email: string; name: string } | null;
  }
}

export async function createApp(
  database: Database,
  config: Config,
  logging = true,
  gateway = new GatewayMonitor(config.openclaw),
  automation = new AutomationService(database, config),
  threads = new ThreadsService(database, config),
  publishing?: ThreadsPublisher,
) {
  const publisher =
    publishing ??
    new ThreadsPublisher(database, threads, threads.client, () =>
      automation.events.emit("change"),
    );
  const wakePublishing = () => publisher.wake();
  const telegramBridge = config.NIX_TELEGRAM_SOCKET_PATH
    ? createTelegramBridge(new TelegramCommands(database, automation))
    : null;
  const app = Fastify({
    bodyLimit: 32 * 1024,
    trustProxy: false,
    logger: logging
      ? {
          serializers: {
            req: (request: { method: string; url: string }) => ({
              method: request.method,
              url: request.url.split("?")[0],
            }),
          },
          redact: [
            "req.headers.cookie",
            "req.headers.authorization",
            "res.headers.set-cookie",
            "password",
            "*.password",
            "*.passwordHash",
            "*.tokenHash",
          ],
        }
      : false,
  });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  app.addContentTypeParser(
    "application/x-www-form-urlencoded",
    { parseAs: "string" },
    (_request, body, done) => {
      const params = new URLSearchParams(body as string);
      const entries = [...params.entries()];
      if (new Set(entries.map(([key]) => key)).size !== entries.length)
        return done(new WorkspaceError(400, "Field duplikat tidak diizinkan."));
      done(null, Object.fromEntries(entries));
    },
  );
  app.addHook("onClose", async () => {
    await telegramBridge?.close();
    automation.events.off("change", wakePublishing);
    await publisher.close();
    await threads.close();
    await automation.close();
    gateway.close();
  });
  app.addHook("onReady", async () => {
    if (telegramBridge)
      await listenTelegramBridge(
        telegramBridge,
        config.NIX_TELEGRAM_SOCKET_PATH,
      );
    if (config.executionEnabled && config.threads.enabled) {
      automation.events.on("change", wakePublishing);
      publisher.start();
    }
    automation.start();
    threads.start();
  });
  app.decorateRequest("owner", null);
  const dummyPasswordHash = await hashPassword(newSessionToken());
  const cookieOptions = {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: config.secureCookies,
    path: "/",
  };

  app.addHook("onRequest", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    reply.header("X-Content-Type-Options", "nosniff");
    const pathname = request.url.split("?")[0];
    if (
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      !(request.method === "POST" && threadsCallbackPaths.has(pathname))
    ) {
      if (
        request.headers.origin !== config.origin ||
        request.headers["x-nix-request"] !== "1"
      ) {
        return reply.code(403).send({ error: "Permintaan tidak diizinkan." });
      }
    }
    if (
      isThreadsPublicRoute(request.method, pathname) ||
      (pathname === "/healthz" && request.method === "GET") ||
      (pathname === "/api/auth/login" && request.method === "POST")
    )
      return;
    const token = request.cookies[SESSION_COOKIE];
    if (!token || token.length !== 43)
      return reply.code(401).send({ error: "Silakan masuk terlebih dahulu." });
    const session = await database.session.findUnique({
      where: { tokenHash: tokenHash(token) },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
    if (!session || session.expiresAt.getTime() <= Date.now()) {
      reply.clearCookie(SESSION_COOKIE, cookieOptions);
      return reply
        .code(401)
        .send({ error: "Sesi berakhir. Silakan masuk kembali." });
    }
    request.owner = session.user;
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof WorkspaceError)
      return reply.code(error.statusCode).send({ error: error.message });
    if (error instanceof ZodError)
      return reply
        .code(400)
        .send({ error: "Data tidak valid. Periksa isian formulir." });
    const statusCode =
      typeof error === "object" && error !== null && "statusCode" in error
        ? Number(error.statusCode)
        : 500;
    if (statusCode >= 400 && statusCode < 500) {
      const message =
        statusCode === 429
          ? "Terlalu banyak percobaan. Coba lagi nanti."
          : "Permintaan tidak valid.";
      return reply.code(statusCode).send({ error: message });
    }
    // Do not log request bodies, SQL parameters, or credentials on database errors.
    request.log.error(
      {
        requestId: request.id,
        errorType: error instanceof Error ? error.name : "UnknownError",
      },
      "Request failed",
    );
    return reply
      .code(500)
      .send({ error: "Terjadi gangguan. Coba lagi nanti." });
  });

  app.get("/healthz", async () => ({ status: "ok" }));

  app.post(
    "/api/auth/login",
    { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } },
    async (request, reply) => {
      const input = loginSchema.parse(request.body);
      const user = await database.user.findUnique({
        where: { email: input.email },
      });
      const passwordValid = await verifyPassword(
        input.password,
        user?.passwordHash ?? dummyPasswordHash,
      );
      if (!user || !passwordValid)
        return reply
          .code(401)
          .send({ error: "Email atau password tidak sesuai." });
      const token = newSessionToken();
      const oldToken = request.cookies[SESSION_COOKIE];
      await database.$transaction(async (transaction) => {
        await transaction.session.deleteMany({
          where: {
            OR: [
              { expiresAt: { lte: new Date() } },
              ...(oldToken ? [{ tokenHash: tokenHash(oldToken) }] : []),
            ],
          },
        });
        await transaction.session.create({
          data: {
            userId: user.id,
            tokenHash: tokenHash(token),
            expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000),
          },
        });
        await transaction.activityLog.create({
          data: {
            activityType: "OWNER_LOGIN",
            details: "Pemilik masuk ke workspace.",
          },
        });
      });
      reply.setCookie(SESSION_COOKIE, token, {
        ...cookieOptions,
        maxAge: SESSION_SECONDS,
      });
      return { user: { id: user.id, email: user.email, name: user.name } };
    },
  );

  app.get("/api/auth/me", async (request) => ({ user: request.owner }));

  app.post("/api/auth/logout", async (request, reply) => {
    await database.$transaction([
      database.session.deleteMany({
        where: { tokenHash: tokenHash(request.cookies[SESSION_COOKIE]!) },
      }),
      database.activityLog.create({
        data: {
          activityType: "OWNER_LOGOUT",
          details: "Pemilik keluar dari workspace.",
        },
      }),
    ]);
    reply.clearCookie(SESSION_COOKIE, cookieOptions);
    return { ok: true };
  });

  app.get("/api/workspace", async () => {
    const [
      employees,
      tasks,
      employeeCount,
      queuedTasks,
      completedTasks,
      pendingApprovals,
      leads,
      activity,
      approvals,
    ] = await database.$transaction([
      database.agent.findMany({
        orderBy: { createdAt: "asc" },
        include: { _count: { select: { tasks: true } } },
      }),
      database.task.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
          assignedAgent: { select: { id: true, name: true, role: true } },
        },
      }),
      database.agent.count(),
      database.task.count({
        where: { status: { in: ["BACKLOG", "ASSIGNED"] } },
      }),
      database.task.count({ where: { status: "COMPLETED" } }),
      database.approval.count({ where: { status: "PENDING" } }),
      database.lead.count(),
      database.activityLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          activityType: true,
          details: true,
          createdAt: true,
        },
      }),
      database.approval.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          agentId: true,
          actionType: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);
    return {
      employees: employees.map((employee) => ({
        ...verifiedEmployee(employee),
        version: employeeVersion(employee),
      })),
      tasks,
      metrics: {
        employees: employeeCount,
        queuedTasks,
        completedTasks,
        pendingApprovals,
        leads,
      },
      activity,
      approvals,
      integration: {
        ...gateway.status(),
        executionEnabled: config.executionEnabled,
      },
      office: await officeActivity(database),
    };
  });

  app.get("/api/integrations/openclaw", async () => ({
    integration: {
      ...gateway.status(),
      executionEnabled: config.executionEnabled,
    },
  }));
  app.post(
    "/api/integrations/openclaw/check",
    { config: { rateLimit: { max: 6, timeWindow: "1 minute" } } },
    async (request) => {
      z.object({})
        .strict()
        .parse(request.body ?? {});
      return {
        integration: {
          ...(await gateway.check()),
          executionEnabled: config.executionEnabled,
        },
      };
    },
  );
  registerCoreRoutes(app, database, automation, threads);
  registerAutomationRoutes(app, database, automation);
  registerThreadsRoutes(app, threads, config);
  registerOfficeRoutes(app, database, automation);

  return app;
}
