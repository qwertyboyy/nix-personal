import { z } from "zod";
import type { ThreadsPost } from "@nix/shared";
import type { ThreadsConfig } from "./config.ts";
import { threadsApiOrigin } from "./endpoints.ts";
import { WorkspaceError } from "../routes/core.ts";
import {
  oauthStep,
  safeMetaDiagnostic,
  ThreadsOAuthError,
  type MetaDiagnostic,
} from "./diagnostics.ts";

const tokenSchema = z.object({
  access_token: z.string().min(1).max(8192),
  expires_in: z.number().int().positive().optional(),
});
const profileSchema = z.object({
  id: z.string().regex(/^\d{1,40}$/),
  username: z.string().min(1).max(100),
});
const debugSchema = z.object({
  data: z.object({
    is_valid: z.boolean(),
    type: z.literal("USER"),
    // Threads omits app_id in verified live responses. App binding is enforced
    // by authenticating debug_token with this configured app's access token.
    app_id: z
      .union([
        z.string().regex(/^\d{1,40}$/),
        z.number().int().safe().positive(),
      ])
      .transform(String)
      .optional(),
    user_id: z
      .union([
        z.string().regex(/^\d{1,40}$/),
        z.number().int().safe().positive(),
      ])
      .transform(String),
    expires_at: z.number().int().positive(),
    data_access_expires_at: z.number().int().nonnegative().optional(),
    scopes: z.array(z.string().max(100)).max(100),
  }),
});
const postSchema = z.object({
  id: z.string().max(100),
  username: z.string().max(100).optional(),
  text: z.string().max(30000).optional(),
  permalink: z.string().max(2048).optional(),
  timestamp: z.string().max(100).optional(),
});
const resultsSchema = z.object({
  data: z.array(postSchema).max(100),
  paging: z
    .object({
      cursors: z.object({ after: z.string().max(2048).optional() }).optional(),
      next: z.string().optional(),
    })
    .optional(),
});

function parseResponse<T extends z.ZodType>(
  schema: T,
  value: unknown,
): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new ThreadsApiError("UPSTREAM");
  return result.data;
}

export class ThreadsApiError extends WorkspaceError {
  readonly diagnostic: MetaDiagnostic;
  constructor(
    public kind: "AUTH" | "PERMISSION" | "RATE_LIMIT" | "UPSTREAM",
    diagnostic: MetaDiagnostic = {},
  ) {
    super(
      kind === "RATE_LIMIT"
        ? 429
        : kind === "AUTH" || kind === "PERMISSION"
          ? 409
          : 502,
      kind === "AUTH"
        ? "Akses Threads berakhir atau dicabut. Hubungkan ulang akun."
        : kind === "PERMISSION"
          ? "Meta menolak izin ini. Periksa scope dan status App Review aplikasi."
          : kind === "RATE_LIMIT"
            ? "Batas permintaan Threads tercapai. Tunggu sebelum mencoba lagi."
            : "Threads belum dapat dihubungi atau responsnya tidak sesuai. Coba lagi nanti.",
    );
    this.diagnostic = safeMetaDiagnostic(diagnostic);
  }
}

export function safeThreadsPermalink(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      ![
        "www.threads.net",
        "threads.net",
        "www.threads.com",
        "threads.com",
      ].includes(url.hostname) ||
      url.username ||
      url.password ||
      url.port
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

export class ThreadsApi {
  constructor(
    private config: ThreadsConfig,
    private transport: typeof fetch = fetch,
  ) {}

  private async request(
    endpoint: string,
    token?: string,
    query: Record<string, string> = {},
    body?: Record<string, string>,
  ): Promise<unknown> {
    // Endpoint and host are selected by code, never from Graph paging.next or user URLs.
    const url = new URL(endpoint, threadsApiOrigin);
    for (const [key, value] of Object.entries(query))
      url.searchParams.set(key, value);
    // Match Meta's documented GET contract, including exchange and refresh.
    // This URL is backend-only, uses TLS and must never be logged or returned.
    if (token && !body) url.searchParams.set("access_token", token);
    try {
      const response = await this.transport(url, {
        method: body ? "POST" : "GET",
        redirect: "error",
        signal: AbortSignal.timeout(12000),
        headers: {
          ...(body
            ? { "Content-Type": "application/x-www-form-urlencoded" }
            : {}),
        },
        ...(body
          ? {
              body: new URLSearchParams({
                ...body,
                ...(token ? { access_token: token } : {}),
              }).toString(),
            }
          : {}),
      });
      if (Number(response.headers.get("content-length")) > 2 * 1024 * 1024)
        throw new Error();
      const reader = response.body?.getReader();
      if (!reader) throw new Error();
      const chunks: Uint8Array[] = [];
      let length = 0;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        length += chunk.value.byteLength;
        if (length > 2 * 1024 * 1024) {
          await reader.cancel();
          throw new Error();
        }
        chunks.push(chunk.value);
      }
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!response.ok || data?.error) {
        const code = data?.error?.code;
        throw new ThreadsApiError(
          response.status === 429 || [4, 17, 32, 613].includes(code)
            ? "RATE_LIMIT"
            : response.status === 401 || code === 190
              ? "AUTH"
              : response.status === 403 || [10, 200].includes(code)
                ? "PERMISSION"
                : "UPSTREAM",
          safeMetaDiagnostic({
            httpStatus: response.status,
            metaCode: data?.error?.code,
            metaSubcode: data?.error?.error_subcode,
          }),
        );
      }
      return data;
    } catch (error) {
      if (error instanceof ThreadsApiError) throw error;
      throw new ThreadsApiError("UPSTREAM");
    }
  }

  async exchange(code: string, redirectUri: string) {
    const short = await oauthStep("CODE_EXCHANGE_FAILED", async () =>
      parseResponse(
        tokenSchema,
        await this.request(
          "oauth/access_token",
          undefined,
          {},
          {
            client_id: this.config.appId,
            client_secret: this.config.appSecret,
            code,
            grant_type: "authorization_code",
            redirect_uri: redirectUri,
          },
        ),
      ),
    );
    return oauthStep("TOKEN_EXTENSION_FAILED", async () =>
      parseResponse(
        tokenSchema,
        await this.request("access_token", short.access_token, {
          grant_type: "th_exchange_token",
          client_secret: this.config.appSecret,
        }),
      ),
    );
  }

  async inspect(token: string) {
    const appToken = await oauthStep("APP_TOKEN_FAILED", async () =>
      parseResponse(
        tokenSchema,
        await this.request("oauth/access_token", undefined, {
          grant_type: "client_credentials",
          client_id: this.config.appId,
          client_secret: this.config.appSecret,
        }),
      ),
    );
    const debug = (
      await oauthStep("TOKEN_DEBUG_FAILED", async () => {
        // Never fall back to self-authenticated user-token debug: its success
        // alone cannot establish the configured application's viewing context.
        const value = await this.request("debug_token", appToken.access_token, {
          input_token: token,
        });
        const validity = parseResponse(
          z.object({
            data: z.object({
              is_valid: z.boolean(),
              type: z.string().optional(),
            }),
          }),
          value,
        ).data;
        if (!validity.is_valid || (validity.type && validity.type !== "USER"))
          throw new ThreadsOAuthError("TOKEN_INVALID");
        return parseResponse(debugSchema, value);
      })
    ).data;
    if (
      debug.expires_at * 1000 <= Date.now() ||
      (debug.data_access_expires_at &&
        debug.data_access_expires_at * 1000 <= Date.now())
    )
      throw new ThreadsOAuthError("TOKEN_INVALID");
    if (debug.app_id !== undefined && debug.app_id !== this.config.appId)
      throw new ThreadsOAuthError("APP_ID_MISMATCH");
    if (!debug.scopes.includes("threads_basic"))
      throw new ThreadsOAuthError("BASIC_SCOPE_MISSING");
    const profile = await oauthStep("PROFILE_READ_FAILED", async () =>
      parseResponse(
        profileSchema,
        await this.request("me", token, { fields: "id,username" }),
      ),
    );
    if (profile.id !== debug.user_id)
      throw new ThreadsOAuthError("ACCOUNT_ID_MISMATCH");
    return {
      profile,
      scopes: debug.scopes,
      expiresAt: new Date(debug.expires_at * 1000),
    };
  }

  async publishingLimit(token: string) {
    const result = parseResponse(
      z.object({
        data: z
          .array(
            z.object({
              quota_usage: z.number().int().nonnegative(),
              config: z.object({ quota_total: z.number().int().positive() }),
            }),
          )
          .min(1)
          .max(10),
      }),
      await this.request("me/threads_publishing_limit", token, {
        fields: "quota_usage,config",
      }),
    );
    return result.data[0];
  }

  async createTextContainer(token: string, text: string) {
    if (!text.trim() || Buffer.byteLength(text, "utf8") > 500)
      throw new WorkspaceError(
        400,
        "Teks posting belum sesuai batas panjang Threads.",
      );
    return parseResponse(
      z.object({ id: z.string().regex(/^\d{1,40}$/) }),
      await this.request("me/threads", token, {}, { media_type: "TEXT", text }),
    ).id;
  }

  async containerStatus(token: string, id: string) {
    if (!/^\d{1,40}$/.test(id)) throw new ThreadsApiError("UPSTREAM");
    return parseResponse(
      z.object({
        status: z.enum([
          "IN_PROGRESS",
          "FINISHED",
          "PUBLISHED",
          "ERROR",
          "EXPIRED",
        ]),
      }),
      await this.request(id, token, { fields: "status" }),
    ).status;
  }

  async publishContainer(token: string, id: string) {
    if (!/^\d{1,40}$/.test(id)) throw new ThreadsApiError("UPSTREAM");
    return parseResponse(
      z.object({ id: z.string().regex(/^\d{1,40}$/) }),
      await this.request("me/threads_publish", token, {}, { creation_id: id }),
    ).id;
  }

  async publishedPermalink(token: string, id: string) {
    if (!/^\d{1,40}$/.test(id)) throw new ThreadsApiError("UPSTREAM");
    const result = parseResponse(
      z.object({ permalink: z.string().max(2048).optional() }),
      await this.request(id, token, { fields: "permalink" }),
    );
    return safeThreadsPermalink(result.permalink);
  }

  async refresh(token: string) {
    const data = parseResponse(
      tokenSchema.extend({ expires_in: z.number().int().positive() }),
      await this.request("refresh_access_token", token, {
        grant_type: "th_refresh_token",
      }),
    );
    return data;
  }

  async posts(
    token: string,
    input: { mode: "OWN_POSTS" | "KEYWORD"; query?: string; after?: string },
  ) {
    const params: Record<string, string> = {
      fields: "id,username,text,permalink,timestamp",
      limit: "20",
    };
    if (input.mode === "KEYWORD") {
      params.q = input.query!;
      params.search_type = "RECENT";
    }
    if (input.after) params.after = input.after;
    const result = parseResponse(
      resultsSchema,
      await this.request(
        input.mode === "KEYWORD" ? "keyword_search" : "me/threads",
        token,
        params,
      ),
    );
    const posts: ThreadsPost[] = result.data.map((post) => ({
      id: post.id,
      username: post.username ?? null,
      text: post.text ?? "",
      permalink: safeThreadsPermalink(post.permalink),
      timestamp:
        post.timestamp && Number.isFinite(Date.parse(post.timestamp))
          ? new Date(post.timestamp).toISOString()
          : null,
    }));
    return {
      posts,
      after: result.paging?.next
        ? (result.paging.cursors?.after ?? null)
        : null,
    };
  }
}
