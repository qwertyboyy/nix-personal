import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ThreadsOAuthFailureCode } from "@nix/shared";
import type { Config } from "../config.ts";
import { SESSION_COOKIE, tokenHash } from "../auth.ts";
import { WorkspaceError } from "../routes/core.ts";
import { verifySignedRequest } from "./crypto.ts";
import { ThreadsOAuthError } from "./diagnostics.ts";
import {
  ThreadsService,
  threadsBrowserCookie,
  threadsCallbackPath,
  threadsCallbackPaths,
} from "./service.ts";

const base = "/api/integrations/threads";
const empty = z.object({}).strict();

export function isThreadsPublicRoute(method: string, pathname: string) {
  return (
    (method === "GET" &&
      [threadsCallbackPath, `${base}/deletion-status`].includes(pathname)) ||
    (method === "POST" && threadsCallbackPaths.has(pathname))
  );
}

export function registerThreadsRoutes(
  app: FastifyInstance,
  service: ThreadsService,
  config: Config,
) {
  const oauthCookie = {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: "lax" as const,
    path: threadsCallbackPath,
  };
  app.get(base, async (request) => service.status(request.owner!.id));
  app.post(
    `${base}/connect`,
    { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } },
    async (request, reply) => {
      const input = z
        .object({ publishing: z.boolean().optional() })
        .strict()
        .parse(request.body ?? {});
      const result = await service.begin(
        request.owner!.id,
        tokenHash(request.cookies[SESSION_COOKIE]!),
        input.publishing,
      );
      reply.setCookie(threadsBrowserCookie, result.browser, {
        ...oauthCookie,
        maxAge: 600,
      });
      return { authorizationUrl: result.authorizationUrl };
    },
  );
  app.get(
    threadsCallbackPath,
    { config: { rateLimit: { max: 15, timeWindow: "1 minute" } } },
    async (request, reply) => {
      reply.header("Referrer-Policy", "no-referrer");
      reply.clearCookie(threadsBrowserCookie, oauthCookie);
      // Only fixed, allowlisted reason codes may leave the backend.
      let outcome = "error";
      let reason: ThreadsOAuthFailureCode | undefined;
      try {
        const query = z
          .object({
            state: z.string().regex(/^[\w-]{43}$/),
            code: z.string().min(1).max(4096).optional(),
            error: z.string().max(300).optional(),
          })
          .parse(request.query);
        const browser = request.cookies[threadsBrowserCookie];
        if (!browser || !/^[\w-]{43}$/.test(browser))
          throw new ThreadsOAuthError("COOKIE_MISSING");
        if (query.error && query.error !== "access_denied")
          throw new ThreadsOAuthError("PROVIDER_DENIED");
        if (!query.error && !query.code)
          throw new ThreadsOAuthError("INVALID_CALLBACK");
        outcome = (await service.finish(
          query.state,
          browser,
          query.error ? undefined : query.code,
        ))
          ? "connected"
          : "cancelled";
      } catch (error) {
        reason =
          error instanceof ThreadsOAuthError
            ? error.reason
            : error instanceof z.ZodError
              ? "INVALID_CALLBACK"
              : "UNKNOWN";
        request.log.warn(
          {
            event: "THREADS_OAUTH_FAILED",
            reason,
            ...(error instanceof ThreadsOAuthError ? error.diagnostic : {}),
          },
          "Threads OAuth failed",
        );
      }
      return reply.redirect(
        `${config.origin}/integrations/threads/result?outcome=${outcome}${reason ? `&reason=${reason}` : ""}`,
        303,
      );
    },
  );
  app.post(`${base}/disconnect`, async (request) => {
    empty.parse(request.body ?? {});
    await service.disconnect(request.owner!.id);
    return { ok: true };
  });
  app.post(
    `${base}/posts`,
    { config: { rateLimit: { max: 6, timeWindow: "1 minute" } } },
    async (request) => {
      const input = z
        .object({
          mode: z.enum(["OWN_POSTS", "KEYWORD"]),
          query: z.string().trim().min(1).max(200).optional(),
          after: z.string().min(1).max(2048).optional(),
        })
        .strict()
        .refine((input) => input.mode !== "KEYWORD" || !!input.query)
        .parse(request.body);
      return service.posts(request.owner!.id, input);
    },
  );
  for (const pathname of threadsCallbackPaths) {
    app.post(
      pathname,
      { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
      async (request) => {
        if (!config.threads.enabled)
          throw new WorkspaceError(503, "Threads belum dikonfigurasi.");
        const input = z
          .object({ signed_request: z.string().min(1).max(16000) })
          .strict()
          .parse(request.body);
        const userId = verifySignedRequest(
          input.signed_request,
          config.threads.appSecret,
        );
        return service.deleteByThreadsUser(userId);
      },
    );
  }
  app.get(
    `${base}/deletion-status`,
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request) => {
      const { code } = z
        .object({ code: z.string().regex(/^[\w-]{43}$/) })
        .strict()
        .parse(request.query);
      return service.deletionStatus(code);
    },
  );
}
