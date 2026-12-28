import { createHmac, randomUUID } from "node:crypto";
import type { Database } from "@nix/database";
import type { ThreadsResults, ThreadsStatus } from "@nix/shared";
import type { Config } from "../config.ts";
import { newSessionToken, tokenHash } from "../auth.ts";
import { WorkspaceError } from "../routes/core.ts";
import { ThreadsApi, ThreadsApiError } from "./client.ts";
import { decryptToken, encryptToken } from "./crypto.ts";
import { oauthStep, ThreadsOAuthError } from "./diagnostics.ts";
import { threadsAuthorizationUrl } from "./endpoints.ts";

export const threadsCallbackPath = "/api/integrations/threads/callback";
export const threadsBrowserCookie = "nix_threads_oauth";
export const threadsCallbackPaths = new Set([
  "/api/integrations/threads/deauthorize",
  "/api/integrations/threads/data-deletion",
]);
const DAY = 86400000;

export class ThreadsService {
  private timer?: ReturnType<typeof setInterval>;
  private refreshing = new Map<string, Promise<void>>();
  private maintenanceRun?: Promise<void>;
  constructor(
    private database: Database,
    private config: Config,
    readonly client = new ThreadsApi(config.threads),
  ) {}

  start() {
    if (!this.config.threads.enabled) return;
    const run = () => {
      if (this.maintenanceRun) return;
      this.maintenanceRun = this.maintenance()
        .catch(() => {
          /* Retry next hour; never log upstream credentials/errors. */
        })
        .finally(() => {
          this.maintenanceRun = undefined;
        });
    };
    run();
    this.timer = setInterval(run, 60 * 60 * 1000);
    this.timer.unref();
  }
  async close() {
    clearInterval(this.timer);
    await this.maintenanceRun;
    await Promise.allSettled(this.refreshing.values());
  }
  private requireConfigured() {
    if (!this.config.threads.enabled)
      throw new WorkspaceError(
        503,
        "Koneksi Threads belum disiapkan pada server. Jalankan setup Threads.",
      );
  }
  private subjectHash(threadsUserId: string) {
    return createHmac("sha256", this.config.threads.appSecret)
      .update(`nix:threads:deletion:${threadsUserId}`)
      .digest("hex");
  }

  async status(userId: string): Promise<ThreadsStatus> {
    const account = await this.database.threadsAccount.findUnique({
      where: { userId },
    });
    const validToken =
      !!account?.encryptedToken &&
      !account.reconnectRequired &&
      !!account.expiresAt &&
      account.expiresAt.getTime() > Date.now();
    return {
      connectionVersion: account?.generation ?? null,
      configured: this.config.threads.enabled,
      connected: this.config.threads.enabled && validToken,
      username: account?.username ?? null,
      expiresAt: account?.expiresAt?.toISOString() ?? null,
      verifiedAt: account?.verifiedAt?.toISOString() ?? null,
      reconnectRequired: !!account?.encryptedToken && !validToken,
      grantedScopes: account
        ? (JSON.parse(account.grantedScopes) as string[])
        : [],
      publicSearchApproval: "NOT_VERIFIED",
    };
  }

  async begin(userId: string, sessionHash: string, publishing = false) {
    this.requireConfigured();
    const state = newSessionToken();
    const browser = newSessionToken();
    const generation = randomUUID();
    const previous = await this.database.threadsAccount.findUnique({
      where: { userId },
    });
    const publishScope =
      publishing ||
      (previous &&
        (JSON.parse(previous.grantedScopes) as string[]).includes(
          "threads_content_publish",
        ));
    await this.database.$transaction(async (tx) => {
      await tx.threadsOAuthState.deleteMany({
        where: { OR: [{ userId }, { expiresAt: { lte: new Date() } }] },
      });
      await tx.threadsAccount.upsert({
        where: { userId },
        create: { userId, generation },
        update: { generation },
      });
      await tx.threadsOAuthState.create({
        data: {
          userId,
          generation,
          stateHash: tokenHash(state),
          sessionHash,
          browserHash: tokenHash(browser),
          expiresAt: new Date(Date.now() + 600000),
        },
      });
    });
    const url = new URL(threadsAuthorizationUrl);
    for (const [key, value] of Object.entries({
      client_id: this.config.threads.appId,
      redirect_uri: `${this.config.origin}${threadsCallbackPath}`,
      scope: `threads_basic,threads_keyword_search${publishScope ? ",threads_content_publish" : ""}`,
      response_type: "code",
      state,
    }))
      url.searchParams.set(key, value);
    return { authorizationUrl: url.href, browser };
  }

  async finish(state: string, browser: string, code?: string) {
    if (!this.config.threads.enabled)
      throw new ThreadsOAuthError("NOT_CONFIGURED");
    const pending = await oauthStep("STATE_STORAGE_FAILED", () =>
      this.database.$transaction(async (tx) => {
        const row = await tx.threadsOAuthState.findUnique({
          where: { stateHash: tokenHash(state) },
        });
        if (
          !row ||
          row.browserHash !== tokenHash(browser) ||
          row.expiresAt.getTime() <= Date.now()
        )
          throw new ThreadsOAuthError("STATE_INVALID");
        const session = await tx.session.findUnique({
          where: { tokenHash: row.sessionHash },
        });
        if (
          !session ||
          session.userId !== row.userId ||
          session.expiresAt.getTime() <= Date.now()
        )
          throw new ThreadsOAuthError("SESSION_EXPIRED");
        const used = await tx.threadsOAuthState.deleteMany({
          where: { stateHash: row.stateHash },
        });
        if (used.count !== 1) throw new ThreadsOAuthError("STATE_INVALID");
        return row;
      }),
    );
    if (!code) return false;
    const token = await this.client.exchange(
      code,
      `${this.config.origin}${threadsCallbackPath}`,
    );
    const verified = await this.client.inspect(token.access_token);
    await oauthStep("SAVE_CONNECTION_FAILED", () =>
      this.database.$transaction(async (tx) => {
        // Logging out, unlinking or a newer OAuth attempt invalidates in-flight callbacks.
        const session = await tx.session.findUnique({
          where: { tokenHash: pending.sessionHash },
        });
        if (!session || session.expiresAt.getTime() <= Date.now())
          throw new ThreadsOAuthError("SESSION_EXPIRED");
        const deletion = await tx.threadsDeletionReceipt.findFirst({
          where: {
            subjectHash: this.subjectHash(verified.profile.id),
            createdAt: { gte: new Date(pending.expiresAt.getTime() - 600000) },
          },
        });
        if (deletion) throw new ThreadsOAuthError("CONNECTION_CANCELLED");
        const saved = await tx.threadsAccount.updateMany({
          where: { userId: pending.userId, generation: pending.generation },
          data: {
            threadsUserId: verified.profile.id,
            username: verified.profile.username,
            encryptedToken: encryptToken(
              token.access_token,
              this.config.threads.encryptionKey,
              pending.userId,
            ),
            grantedScopes: JSON.stringify(verified.scopes),
            expiresAt: verified.expiresAt,
            tokenIssuedAt: new Date(),
            verifiedAt: new Date(),
            reconnectRequired: false,
          },
        });
        if (saved.count !== 1)
          throw new ThreadsOAuthError("CONNECTION_CANCELLED");
      }),
    );
    return true;
  }

  async disconnect(userId: string) {
    // Local data is removed even if Meta is unavailable. Revoke website permission in Threads as well.
    await this.database.$transaction(async (tx) => {
      await tx.task.updateMany({
        where: {
          threadsPublication: { userId, state: { not: "PUBLISHED" } },
          executionState: "SUCCEEDED",
        },
        data: {
          status: "BLOCKED",
          executionError:
            "Publikasi dibatalkan karena koneksi Threads dihapus.",
        },
      });
      await tx.threadsAccount.deleteMany({ where: { userId } });
    });
  }
  async deleteByThreadsUser(threadsUserId: string) {
    const code = newSessionToken();
    await this.database.$transaction(async (tx) => {
      await tx.task.updateMany({
        where: {
          threadsPublication: {
            account: { threadsUserId },
            state: { not: "PUBLISHED" },
          },
          executionState: "SUCCEEDED",
        },
        data: {
          status: "BLOCKED",
          executionError:
            "Publikasi dibatalkan karena Meta menghapus koneksi Threads.",
        },
      });
      await tx.threadsAccount.deleteMany({ where: { threadsUserId } });
      await tx.threadsDeletionReceipt.deleteMany({
        where: { expiresAt: { lte: new Date() } },
      });
      await tx.threadsDeletionReceipt.create({
        data: {
          codeHash: tokenHash(code),
          subjectHash: this.subjectHash(threadsUserId),
          createdAt: new Date(),
          expiresAt: new Date(Date.now() + 30 * DAY),
        },
      });
    });
    return {
      confirmation_code: code,
      url: `${this.config.origin}/api/integrations/threads/deletion-status?code=${code}`,
    };
  }

  async deletionStatus(code: string) {
    const receipt = await this.database.threadsDeletionReceipt.findUnique({
      where: { codeHash: tokenHash(code) },
    });
    if (!receipt || receipt.expiresAt.getTime() <= Date.now())
      throw new WorkspaceError(
        404,
        "Konfirmasi penghapusan tidak ditemukan atau telah kedaluwarsa.",
      );
    return {
      status: "COMPLETED",
      note: "Koneksi dan token Threads telah dihapus dari database aktif Nix. Hasil pencarian tidak disimpan oleh fitur ini.",
    };
  }

  private async account(userId: string) {
    const account = await this.database.threadsAccount.findUnique({
      where: { userId },
    });
    if (
      !account?.encryptedToken ||
      !account.expiresAt ||
      account.reconnectRequired ||
      account.expiresAt.getTime() <= Date.now()
    )
      throw new WorkspaceError(
        409,
        "Hubungkan ulang akun Threads terlebih dahulu.",
      );
    return account;
  }

  async publicationCredentials(
    userId: string,
    generation: string,
    threadsUserId: string,
  ) {
    this.requireConfigured();
    await this.refreshAccount(userId);
    const account = await this.account(userId);
    if (
      account.generation !== generation ||
      account.threadsUserId !== threadsUserId
    )
      throw new WorkspaceError(
        409,
        "Koneksi Threads berubah; publikasi dibatalkan.",
      );
    if (
      !(JSON.parse(account.grantedScopes) as string[]).includes(
        "threads_content_publish",
      )
    )
      throw new WorkspaceError(
        409,
        "Token belum memiliki izin threads_content_publish.",
      );
    return decryptToken(
      account.encryptedToken!,
      this.config.threads.encryptionKey,
      userId,
    );
  }

  private async refreshAccount(userId: string) {
    const existing = this.refreshing.get(userId);
    if (existing) return existing;
    const promise = (async () => {
      const account = await this.account(userId);
      if (
        !account.tokenIssuedAt ||
        Date.now() - account.tokenIssuedAt.getTime() < DAY ||
        account.expiresAt!.getTime() - Date.now() > 7 * DAY
      )
        return;
      try {
        const result = await this.client.refresh(
          decryptToken(
            account.encryptedToken!,
            this.config.threads.encryptionKey,
            userId,
          ),
        );
        await this.database.threadsAccount.updateMany({
          where: {
            userId,
            generation: account.generation,
            encryptedToken: account.encryptedToken,
          },
          data: {
            encryptedToken: encryptToken(
              result.access_token,
              this.config.threads.encryptionKey,
              userId,
            ),
            tokenIssuedAt: new Date(),
            expiresAt: new Date(Date.now() + result.expires_in * 1000),
          },
        });
      } catch (error) {
        if (error instanceof ThreadsApiError && error.kind === "AUTH")
          await this.database.threadsAccount.updateMany({
            where: {
              userId,
              generation: account.generation,
              encryptedToken: account.encryptedToken,
            },
            data: { reconnectRequired: true },
          });
        throw error;
      }
    })().finally(() => this.refreshing.delete(userId));
    this.refreshing.set(userId, promise);
    return promise;
  }

  async maintenance() {
    if (!this.config.threads.enabled) return;
    await this.database.threadsOAuthState.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });
    await this.database.threadsDeletionReceipt.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });
    const due = await this.database.threadsAccount.findMany({
      where: {
        reconnectRequired: false,
        expiresAt: { gt: new Date(), lte: new Date(Date.now() + 7 * DAY) },
      },
      select: { userId: true },
      take: 20,
    });
    for (const row of due) {
      try {
        await this.refreshAccount(row.userId);
      } catch {
        /* Next hour retries transient errors. */
      }
    }
  }

  async posts(
    userId: string,
    input: { mode: "OWN_POSTS" | "KEYWORD"; query?: string; after?: string },
  ): Promise<ThreadsResults> {
    this.requireConfigured();
    await this.refreshAccount(userId);
    const account = await this.account(userId);
    if (
      input.mode === "KEYWORD" &&
      !(JSON.parse(account.grantedScopes) as string[]).includes(
        "threads_keyword_search",
      )
    )
      throw new WorkspaceError(
        409,
        "Token belum memiliki threads_keyword_search. Hubungkan ulang dan periksa izin aplikasi Meta.",
      );
    try {
      const result = await this.client.posts(
        decryptToken(
          account.encryptedToken!,
          this.config.threads.encryptionKey,
          userId,
        ),
        input,
      );
      // Do not return results after a concurrent disconnect or account switch.
      const current = await this.database.threadsAccount.findUnique({
        where: { userId },
        select: { generation: true },
      });
      if (current?.generation !== account.generation)
        throw new WorkspaceError(
          409,
          "Koneksi Threads sudah berubah. Muat ulang panel.",
        );
      return {
        ...result,
        mode: input.mode,
        notice:
          input.mode === "OWN_POSTS"
            ? "Posting akun yang terhubung. Hasil tidak disimpan sebagai lead."
            : "Persetujuan Advanced Access belum diverifikasi Nix. Tanpa persetujuan Meta, pencarian dapat dibatasi ke posting akun sendiri. Scope token bukan bukti App Review disetujui.",
      };
    } catch (error) {
      if (error instanceof ThreadsApiError && error.kind === "AUTH")
        await this.database.threadsAccount.updateMany({
          where: { userId, generation: account.generation },
          data: { reconnectRequired: true },
        });
      throw error;
    }
  }
}
