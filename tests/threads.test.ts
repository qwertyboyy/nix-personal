import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseEnv } from "node:util";
import { fixture } from "./fixtures.ts";
import { createApp } from "../apps/backend/src/app.ts";
import { readConfig } from "../apps/backend/src/config.ts";
import { newSessionToken, tokenHash } from "../apps/backend/src/auth.ts";
import {
  ThreadsApi,
  safeThreadsPermalink,
} from "../apps/backend/src/threads/client.ts";
import {
  decryptToken,
  encryptToken,
} from "../apps/backend/src/threads/crypto.ts";
import { ThreadsService } from "../apps/backend/src/threads/service.ts";
import { saveThreadsEnvironment } from "../apps/backend/src/threads/setup.ts";
import {
  oauthStep,
  safeMetaDiagnostic,
  ThreadsOAuthError,
} from "../apps/backend/src/threads/diagnostics.ts";
import { ThreadsApiError } from "../apps/backend/src/threads/client.ts";

const origin = "https://nix.example.test";
const appId = "1234567890";
const appSecret = randomBytes(24).toString("hex");
const key = randomBytes(32).toString("hex");
const accessToken = randomBytes(40).toString("base64url");
const environment = {
  NODE_ENV: "test",
  PUBLIC_APP_URL: origin,
  THREADS_ENABLED: "1",
  THREADS_APP_ID: appId,
  THREADS_APP_SECRET: appSecret,
  THREADS_TOKEN_ENCRYPTION_KEY: key,
};
const base = "/api/integrations/threads";
const writeHeaders = { origin, "x-nix-request": "1" };
let setup: Awaited<ReturnType<typeof fixture>>;
let app: Awaited<ReturnType<typeof createApp>>;
let service: ThreadsService;
let ownerId: string;
let cookie: string;
let remote = 1;
let scopes: string[];
let calls: { url: URL; init: RequestInit }[];
let postResponse: unknown;
let postStatus = 200;
let debugAppId: string | undefined;
let onProfile: (() => Promise<void>) | undefined;
let refreshCalls = 0;
let upstreamFailure: { path: string; method: string } | undefined;

function json(value: unknown, status = 200) {
  return Response.json(value, { status });
}
const transport: typeof fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  calls.push({ url, init });
  assert.equal(url.origin, "https://graph.threads.com");
  assert.equal(init.redirect, "error");
  if (
    [
      "/access_token",
      "/refresh_access_token",
      "/debug_token",
      "/me",
      "/me/threads",
      "/keyword_search",
    ].includes(url.pathname) &&
    !url.searchParams.get("access_token")
  )
    return json({ error: { code: 100, message: "Missing access_token" } }, 400);
  if (
    upstreamFailure?.path === url.pathname &&
    upstreamFailure.method === init.method
  )
    return json(
      {
        error: {
          code: 100,
          error_subcode: 123,
          message: `${appSecret} ${accessToken}`,
        },
      },
      400,
    );
  if (url.pathname === "/oauth/access_token")
    return json({
      access_token:
        init.method === "POST" ? "short-token-fixture" : "app-token-fixture",
    });
  if (url.pathname === "/access_token")
    return json({ access_token: accessToken, expires_in: 5184000 });
  if (url.pathname === "/debug_token") {
    if (url.searchParams.get("access_token") !== "app-token-fixture")
      return json(
        { error: { code: 100, message: "Fixture: wrong viewing app" } },
        400,
      );
    return json({
      data: {
        is_valid: true,
        type: "USER",
        ...(debugAppId === undefined ? {} : { app_id: debugAppId }),
        user_id: "9988776655",
        expires_at: Math.floor(Date.now() / 1000) + 5184000,
        scopes,
      },
    });
  }
  if (url.pathname === "/me") {
    await onProfile?.();
    return json({ id: "9988776655", username: "nix_tester" });
  }
  if (url.pathname === "/refresh_access_token") {
    refreshCalls++;
    return json({
      access_token: accessToken + "-refreshed",
      expires_in: 5184000,
    });
  }
  if (["/keyword_search", "/me/threads"].includes(url.pathname))
    return json(postResponse, postStatus);
  throw new Error("Unexpected fake API request.");
};

before(async () => {
  setup = await fixture("threads");
  const config = readConfig({ ...environment, DATABASE_URL: setup.url });
  service = new ThreadsService(
    setup.database,
    config,
    new ThreadsApi(config.threads, transport),
  );
  app = await createApp(
    setup.database,
    config,
    false,
    undefined,
    undefined,
    service,
  );
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    headers: writeHeaders,
    payload: { email: setup.email, password: setup.secret },
  });
  cookie = login.headers["set-cookie"]!.toString().split(";")[0];
  ownerId = (
    await setup.database.user.findUniqueOrThrow({
      where: { email: setup.email },
    })
  ).id;
});
beforeEach(async () => {
  await setup.database.threadsAccount.deleteMany();
  await setup.database.threadsDeletionReceipt.deleteMany();
  scopes = ["threads_basic", "threads_keyword_search"];
  calls = [];
  postStatus = 200;
  debugAppId = undefined;
  onProfile = undefined;
  refreshCalls = 0;
  upstreamFailure = undefined;
  postResponse = {
    data: [
      {
        id: "123",
        username: "prospect",
        text: "Butuh website <script>fixture</script>",
        permalink: "https://www.threads.com/@prospect/post/example",
        timestamp: "2026-11-08T00:00:00Z",
      },
    ],
  };
});
after(async () => {
  await app?.close();
  await setup?.database.$disconnect();
});

async function begin() {
  const response = await app.inject({
    method: "POST",
    url: `${base}/connect`,
    remoteAddress: `127.0.0.${remote++}`,
    headers: { ...writeHeaders, cookie },
    payload: {},
  });
  assert.equal(response.statusCode, 200, response.body);
  const authorization = new URL(response.json().authorizationUrl);
  const browserCookie =
    response.headers["set-cookie"]!.toString().split(";")[0];
  return {
    state: authorization.searchParams.get("state")!,
    browserCookie,
    authorization,
    response,
  };
}
async function connect() {
  const pending = await begin();
  const callback = await app.inject({
    method: "GET",
    remoteAddress: `127.0.0.${remote++}`,
    url: `${base}/callback?code=fixture-code&state=${pending.state}`,
    headers: { cookie: pending.browserCookie },
  });
  assert.equal(
    callback.headers.location,
    `${origin}/integrations/threads/result?outcome=connected`,
  );
  return pending;
}
async function posts(payload: unknown) {
  return app.inject({
    method: "POST",
    url: `${base}/posts`,
    remoteAddress: `127.0.0.${remote++}`,
    headers: { ...writeHeaders, cookie },
    payload: payload as object,
  });
}
function signed(
  userId = "9988776655",
  secret = appSecret,
  algorithm = "HMAC-SHA256",
) {
  const payload = Buffer.from(
    JSON.stringify({
      algorithm,
      user_id: userId,
      issued_at: Math.floor(Date.now() / 1000),
    }),
  ).toString("base64url");
  return `${createHmac("sha256", secret).update(payload).digest("base64url")}.${payload}`;
}

test("Threads requires HTTPS and complete private configuration only when enabled", () => {
  assert.throws(
    () =>
      readConfig({ ...environment, PUBLIC_APP_URL: "http://localhost:3000" }),
    /HTTPS/,
  );
  assert.throws(
    () => readConfig({ ...environment, THREADS_TOKEN_ENCRYPTION_KEY: "bad" }),
    /32-byte/,
  );
  assert.equal(readConfig({ THREADS_ENABLED: "0" }).threads.enabled, false);
});
test("official long-lived exchange explicitly supplies the short token as access_token on the canonical host", async () => {
  const requests: URL[] = [];
  const shortToken = randomBytes(32).toString("base64url");
  const client = new ThreadsApi(
    readConfig(environment).threads,
    async (input, init) => {
      const url = new URL(String(input));
      requests.push(url);
      if (url.pathname === "/oauth/access_token" && init?.method === "POST")
        return json({ access_token: shortToken });
      if (
        url.pathname === "/access_token" &&
        url.searchParams.get("access_token") === shortToken &&
        url.searchParams.get("client_secret") === appSecret &&
        url.searchParams.get("grant_type") === "th_exchange_token"
      )
        return json({ access_token: accessToken, expires_in: 5184000 });
      return json(
        { error: { code: 100, message: "Missing access_token" } },
        400,
      );
    },
  );
  assert.equal(
    (await client.exchange("single-use-code", `${origin}${base}/callback`))
      .access_token,
    accessToken,
  );
  assert(requests.every((url) => url.origin === "https://graph.threads.com"));
});
test("owner authentication and CSRF remain mandatory outside narrow signed Meta callbacks", async () => {
  assert.equal(
    (await app.inject({ method: "GET", url: base })).statusCode,
    401,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: `${base}/connect`,
        headers: writeHeaders,
        payload: {},
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: `${base}/disconnect`,
        headers: { cookie },
        payload: {},
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: `${base}/data-deletion`,
        payload: { signed_request: signed("9988776655", "wrong") },
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: `${base}/data-deletion`,
        payload: { signed_request: signed("9988776655", appSecret, "none") },
      })
    ).statusCode,
    403,
  );
});
test("OAuth uses hashed state, Lax HttpOnly callback cookie and server-side exchange, with no token in frontend", async () => {
  const pending = await connect();
  assert.match(pending.response.headers["set-cookie"]!.toString(), /HttpOnly/);
  assert.match(pending.response.headers["set-cookie"]!.toString(), /Secure/);
  assert.match(
    pending.response.headers["set-cookie"]!.toString(),
    /SameSite=Lax/,
  );
  assert.equal(
    pending.authorization.searchParams.get("redirect_uri"),
    `${origin}${base}/callback`,
  );
  assert.equal(
    pending.authorization.searchParams.get("scope"),
    "threads_basic,threads_keyword_search",
  );
  assert.equal(pending.authorization.origin, "https://www.threads.com");
  assert(!pending.authorization.href.includes(appSecret));
  assert.equal(await setup.database.threadsOAuthState.count(), 0);
  const stored = await setup.database.threadsAccount.findUniqueOrThrow({
    where: { userId: ownerId },
  });
  assert.notEqual(stored.encryptedToken, accessToken);
  assert.equal(decryptToken(stored.encryptedToken!, key, ownerId), accessToken);
  const response = await app.inject({
    method: "GET",
    url: base,
    headers: { cookie },
  });
  assert.equal(response.json().connected, true);
  assert.equal(response.json().publicSearchApproval, "NOT_VERIFIED");
  const disabledService = new ThreadsService(
    setup.database,
    readConfig({ ...environment, THREADS_ENABLED: "0" }),
  );
  assert.equal((await disabledService.status(ownerId)).connected, false);
  assert.equal(
    (await disabledService.status(ownerId)).reconnectRequired,
    false,
  );
  assert(!response.body.includes(accessToken));
  assert(!response.body.includes(stored.encryptedToken!));
  const exchange = calls.find((call) => call.init.method === "POST")!;
  assert.equal(exchange.url.search, "");
  assert.equal(
    new URLSearchParams(exchange.init.body as string).get("client_secret"),
    appSecret,
  );
  const debug = calls.find((call) => call.url.pathname === "/debug_token")!;
  assert.equal(debug.url.searchParams.get("access_token"), "app-token-fixture");
  assert.equal(debug.url.searchParams.get("input_token"), accessToken);
  assert(
    calls.some(
      (call) =>
        call.url.searchParams.get("grant_type") === "client_credentials",
    ),
  );
});
test("publishing OAuth adds its separate scope and read reconnection preserves a granted publish scope", async () => {
  const started = await app.inject({
    method: "POST",
    url: `${base}/connect`,
    remoteAddress: `127.0.0.${remote++}`,
    headers: { ...writeHeaders, cookie },
    payload: { publishing: true },
  });
  assert.equal(started.statusCode, 200);
  assert.equal(
    new URL(started.json().authorizationUrl).searchParams.get("scope"),
    "threads_basic,threads_keyword_search,threads_content_publish",
  );
  scopes = [
    "threads_basic",
    "threads_keyword_search",
    "threads_content_publish",
  ];
  await connect();
  const pending = await begin();
  assert.equal(
    pending.authorization.searchParams.get("scope"),
    "threads_basic,threads_keyword_search,threads_content_publish",
  );
});

test("state without matching browser cookie, expired state and replay do not redeem authorization codes", async () => {
  const pending = await begin();
  assert.equal(
    (await setup.database.threadsOAuthState.findFirstOrThrow()).stateHash,
    tokenHash(pending.state),
  );
  let response = await app.inject({
    method: "GET",
    url: `${base}/callback?code=stolen&state=${pending.state}`,
  });
  assert.match(
    response.headers.location!,
    /outcome=error&reason=COOKIE_MISSING$/,
  );
  assert.equal(calls.length, 0);
  response = await app.inject({
    method: "GET",
    url: `${base}/callback?code=fixture&state=${pending.state}`,
    headers: { cookie: pending.browserCookie },
  });
  assert.match(response.headers.location!, /outcome=connected$/);
  const previousCalls = calls.length;
  response = await app.inject({
    method: "GET",
    url: `${base}/callback?code=fixture&state=${pending.state}`,
    headers: { cookie: pending.browserCookie },
  });
  assert.match(
    response.headers.location!,
    /outcome=error&reason=STATE_INVALID$/,
  );
  assert.equal(calls.length, previousCalls);
  const expired = await begin();
  await setup.database.threadsOAuthState.updateMany({
    data: { expiresAt: new Date(0) },
  });
  response = await app.inject({
    method: "GET",
    url: `${base}/callback?code=fixture&state=${expired.state}`,
    headers: { cookie: expired.browserCookie },
  });
  assert.match(
    response.headers.location!,
    /outcome=error&reason=STATE_INVALID$/,
  );
  assert.equal(calls.length, previousCalls);
});
test("OAuth cancellation consumes state without exchange, app mismatch cannot persist tokens", async () => {
  const pending = await begin();
  const response = await app.inject({
    method: "GET",
    url: `${base}/callback?error=access_denied&state=${pending.state}`,
    headers: { cookie: pending.browserCookie },
  });
  assert.match(response.headers.location!, /outcome=cancelled$/);
  assert.equal(calls.length, 0);
  debugAppId = "0000000000";
  const next = await begin();
  const failed = await app.inject({
    method: "GET",
    url: `${base}/callback?code=fixture&state=${next.state}`,
    headers: { cookie: next.browserCookie },
  });
  assert.match(
    failed.headers.location!,
    /outcome=error&reason=APP_ID_MISMATCH$/,
  );
  assert.equal(
    (
      await setup.database.threadsAccount.findUniqueOrThrow({
        where: { userId: ownerId },
      })
    ).encryptedToken,
    null,
  );
});
test("failed and cancelled reconnection preserve the existing token, account and read access", async () => {
  await connect();
  const previous = await setup.database.threadsAccount.findUniqueOrThrow({
    where: { userId: ownerId },
  });
  const scenarios = [
    { failure: undefined, cancelled: true, outcome: "outcome=cancelled" },
    {
      failure: { path: "/access_token", method: "GET" },
      cancelled: false,
      outcome: "reason=TOKEN_EXTENSION_FAILED",
    },
    {
      failure: { path: "/debug_token", method: "GET" },
      cancelled: false,
      outcome: "reason=TOKEN_DEBUG_FAILED",
    },
  ];
  for (const scenario of scenarios) {
    const pending = await begin();
    assert.equal((await service.status(ownerId)).connected, true);
    upstreamFailure = scenario.failure;
    const response = await app.inject({
      method: "GET",
      remoteAddress: `127.0.0.${remote++}`,
      url: `${base}/callback?${scenario.cancelled ? "error=access_denied" : "code=fixture"}&state=${pending.state}`,
      headers: { cookie: pending.browserCookie },
    });
    assert(response.headers.location?.endsWith(scenario.outcome));
    const current = await setup.database.threadsAccount.findUniqueOrThrow({
      where: { userId: ownerId },
    });
    for (const field of [
      "encryptedToken",
      "threadsUserId",
      "username",
      "grantedScopes",
      "reconnectRequired",
    ] as const)
      assert.equal(current[field], previous[field]);
    assert.equal(current.expiresAt?.getTime(), previous.expiresAt?.getTime());
    assert.equal((await service.status(ownerId)).connected, true);
    upstreamFailure = undefined;
    assert.equal((await posts({ mode: "OWN_POSTS" })).statusCode, 200);
  }
});

test("OAuth requires the originating Nix session to remain valid and connections are scoped to their owner", async () => {
  const sessionToken = newSessionToken();
  const session = await setup.database.session.create({
    data: {
      tokenHash: tokenHash(sessionToken),
      userId: ownerId,
      expiresAt: new Date(Date.now() + 600000),
    },
  });
  const pending = await service.begin(ownerId, session.tokenHash);
  await setup.database.session.delete({ where: { id: session.id } });
  const failed = await app.inject({
    method: "GET",
    url: `${base}/callback?code=fixture&state=${new URL(pending.authorizationUrl).searchParams.get("state")}`,
    headers: { cookie: `nix_threads_oauth=${pending.browser}` },
  });
  assert.match(
    failed.headers.location!,
    /outcome=error&reason=SESSION_EXPIRED$/,
  );
  assert.equal(calls.length, 0);
  await connect();
  const other = await setup.database.user.create({
    data: {
      email: `${randomBytes(8).toString("hex")}@example.test`,
      name: "Other owner",
      passwordHash: "not-a-login-fixture",
    },
  });
  assert.equal((await service.status(other.id)).connected, false);
  await assert.rejects(
    service.posts(other.id, { mode: "OWN_POSTS" }),
    /Hubungkan ulang/,
  );
  await service.disconnect(other.id);
  assert.equal((await service.status(ownerId)).connected, true);
});
test("disconnect during OAuth verification prevents in-flight callback from recreating account", async () => {
  const pending = await begin();
  onProfile = () => service.disconnect(ownerId);
  const failed = await app.inject({
    method: "GET",
    url: `${base}/callback?code=fixture&state=${pending.state}`,
    headers: { cookie: pending.browserCookie },
  });
  assert.match(
    failed.headers.location!,
    /outcome=error&reason=CONNECTION_CANCELLED$/,
  );
  assert.equal(await setup.database.threadsAccount.count(), 0);
});
test("Meta deletion during first-time OAuth verification cannot be undone by the pending callback", async () => {
  const pending = await begin();
  onProfile = async () => {
    await service.deleteByThreadsUser("9988776655");
  };
  const failed = await app.inject({
    method: "GET",
    url: `${base}/callback?code=fixture&state=${pending.state}`,
    headers: { cookie: pending.browserCookie },
  });
  assert.match(
    failed.headers.location!,
    /outcome=error&reason=CONNECTION_CANCELLED$/,
  );
  assert.equal(
    (
      await setup.database.threadsAccount.findUniqueOrThrow({
        where: { userId: ownerId },
      })
    ).encryptedToken,
    null,
  );
});
test("read-only search preserves sources, uses pinned host/cursor and never persists leads or search text", async () => {
  await connect();
  postResponse = {
    data: [
      {
        id: "123",
        username: "prospect",
        text: "Butuh website",
        permalink: "https://www.threads.com/@prospect/post/example",
      },
      { id: "124", permalink: "javascript:alert(1)" },
    ],
    paging: {
      next: "https://evil.invalid/?token=secret",
      cursors: { after: "opaque-cursor" },
    },
  };
  const response = await posts({ mode: "KEYWORD", query: "butuh website" });
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(
    response.json().posts[0].permalink,
    "https://www.threads.com/@prospect/post/example",
  );
  assert.equal(response.json().posts[1].permalink, null);
  assert.equal(response.json().after, "opaque-cursor");
  assert(!response.body.includes("evil.invalid"));
  assert(!response.body.includes(accessToken));
  assert.match(response.json().notice, /belum diverifikasi/);
  const second = await posts({
    mode: "KEYWORD",
    query: "butuh website",
    after: response.json().after,
  });
  assert.equal(second.statusCode, 200);
  assert.equal(calls.at(-1)!.url.pathname, "/keyword_search");
  assert.equal(calls.at(-1)!.url.searchParams.get("after"), "opaque-cursor");
  assert.equal(calls.at(-1)!.url.searchParams.get("search_type"), "RECENT");
  assert.equal(await setup.database.lead.count(), 0);
  assert.equal(await setup.database.task.count(), 0);
  assert.equal(
    (await posts({ mode: "KEYWORD", query: " ", url: "https://evil.invalid" }))
      .statusCode,
    400,
  );
});
test("keyword scope denial does not prevent reading own posts and never claims Advanced Access", async () => {
  scopes = ["threads_basic"];
  await connect();
  assert.equal(
    (await posts({ mode: "KEYWORD", query: "website" })).statusCode,
    409,
  );
  const own = await posts({ mode: "OWN_POSTS" });
  assert.equal(own.statusCode, 200);
  assert.match(own.json().notice, /akun yang terhubung/);
});
test("rate limits, revoked tokens and malformed upstream errors are sanitized without automatic retries", async () => {
  await connect();
  postResponse = { error: { code: 4, message: accessToken } };
  postStatus = 429;
  const count = calls.length;
  let response = await posts({ mode: "OWN_POSTS" });
  assert.equal(response.statusCode, 429);
  assert(!response.body.includes(accessToken));
  assert.equal(calls.length, count + 1);
  postResponse = { unexpected: accessToken };
  postStatus = 200;
  response = await posts({ mode: "OWN_POSTS" });
  assert.equal(response.statusCode, 502);
  assert(!response.body.includes(accessToken));
  postResponse = { error: { code: 190, message: accessToken } };
  postStatus = 401;
  response = await posts({ mode: "OWN_POSTS" });
  assert.equal(response.statusCode, 409);
  const status = await app.inject({
    method: "GET",
    url: base,
    headers: { cookie },
  });
  assert.equal(status.json().reconnectRequired, true);
});
test("refresh is single-flight, respects the minimum token age and retains encrypted storage", async () => {
  await connect();
  await setup.database.threadsAccount.updateMany({
    data: {
      tokenIssuedAt: new Date(Date.now() - 2 * 86400000),
      expiresAt: new Date(Date.now() + 86400000),
    },
  });
  const responses = await Promise.all([
    posts({ mode: "OWN_POSTS" }),
    posts({ mode: "OWN_POSTS" }),
  ]);
  assert(responses.every((response) => response.statusCode === 200));
  assert.equal(refreshCalls, 1);
  const account = await setup.database.threadsAccount.findUniqueOrThrow({
    where: { userId: ownerId },
  });
  assert.equal(
    decryptToken(account.encryptedToken!, key, ownerId),
    accessToken + "-refreshed",
  );
  assert(account.expiresAt!.getTime() > Date.now() + 50 * 86400000);
  await setup.database.threadsAccount.updateMany({
    data: { expiresAt: new Date(Date.now() + 86400000) },
  });
  await posts({ mode: "OWN_POSTS" });
  assert.equal(refreshCalls, 1);
});
test("signed Meta deletion works without owner cookies, removes pending state and exposes only anonymous receipt", async () => {
  await connect();
  await begin();
  const response = await app.inject({
    method: "POST",
    url: `${base}/data-deletion`,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams({ signed_request: signed() }).toString(),
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(await setup.database.threadsAccount.count(), 0);
  assert.equal(await setup.database.threadsOAuthState.count(), 0);
  const status = await app.inject({
    method: "GET",
    url:
      new URL(response.json().url).pathname +
      new URL(response.json().url).search,
  });
  assert.equal(status.json().status, "COMPLETED");
  assert(!status.body.includes("9988776655"));
  assert.equal(
    (
      await app.inject({
        method: "GET",
        url: `${base}/deletion-status?code=${newSessionToken()}`,
      })
    ).statusCode,
    404,
  );
  const invalid = await app.inject({
    method: "POST",
    url: `${base}/deauthorize`,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: "signed_request=a&signed_request=b",
  });
  assert.equal(invalid.statusCode, 400);
});
test("AES-GCM rejects tampering, wrong owners/keys and unsafe source URLs", () => {
  const encrypted = encryptToken(accessToken, key, ownerId);
  assert.throws(() => decryptToken(encrypted, key, "another-owner"));
  assert.throws(() =>
    decryptToken(encrypted, randomBytes(32).toString("hex"), ownerId),
  );
  const parts = encrypted.split(".");
  parts[2] = Buffer.alloc(16).toString("base64url");
  assert.throws(() => decryptToken(parts.join("."), key, ownerId));
  for (const value of [
    "http://threads.net/post",
    "https://threads.com.evil.invalid/post",
    "https://user:pass@threads.net/post",
    "javascript:alert(1)",
  ])
    assert.equal(safeThreadsPermalink(value), null);
});
test("OAuth identifies each failed Meta stage without reflecting response messages or credentials", async () => {
  for (const [apiPath, method, reason] of [
    ["/oauth/access_token", "POST", "CODE_EXCHANGE_FAILED"],
    ["/access_token", "GET", "TOKEN_EXTENSION_FAILED"],
    ["/oauth/access_token", "GET", "APP_TOKEN_FAILED"],
    ["/debug_token", "GET", "TOKEN_DEBUG_FAILED"],
    ["/me", "GET", "PROFILE_READ_FAILED"],
  ]) {
    upstreamFailure = { path: apiPath, method };
    const pending = await begin();
    const response = await app.inject({
      method: "GET",
      remoteAddress: `127.0.0.${remote++}`,
      url: `${base}/callback?code=private-authorization-code&state=${pending.state}`,
      headers: { cookie: pending.browserCookie },
    });
    assert.equal(
      new URL(response.headers.location!).searchParams.get("reason"),
      reason,
    );
    for (const secret of [
      appSecret,
      accessToken,
      "private-authorization-code",
      pending.state,
    ])
      assert(!response.headers.location!.includes(secret));
  }
});
test("app-authenticated debug accepts the actual Threads response without app_id and preserves all token checks", async () => {
  const data = {
    type: "USER",
    is_valid: true,
    user_id: "9988776655",
    scopes: ["threads_basic", "threads_keyword_search"],
    expires_at: Math.floor(Date.now() / 1000) + 5184000,
    data_access_expires_at: 0,
  };
  for (const [patch, profileId, expected] of [
    [{}, "9988776655", undefined],
    [{ app_id: appId }, "9988776655", undefined],
    [{ app_id: "1111111111" }, "9988776655", "APP_ID_MISMATCH"],
    [{ is_valid: false }, "9988776655", "TOKEN_INVALID"],
    [{ type: "APP" }, "9988776655", "TOKEN_INVALID"],
    [{ scopes: [] }, "9988776655", "BASIC_SCOPE_MISSING"],
    [{ expires_at: 1 }, "9988776655", "TOKEN_INVALID"],
    [{ data_access_expires_at: 1 }, "9988776655", "TOKEN_INVALID"],
    [{}, "1111111111", "ACCOUNT_ID_MISMATCH"],
  ] as const) {
    const requested: URL[] = [];
    const api = new ThreadsApi(
      readConfig(environment).threads,
      async (input) => {
        const url = new URL(String(input));
        requested.push(url);
        if (url.pathname === "/oauth/access_token") {
          assert.equal(url.searchParams.get("client_id"), appId);
          assert.equal(url.searchParams.get("client_secret"), appSecret);
          return json({ access_token: "configured-app-token" });
        }
        if (url.pathname === "/debug_token") {
          assert.equal(
            url.searchParams.get("access_token"),
            "configured-app-token",
          );
          assert.equal(url.searchParams.get("input_token"), accessToken);
          return json({ data: { ...data, ...patch } });
        }
        return json({ id: profileId, username: "verified_tester" });
      },
    );
    if (expected)
      await assert.rejects(
        api.inspect(accessToken),
        (error: unknown) =>
          error instanceof ThreadsOAuthError && error.reason === expected,
      );
    else assert.equal((await api.inspect(accessToken)).profile.id, profileId);
    assert.equal(
      requested.filter((url) => url.pathname === "/debug_token").length,
      1,
    );
  }
});
test("denied viewing app or app credentials never fall back to self-authenticated token inspection", async () => {
  for (const rejectedStage of ["/oauth/access_token", "/debug_token"]) {
    const requested: URL[] = [];
    const api = new ThreadsApi(
      readConfig(environment).threads,
      async (input) => {
        const url = new URL(String(input));
        requested.push(url);
        if (url.pathname === rejectedStage)
          return json(
            { error: { code: 100, message: `${appSecret} ${accessToken}` } },
            400,
          );
        return json({ access_token: "configured-app-token" });
      },
    );
    await assert.rejects(api.inspect(accessToken), (error: unknown) => {
      assert(error instanceof ThreadsOAuthError);
      assert.equal(
        error.reason,
        rejectedStage === "/oauth/access_token"
          ? "APP_TOKEN_FAILED"
          : "TOKEN_DEBUG_FAILED",
      );
      assert(!JSON.stringify(error).includes(appSecret));
      assert(!JSON.stringify(error).includes(accessToken));
      return true;
    });
    assert(!requested.some((url) => url.pathname === "/me"));
    assert(
      !requested.some(
        (url) => url.searchParams.get("access_token") === accessToken,
      ),
    );
  }
});
test("network failures cannot expose credential-bearing Graph URLs after query-token authentication", async () => {
  const client = new ThreadsApi(
    readConfig(environment).threads,
    async (input, init) => {
      assert.equal(init?.redirect, "error");
      if (init?.method === "POST") return json({ access_token: accessToken });
      throw new Error(`Network failed at ${String(input)}`);
    },
  );
  await assert.rejects(
    client.exchange("single-use-code", `${origin}${base}/callback`),
    (error) => {
      assert(error instanceof ThreadsOAuthError);
      assert.equal(error.reason, "TOKEN_EXTENSION_FAILED");
      const output = error.message + JSON.stringify(error);
      assert(!output.includes(accessToken));
      assert(!output.includes(appSecret));
      assert(!output.includes("https://graph.threads.com"));
      return true;
    },
  );
});
test("OAuth diagnostic preserves only fixed reason and numeric Meta codes, never arbitrary error fields", async () => {
  assert.deepEqual(
    safeMetaDiagnostic({
      httpStatus: 400,
      metaCode: 100,
      metaSubcode: 123,
      message: appSecret,
      token: accessToken,
    }),
    { httpStatus: 400, metaCode: 100, metaSubcode: 123 },
  );
  assert.deepEqual(
    safeMetaDiagnostic({
      httpStatus: 999,
      metaCode: appSecret,
      metaSubcode: Number.MAX_SAFE_INTEGER,
    }),
    {},
  );
  await assert.rejects(
    oauthStep("CODE_EXCHANGE_FAILED", async () => {
      throw new ThreadsApiError("UPSTREAM", { httpStatus: 400, metaCode: 100 });
    }),
    (error) => {
      assert(error instanceof ThreadsOAuthError);
      assert.equal(error.reason, "CODE_EXCHANGE_FAILED");
      assert.deepEqual(error.diagnostic, { httpStatus: 400, metaCode: 100 });
      assert(!JSON.stringify(error).includes(accessToken));
      return true;
    },
  );
});
test("setup backs up env, preserves unrelated configuration/key, and rejects insecure origins", async () => {
  await mkdir(".local", { recursive: true });
  const directory = await mkdtemp(path.resolve(".local", "threads-env-"));
  const existing = `PUBLIC_APP_URL=${origin}\nOPENCLAW_GATEWAY_TOKEN=fixture-keep\n`;
  await writeFile(path.join(directory, ".env"), existing);
  await saveThreadsEnvironment(directory, appId, appSecret);
  const first = parseEnv(await readFile(path.join(directory, ".env"), "utf8"));
  await saveThreadsEnvironment(directory, appId, appSecret);
  const second = parseEnv(await readFile(path.join(directory, ".env"), "utf8"));
  assert.equal(
    first.THREADS_TOKEN_ENCRYPTION_KEY,
    second.THREADS_TOKEN_ENCRYPTION_KEY,
  );
  assert.equal(second.OPENCLAW_GATEWAY_TOKEN, "fixture-keep");
  const backups = await readdir(path.join(directory, "data/config-backups"));
  assert.equal(backups.length, 2);
  assert.equal(
    await readFile(
      path.join(directory, "data/config-backups", backups.sort()[0]),
      "utf8",
    ),
    existing,
  );
  await writeFile(
    path.join(directory, ".env"),
    "PUBLIC_APP_URL=http://localhost:3000\n",
  );
  await assert.rejects(
    saveThreadsEnvironment(directory, appId, appSecret),
    /HTTPS/,
  );
});
