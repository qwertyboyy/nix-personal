import { createHmac, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createRequire } from "node:module";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ThreadsApi } from "../apps/backend/src/threads/client.ts";
import { readThreadsConfig } from "../apps/backend/src/threads/config.ts";
import { threadsApiOrigin } from "../apps/backend/src/threads/endpoints.ts";
import { isThreadsOAuthFailureCode } from "../packages/shared/src/index.ts";

const runFile = promisify(execFile);
const MIN_REMAINING_MS = 2 * 86400000;
const DEBUG_FIELDS = [
  "app_id",
  "client_id",
  "application",
  "type",
  "is_valid",
  "user_id",
  "profile_id",
  "expires_at",
  "issued_at",
  "data_access_expires_at",
  "scopes",
];
const valueType = (value) =>
  value === undefined
    ? "missing"
    : value === null
      ? "null"
      : Array.isArray(value)
        ? "array"
        : typeof value;
const objectValue = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function tokenResponseShape(value, httpStatus) {
  const data = objectValue(value?.data) ? value.data : undefined;
  const report = {
    httpStatus,
    jsonType: valueType(value),
    dataType: valueType(value?.data),
    dataFieldTypes: Object.fromEntries(
      DEBUG_FIELDS.map((field) => [field, valueType(data?.[field])]),
    ),
  };
  for (const [field, name] of [
    ["code", "metaCode"],
    ["error_subcode", "metaSubcode"],
  ]) {
    const number = value?.error?.[field];
    if (Number.isSafeInteger(number) && number >= 0 && number <= 2147483647)
      report[name] = number;
  }
  if (typeof data?.is_valid === "boolean") report.tokenValid = data.is_valid;
  if (typeof data?.type === "string")
    report.tokenType = ["USER", "APP", "PAGE", "SYSTEM_USER"].includes(
      data.type,
    )
      ? data.type
      : "OTHER";
  if (Array.isArray(data?.scopes)) {
    report.scopeElementTypes = [...new Set(data.scopes.map(valueType))];
    report.basicScopeGranted = data.scopes.includes("threads_basic");
    report.keywordScopeGranted = data.scopes.includes("threads_keyword_search");
  }
  if (
    typeof data?.expires_at === "number" &&
    Number.isSafeInteger(data.expires_at)
  )
    report.expiryInFuture = data.expires_at * 1000 > Date.now();
  return report;
}

export async function diagnoseDashboardToken(config, token, transport = fetch) {
  if (!token || token.length > 8192 || /\s/.test(token))
    throw new TokenConnectionError("INVALID_TOKEN_INPUT");
  const read = async (endpoint, query) => {
    const url = new URL(endpoint, "https://graph.threads.com/");
    for (const [name, value] of Object.entries(query))
      url.searchParams.set(name, value);
    let httpStatus;
    try {
      const response = await transport(url, {
        redirect: "error",
        signal: AbortSignal.timeout(12000),
        method: "GET",
      });
      httpStatus = response.status;
      if (Number(response.headers.get("content-length")) > 2 * 1024 * 1024)
        throw new Error();
      const reader = response.body?.getReader();
      if (!reader) throw new Error();
      const chunks = [];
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
      const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      return {
        report: tokenResponseShape(value, httpStatus),
        value,
        ok: response.ok && !value?.error,
      };
    } catch {
      return {
        report: {
          ...(httpStatus === undefined ? {} : { httpStatus }),
          transportOrResponseFailed: true,
        },
        ok: false,
      };
    }
  };
  const sameApp = (value) =>
    typeof value?.data?.app_id === "string" ||
    typeof value?.data?.app_id === "number"
      ? String(value.data.app_id) === config.appId
      : null;
  const debug = await read("debug_token", {
    input_token: token,
    access_token: token,
  });
  const profile = await read("me", {
    fields: "id,username",
    access_token: token,
  });
  const credentials = await read("oauth/access_token", {
    grant_type: "client_credentials",
    client_id: config.appId,
    client_secret: config.appSecret,
  });
  const appToken =
    credentials.ok &&
    typeof credentials.value?.access_token === "string" &&
    credentials.value.access_token.length > 0 &&
    credentials.value.access_token.length <= 8192
      ? credentials.value.access_token
      : undefined;
  const appDebug = appToken
    ? await read("debug_token", { input_token: token, access_token: appToken })
    : undefined;
  return {
    status: "THREADS_TOKEN_DIAGNOSIS",
    userTokenDebug: {
      ...debug.report,
      configuredAppMatchesIfReturned: sameApp(debug.value),
    },
    profileRead: {
      ...(profile.report.httpStatus === undefined
        ? {}
        : { httpStatus: profile.report.httpStatus }),
      ...(profile.report.metaCode === undefined
        ? {}
        : { metaCode: profile.report.metaCode }),
      ...(profile.report.metaSubcode === undefined
        ? {}
        : { metaSubcode: profile.report.metaSubcode }),
      transportOrResponseFailed: !!profile.report.transportOrResponseFailed,
      idType: valueType(profile.value?.id),
      usernameType: valueType(profile.value?.username),
      debugUserMatchesProfileIfReturned:
        typeof debug.value?.data?.user_id === "string" &&
        typeof profile.value?.id === "string"
          ? debug.value.data.user_id === profile.value.id
          : null,
    },
    appCredentialRequest: {
      ...(credentials.report.httpStatus === undefined
        ? {}
        : { httpStatus: credentials.report.httpStatus }),
      ...(credentials.report.metaCode === undefined
        ? {}
        : { metaCode: credentials.report.metaCode }),
      ...(credentials.report.metaSubcode === undefined
        ? {}
        : { metaSubcode: credentials.report.metaSubcode }),
      transportOrResponseFailed: !!credentials.report.transportOrResponseFailed,
      accessTokenReturned: !!appToken,
    },
    appAuthenticatedDebug: appDebug
      ? {
          ...appDebug.report,
          configuredAppMatchesIfReturned: sameApp(appDebug.value),
        }
      : { skipped: true },
    note: "Read-only. Hanya nama field yang diizinkan, tipe, boolean dan kode numerik; tanpa token, ID akun, username, secret atau pesan mentah Meta. Database tidak dibuka/diubah.",
  };
}

export class TokenConnectionError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export function createTokenToolClient(config, transport = fetch) {
  return new ThreadsApi(config, transport);
}

export async function verifyDashboardToken(client, token) {
  if (!token || token.length > 8192 || /\s/.test(token))
    throw new TokenConnectionError("INVALID_TOKEN_INPUT");
  // inspect must verify App ID, profile ID, granted threads_basic and actual expiry.
  const verified = await client.inspect(token);
  if (verified.expiresAt.getTime() - Date.now() < MIN_REMAINING_MS)
    throw new TokenConnectionError("GENERATE_FRESH_LONG_LIVED_TOKEN");
  // A valid debug response alone does not prove the account's read API works.
  const result = await client.posts(token, { mode: "OWN_POSTS" });
  return { ...verified, readablePostCount: result.posts.length };
}

export async function saveDashboardToken({
  database,
  client,
  config,
  encryptToken,
  userId,
  token,
  backup,
}) {
  if (!config.enabled) throw new TokenConnectionError("THREADS_NOT_CONFIGURED");
  const startedAt = new Date();
  const owner = await database.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!owner) throw new TokenConnectionError("OWNER_NOT_FOUND");
  const previous = await database.threadsAccount.findUnique({
    where: { userId },
    select: { generation: true },
  });
  const verified = await verifyDashboardToken(client, token);
  await backup(); // Online SQLite backup must succeed before any connection changes.
  const subjectHash = createHmac("sha256", config.appSecret)
    .update(`nix:threads:deletion:${verified.profile.id}`)
    .digest("hex");
  try {
    await database.$transaction(async (tx) => {
      if (
        !(await tx.user.findUnique({
          where: { id: userId },
          select: { id: true },
        }))
      )
        throw new TokenConnectionError("OWNER_NOT_FOUND");
      const current = await tx.threadsAccount.findUnique({
        where: { userId },
        select: { generation: true },
      });
      if (current?.generation !== previous?.generation)
        throw new TokenConnectionError("CONNECTION_CHANGED_RETRY");
      const deleted = await tx.threadsDeletionReceipt.findFirst({
        where: { subjectHash, createdAt: { gte: startedAt } },
      });
      if (deleted)
        throw new TokenConnectionError("ACCESS_REVOKED_DURING_CHECK");
      const data = {
        generation: randomUUID(),
        threadsUserId: verified.profile.id,
        username: verified.profile.username,
        encryptedToken: encryptToken(token, config.encryptionKey, userId),
        grantedScopes: JSON.stringify(verified.scopes),
        expiresAt: verified.expiresAt,
        tokenIssuedAt: new Date(),
        verifiedAt: new Date(),
        reconnectRequired: false,
      };
      await tx.threadsAccount.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
      await tx.threadsOAuthState.deleteMany({ where: { userId } });
    });
  } catch (error) {
    if (error instanceof TokenConnectionError) throw error;
    throw new TokenConnectionError("SAVE_FAILED_OR_ACCOUNT_ALREADY_CONNECTED");
  }
  return verified;
}

export function tokenConnectionSummary(verified, saved) {
  return {
    status: saved ? "THREADS_TOKEN_CONNECTED" : "THREADS_TOKEN_VERIFIED",
    username: verified.profile.username,
    expiresAt: verified.expiresAt.toISOString(),
    basicPermission: verified.scopes.includes("threads_basic"),
    keywordPermission: verified.scopes.includes("threads_keyword_search"),
    publishingPermission: verified.scopes.includes("threads_content_publish"),
    ownPostsReadable: true,
    samplePostCount: verified.readablePostCount,
    publicSearchApproval: "NOT_VERIFIED",
  };
}

export async function main() {
  let database;
  let isSafeReason = () => false;
  try {
    if (
      process.argv.length !== 3 ||
      !["--check", "--connect", "--self-check", "--diagnose"].includes(
        process.argv[2],
      )
    )
      throw new TokenConnectionError("USE_CHECK_CONNECT_OR_DIAGNOSE");
    const root = process.cwd();
    const project = JSON.parse(
      await readFile(path.join(root, "package.json"), "utf8"),
    );
    if (project.name !== "nix-workspace")
      throw new TokenConnectionError("RUN_FROM_NIX_CURRENT_DIRECTORY");
    const load = (relative) =>
      import(pathToFileURL(path.join(root, relative)).href);
    const requireFromNix = createRequire(path.join(root, "package.json"));
    const { password, select } = await import(
      pathToFileURL(requireFromNix.resolve("@inquirer/prompts")).href
    );
    if (typeof password !== "function" || typeof select !== "function")
      throw new TokenConnectionError("PROMPT_DEPENDENCY_UNAVAILABLE");
    if (threadsApiOrigin !== "https://graph.threads.com/")
      throw new TokenConnectionError("UPDATE_THREADS_CLIENT_FIRST");
    const config = readThreadsConfig(process.env);
    isSafeReason = isThreadsOAuthFailureCode;
    if (!config.enabled)
      throw new TokenConnectionError("THREADS_NOT_CONFIGURED");
    if (process.argv[2] === "--self-check") {
      console.log(
        JSON.stringify(
          {
            status: "THREADS_TOKEN_TOOL_READY",
            apiHost: "graph.threads.com",
            requestContract: "EXPLICIT_ACCESS_TOKEN",
            validator: "APP_AUTHENTICATED_DEBUG",
            note: "Preflight lokal saja; tidak ada request Meta atau perubahan database.",
          },
          null,
          2,
        ),
      );
      return;
    }
    const client = createTokenToolClient(config);
    const connect = process.argv[2] === "--connect";
    let userId;
    if (connect) {
      const databaseModule = await load("packages/database/src/index.ts");
      const filename = databaseModule.databasePath();
      if (!(await stat(filename)).isFile())
        throw new TokenConnectionError("EXISTING_DATABASE_REQUIRED");
      database = databaseModule.createDatabase();
      await databaseModule.initializeDatabase(database);
      const owners = await database.user.findMany({
        select: { id: true, name: true, email: true },
        take: 100,
      });
      if (!owners.length) throw new TokenConnectionError("OWNER_NOT_FOUND");
      userId =
        owners.length === 1
          ? owners[0].id
          : await select({
              message: "Akun login Nix untuk koneksi Threads:",
              choices: owners.map((owner) => ({
                value: owner.id,
                name: `${owner.name} (${owner.email})`,
              })),
            });
    }
    const token = (
      await password({
        message:
          "Access token resmi Threads dari User Token Generator (disamarkan):",
        mask: "*",
      })
    ).trim();
    if (process.argv[2] === "--diagnose") {
      console.log(
        JSON.stringify(await diagnoseDashboardToken(config, token), null, 2),
      );
      return;
    }
    const verified = connect
      ? await saveDashboardToken({
          database,
          client,
          config,
          userId,
          token,
          encryptToken: (await load("apps/backend/src/threads/crypto.ts"))
            .encryptToken,
          backup: async () => {
            process.umask(0o077);
            await runFile(
              process.execPath,
              ["--import", "tsx", "scripts/backup-database.ts"],
              { cwd: root, env: process.env, maxBuffer: 1024 * 1024 },
            );
          },
        })
      : await verifyDashboardToken(client, token);
    console.log(
      JSON.stringify(tokenConnectionSummary(verified, connect), null, 2),
    );
    console.log(
      connect
        ? "Backup database dibuat sebelum penyimpanan. Buka ulang panel Lead Researcher untuk membaca status koneksi; backend tidak perlu direstart."
        : "Pemeriksaan selesai tanpa menyimpan token atau mengubah database.",
    );
  } catch (error) {
    // Do not print Error.message/stack/cause: loader, SQL and HTTP errors may contain secrets.
    const diagnostic =
      error && typeof error === "object" && "diagnostic" in error
        ? error.diagnostic
        : {};
    const numbers = Object.fromEntries(
      ["httpStatus", "metaCode", "metaSubcode"]
        .filter(
          (key) =>
            Number.isSafeInteger(diagnostic?.[key]) &&
            diagnostic[key] >= 0 &&
            diagnostic[key] <= 2147483647,
        )
        .map((key) => [key, diagnostic[key]]),
    );
    console.error(
      JSON.stringify(
        {
          status: "THREADS_TOKEN_NOT_CONNECTED",
          ...(error instanceof TokenConnectionError
            ? { reason: error.code }
            : isSafeReason(error?.reason)
              ? { reason: error.reason }
              : ["AUTH", "PERMISSION", "RATE_LIMIT", "UPSTREAM"].includes(
                    error?.kind,
                  )
                ? { reason: error.kind }
                : {}),
          ...numbers,
          note: "Pemeriksaan/penyimpanan belum berhasil. Credential dan error mentah tidak dicetak. Pastikan loader tsx, env server, dan token User Token Generator benar.",
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  } finally {
    try {
      await database?.$disconnect();
    } catch {
      console.error(
        "Koneksi database belum tertutup dengan normal; credential tidak dicetak.",
      );
      process.exitCode = 1;
    }
  }
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
)
  await main();
