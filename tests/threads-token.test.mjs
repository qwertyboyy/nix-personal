import { before, beforeEach, after, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { fixture } from "./fixtures.ts";
import { packageThreadsToken } from "../scripts/package-threads-token.mjs";
import {
  encryptToken,
  decryptToken,
} from "../apps/backend/src/threads/crypto.ts";
import {
  saveDashboardToken,
  verifyDashboardToken,
  tokenConnectionSummary,
  diagnoseDashboardToken,
} from "../scripts/connect-threads-token.mjs";

let setup;
let ownerId;
let client;
let backupCount;
const token = randomBytes(48).toString("base64url");
const config = {
  enabled: true,
  appId: "1234567890",
  appSecret: randomBytes(32).toString("hex"),
  encryptionKey: randomBytes(32).toString("hex"),
};
const verified = () => ({
  profile: { id: "9988776655", username: "token_tester" },
  scopes: ["threads_basic", "threads_keyword_search"],
  expiresAt: new Date(Date.now() + 60 * 86400000),
});

before(async () => {
  setup = await fixture("threads-token");
  ownerId = (
    await setup.database.user.findUniqueOrThrow({
      where: { email: setup.email },
    })
  ).id;
});
beforeEach(async () => {
  await setup.database.threadsAccount.deleteMany();
  await setup.database.threadsDeletionReceipt.deleteMany();
  backupCount = 0;
  client = {
    inspect: async () => verified(),
    posts: async () => ({ posts: [] }),
  };
});
after(async () => {
  await setup?.database.$disconnect();
});
const connect = () =>
  saveDashboardToken({
    database: setup.database,
    client,
    config,
    encryptToken,
    userId: ownerId,
    token,
    backup: async () => {
      backupCount++;
    },
  });

test("dashboard token is verified, account posts are readable and encrypted connection replaces pending OAuth atomically", async () => {
  await setup.database.threadsAccount.create({
    data: { userId: ownerId, generation: "old" },
  });
  await setup.database.threadsOAuthState.create({
    data: {
      stateHash: "old-state",
      userId: ownerId,
      generation: "old",
      sessionHash: "old-session",
      browserHash: "old-browser",
      expiresAt: new Date(Date.now() + 600000),
    },
  });
  let inspected = false,
    read = false;
  client.inspect = async (received) => {
    assert.equal(received, token);
    inspected = true;
    return verified();
  };
  client.posts = async (received, input) => {
    assert(inspected);
    assert.equal(received, token);
    assert.equal(input.mode, "OWN_POSTS");
    read = true;
    return { posts: [{ id: "one" }] };
  };
  const result = await connect();
  assert(read);
  assert.equal(backupCount, 1);
  const stored = await setup.database.threadsAccount.findUniqueOrThrow({
    where: { userId: ownerId },
  });
  assert.notEqual(stored.generation, "old");
  assert.equal(
    decryptToken(stored.encryptedToken, config.encryptionKey, ownerId),
    token,
  );
  assert.equal(await setup.database.threadsOAuthState.count(), 0);
  assert.equal(await setup.database.user.count(), 1);
  const summary = JSON.stringify(tokenConnectionSummary(result, true));
  assert(summary.includes("THREADS_TOKEN_CONNECTED"));
  assert(summary.includes("NOT_VERIFIED"));
  assert(!summary.includes(token));
  assert(!summary.includes(config.appSecret));
  assert(!summary.includes(stored.encryptedToken));
});
test("failed verification, denied account reads and short-lived tokens never reach backup or database writes", async () => {
  client.inspect = async () => {
    throw new Error("Rejected token fixture");
  };
  await assert.rejects(connect(), /Rejected token/);
  client.inspect = async () => verified();
  client.posts = async () => {
    throw new Error("Permission denied fixture");
  };
  await assert.rejects(connect(), /Permission denied/);
  client.inspect = async () => ({
    ...verified(),
    expiresAt: new Date(Date.now() + 3600000),
  });
  await assert.rejects(connect(), /GENERATE_FRESH_LONG_LIVED_TOKEN/);
  assert.equal(backupCount, 0);
  assert.equal(await setup.database.threadsAccount.count(), 0);
});
test("backup failure preserves existing connection", async () => {
  await setup.database.threadsAccount.create({
    data: { userId: ownerId, generation: "preserve" },
  });
  await assert.rejects(
    saveDashboardToken({
      database: setup.database,
      client,
      config,
      encryptToken,
      userId: ownerId,
      token,
      backup: async () => {
        throw new Error("Backup failed");
      },
    }),
    /Backup failed/,
  );
  assert.equal(
    (
      await setup.database.threadsAccount.findUniqueOrThrow({
        where: { userId: ownerId },
      })
    ).generation,
    "preserve",
  );
});
test("concurrent disconnect and signed Meta deletion cannot be undone by token import", async () => {
  await setup.database.threadsAccount.create({
    data: { userId: ownerId, generation: "prior" },
  });
  client.posts = async () => {
    await setup.database.threadsAccount.deleteMany({
      where: { userId: ownerId },
    });
    return { posts: [] };
  };
  await assert.rejects(connect(), /CONNECTION_CHANGED_RETRY/);
  client.posts = async () => {
    await setup.database.threadsDeletionReceipt.create({
      data: {
        codeHash: "fixture-delete",
        subjectHash: createHmac("sha256", config.appSecret)
          .update("nix:threads:deletion:9988776655")
          .digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    return { posts: [] };
  };
  await assert.rejects(connect(), /ACCESS_REVOKED_DURING_CHECK/);
  assert.equal(await setup.database.threadsAccount.count(), 0);
});
test("check-only validates token without saving a connection", async () => {
  const result = await verifyDashboardToken(client, token);
  assert.equal(
    tokenConnectionSummary(result, false).status,
    "THREADS_TOKEN_VERIFIED",
  );
  assert.equal(await setup.database.threadsAccount.count(), 0);
  await assert.rejects(
    verifyDashboardToken(client, "two tokens"),
    /INVALID_TOKEN_INPUT/,
  );
});
test("diagnosis reveals missing debug fields without exposing values, unknown keys or credentials", async () => {
  const userId = "5566778899";
  const username = "private_profile_name";
  const debug = {
    data: {
      is_valid: true,
      user_id: userId,
      expires_at: Math.floor(Date.now() / 1000) + 3600000,
      scopes: ["threads_basic", token],
      application: config.appSecret,
      type: config.appSecret,
      [token]: config.encryptionKey,
    },
    [config.appSecret]: token,
  };
  const requests = [];
  const result = await diagnoseDashboardToken(
    config,
    token,
    async (input, init) => {
      const url = new URL(String(input));
      requests.push(url);
      assert.equal(url.origin, "https://graph.threads.com");
      assert.equal(init.method, "GET");
      assert.equal(init.redirect, "error");
      if (url.pathname === "/oauth/access_token")
        return Response.json({
          access_token: `TH|${config.appId}|${config.appSecret}`,
        });
      if (url.pathname === "/me")
        return Response.json({ id: userId, username });
      return Response.json(debug);
    },
  );
  assert.equal(requests.length, 4);
  assert.equal(result.userTokenDebug.dataFieldTypes.app_id, "missing");
  assert.equal(result.userTokenDebug.tokenValid, true);
  assert.equal(result.userTokenDebug.tokenType, "OTHER");
  assert.equal(result.userTokenDebug.basicScopeGranted, true);
  assert.equal(result.profileRead.debugUserMatchesProfileIfReturned, true);
  assert.equal(result.appCredentialRequest.accessTokenReturned, true);
  assert.equal(result.appAuthenticatedDebug.httpStatus, 200);
  const output = JSON.stringify(result);
  for (const value of [
    token,
    config.appId,
    config.appSecret,
    config.encryptionKey,
    userId,
    username,
  ])
    assert(!output.includes(value));
  assert.equal(await setup.database.threadsAccount.count(), 0);
});
test("diagnosis preserves numeric API errors and skips app debug when credentials are denied", async () => {
  const result = await diagnoseDashboardToken(config, token, async (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/debug_token")
      return Response.json({ data: { is_valid: false } });
    if (url.pathname === "/me")
      return Response.json(
        { error: { code: 190, message: token } },
        { status: 401 },
      );
    return Response.json(
      { error: { code: 200, error_subcode: 123, message: config.appSecret } },
      { status: 400 },
    );
  });
  assert.equal(result.userTokenDebug.tokenValid, false);
  assert.equal(result.profileRead.metaCode, 190);
  assert.equal(result.appCredentialRequest.metaCode, 200);
  assert.equal(result.appCredentialRequest.metaSubcode, 123);
  assert.equal(result.appAuthenticatedDebug.skipped, true);
  assert(!JSON.stringify(result).includes(token));
  assert(!JSON.stringify(result).includes(config.appSecret));
});
test("diagnosis sanitizes URL-bearing transport failures and bounds response size", async () => {
  const failed = await diagnoseDashboardToken(config, token, async (input) => {
    throw new Error(String(input));
  });
  assert.equal(failed.userTokenDebug.transportOrResponseFailed, true);
  assert.equal(failed.profileRead.transportOrResponseFailed, true);
  assert(!JSON.stringify(failed).includes(token));
  assert(!JSON.stringify(failed).includes(config.appSecret));
  const oversized = await diagnoseDashboardToken(config, token, async () =>
    Response.json(
      {},
      { headers: { "content-length": String(3 * 1024 * 1024) } },
    ),
  );
  assert.equal(oversized.userTokenDebug.httpStatus, 200);
  assert.equal(oversized.userTokenDebug.transportOrResponseFailed, true);
  assert.equal(oversized.appAuthenticatedDebug.skipped, true);
});
test("a Threads account cannot be reassigned across Nix owners and failed save rolls back", async () => {
  await connect();
  const other = await setup.database.user.create({
    data: {
      email: "other-token-owner@example.test",
      name: "Other owner",
      passwordHash: "not-a-login-fixture",
    },
  });
  try {
    await assert.rejects(
      saveDashboardToken({
        database: setup.database,
        client,
        config,
        encryptToken,
        userId: other.id,
        token,
        backup: async () => {
          backupCount++;
        },
      }),
      /SAVE_FAILED_OR_ACCOUNT_ALREADY_CONNECTED/,
    );
    assert.equal(
      (
        await setup.database.threadsAccount.findUniqueOrThrow({
          where: { userId: ownerId },
        })
      ).username,
      "token_tester",
    );
    assert.equal(
      await setup.database.threadsAccount.findUnique({
        where: { userId: other.id },
      }),
      null,
    );
  } finally {
    await setup.database.user.delete({ where: { id: other.id } });
  }
});
test("token tool can be loaded outside the checkout without module-relative Nix dependencies", async () => {
  await mkdir(".local", { recursive: true });
  const directory = await mkdtemp(
    path.resolve(".local", "portable-token-tool-"),
  );
  const target = path.join(directory, "nix-threads-token.mjs");
  await packageThreadsToken(process.cwd(), directory);
  const imported = await import(pathToFileURL(target).href);
  assert.equal(typeof imported.main, "function");
  const checked = await imported.verifyDashboardToken(client, token);
  assert.equal(checked.profile.username, "token_tester");
  const bundledClient = imported.createTokenToolClient(
    config,
    async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/oauth/access_token")
        return Response.json({ access_token: "bundled-app-token" });
      if (url.pathname === "/debug_token") {
        assert.equal(url.searchParams.get("access_token"), "bundled-app-token");
        return Response.json({
          data: {
            type: "USER",
            is_valid: true,
            user_id: "9988776655",
            scopes: ["threads_basic"],
            expires_at: Math.floor(Date.now() / 1000) + 5184000,
          },
        });
      }
      return Response.json({ id: "9988776655", username: "bundled_tester" });
    },
  );
  assert.equal(
    (await bundledClient.inspect(token)).profile.username,
    "bundled_tester",
  );
  const oldRelease = path.join(directory, "old-release");
  await mkdir(oldRelease);
  await writeFile(
    path.join(oldRelease, "package.json"),
    JSON.stringify({ name: "nix-workspace" }),
  );
  const output = execFileSync(
    process.execPath,
    ["--import", "tsx", target, "--self-check"],
    {
      cwd: oldRelease,
      encoding: "utf8",
      env: {
        ...process.env,
        THREADS_ENABLED: "1",
        THREADS_APP_ID: config.appId,
        THREADS_APP_SECRET: config.appSecret,
        THREADS_TOKEN_ENCRYPTION_KEY: config.encryptionKey,
      },
    },
  );
  assert.equal(JSON.parse(output).status, "THREADS_TOKEN_TOOL_READY");
  assert.equal(JSON.parse(output).validator, "APP_AUTHENTICATED_DEBUG");
  assert(!output.includes(config.appSecret));
  assert(!output.includes(config.encryptionKey));
});
