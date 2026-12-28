import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";
import SQLite from "better-sqlite3";
import { fixture } from "./fixtures.ts";
import { createApp } from "../apps/backend/src/app.ts";
import { readConfig } from "../apps/backend/src/config.ts";
import { tokenHash } from "../apps/backend/src/auth.ts";
import { seedEmployees } from "../packages/database/src/seed.ts";

let setup: Awaited<ReturnType<typeof fixture>>;
let app: Awaited<ReturnType<typeof createApp>>;
let sessionCookie: string;
const origin = "http://localhost:3000";
const writeHeaders = { origin, "x-nix-request": "1" };
before(async () => {
  setup = await fixture();
  app = await createApp(
    setup.database,
    readConfig({ NODE_ENV: "test", PUBLIC_APP_URL: origin }),
    false,
  );
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    headers: writeHeaders,
    payload: { email: setup.email, password: setup.secret },
  });
  assert.equal(login.statusCode, 200);
  sessionCookie = login.headers["set-cookie"]!.toString().split(";")[0];
});
after(async () => {
  await app?.close();
  await setup?.database.$disconnect();
});

test("migrations, WAL and foreign keys are applied to an isolated database", async () => {
  assert.equal(await setup.database.agent.count(), 5);
  const rows = await setup.database.$queryRawUnsafe<{ journal_mode: string }[]>(
    "PRAGMA journal_mode",
  );
  assert.equal(rows[0].journal_mode, "wal");
  const keys = await setup.database.$queryRawUnsafe<{ foreign_keys: bigint }[]>(
    "PRAGMA foreign_keys",
  );
  assert.equal(Number(keys[0].foreign_keys), 1);
  assert.equal(await setup.database.task.count(), 0);
});

test("private reads and writes reject anonymous clients", async () => {
  for (const url of ["/api/auth/me", "/api/workspace"])
    assert.equal((await app.inject({ method: "GET", url })).statusCode, 401);
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: "/api/tasks",
        headers: writeHeaders,
        payload: { title: "Unauthorized task" },
      })
    ).statusCode,
    401,
  );
});

test("mutations reject missing or foreign Origin and the missing CSRF header", async () => {
  for (const headers of [
    { cookie: sessionCookie },
    {
      cookie: sessionCookie,
      origin: "https://example.invalid",
      "x-nix-request": "1",
    },
    { cookie: sessionCookie, origin },
  ]) {
    assert.equal(
      (
        await app.inject({
          method: "POST",
          url: "/api/tasks",
          headers,
          payload: { title: "CSRF attempt" },
        })
      ).statusCode,
      403,
    );
  }
  assert.equal(await setup.database.task.count(), 0);
});

test("sessions are opaque, hashed in storage, and private responses do not expose credentials", async () => {
  const token = sessionCookie.split("=")[1];
  const stored = await setup.database.session.findFirstOrThrow();
  assert.equal(stored.tokenHash, tokenHash(token));
  assert.notEqual(stored.tokenHash, token);
  const response = await app.inject({
    method: "GET",
    url: "/api/auth/me",
    headers: { cookie: sessionCookie },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().user.email, setup.email);
  assert.equal(response.body.includes("passwordHash"), false);
  assert.equal(response.body.includes(stored.tokenHash), false);
  assert.equal(response.headers["cache-control"], "no-store");
});

test("wrong password and unknown user have the same public error", async () => {
  const responses = [];
  for (const email of [setup.email, "unknown@example.test"]) {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: writeHeaders,
      payload: { email, password: "incorrect-password" },
    });
    assert.equal(response.statusCode, 401);
    responses.push(response.body);
  }
  assert.equal(responses[0], responses[1]);
});

test("seed is repeatable and preserves existing employee configuration and unknown status", async () => {
  await setup.database.agent.update({
    where: { id: "personal-assistant" },
    data: { description: "Custom owner instructions" },
  });
  await seedEmployees(setup.database);
  assert.equal(await setup.database.agent.count(), 5);
  assert.equal(
    (
      await setup.database.agent.findUniqueOrThrow({
        where: { id: "personal-assistant" },
      })
    ).description,
    "Custom owner instructions",
  );
  const response = await app.inject({
    method: "GET",
    url: "/api/workspace",
    headers: { cookie: sessionCookie },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().integration.status, "NOT_CONFIGURED");
  assert(
    response
      .json()
      .employees.every(
        (employee: { status: string }) => employee.status === "UNKNOWN",
      ),
  );
});

test("invalid tasks cannot write operational or audit records", async () => {
  const before = await setup.database.activityLog.count();
  for (const payload of [
    { title: "x" },
    { title: "Invalid employee", assignedAgentId: "missing" },
    { title: "Forged state", status: "IN_PROGRESS" },
    { title: "Bad deadline", deadline: "tomorrow" },
    { title: "Invalid priority", priority: "WRONG" },
  ]) {
    const response = await app.inject({
      method: "POST",
      url: "/api/tasks",
      headers: { ...writeHeaders, cookie: sessionCookie },
      payload,
    });
    assert.equal(response.statusCode, 400);
  }
  assert.equal(await setup.database.task.count(), 0);
  assert.equal(await setup.database.activityLog.count(), before);
});

test("task creation stores assignment and audit atomically without inventing execution", async () => {
  const response = await app.inject({
    method: "POST",
    url: "/api/tasks",
    headers: { ...writeHeaders, cookie: sessionCookie },
    payload: {
      title: "Research website prospects",
      description: "Draft only",
      assignedAgentId: "lead-researcher",
      priority: "HIGH",
    },
  });
  assert.equal(response.statusCode, 201);
  const task = response.json().task;
  assert.equal(task.status, "ASSIGNED");
  assert.equal(task.openclawRunId, null);
  assert.equal(
    await setup.database.taskEvent.count({ where: { taskId: task.id } }),
    1,
  );
  assert.equal(
    await setup.database.activityLog.count({
      where: { taskId: task.id, activityType: "TASK_CREATED" },
    }),
    1,
  );
  assert.equal(
    (
      await setup.database.agent.findUniqueOrThrow({
        where: { id: "lead-researcher" },
      })
    ).status,
    "UNKNOWN",
  );
});

test("an audit write failure rolls back the task rather than leaving an untracked record", async () => {
  const before = await setup.database.task.count();
  await setup.database.$executeRawUnsafe(
    `CREATE TRIGGER fail_test_audit BEFORE INSERT ON "TaskEvent" BEGIN SELECT RAISE(ABORT, 'test audit failure'); END`,
  );
  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/tasks",
      headers: { ...writeHeaders, cookie: sessionCookie },
      payload: { title: "Must roll back" },
    });
    assert.equal(response.statusCode, 500);
    assert.equal(await setup.database.task.count(), before);
    assert.equal(response.body.includes("test audit failure"), false);
  } finally {
    await setup.database.$executeRawUnsafe("DROP TRIGGER fail_test_audit");
  }
});

test("manual completion is audited and cannot masquerade as agent execution or reopen terminal tasks", async () => {
  const task = await setup.database.task.findFirstOrThrow();
  const url = `/api/tasks/${task.id}/status`;
  const headers = { ...writeHeaders, cookie: sessionCookie };
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url,
        headers,
        payload: {
          status: "IN_PROGRESS",
          expectedUpdatedAt: task.updatedAt.toISOString(),
        },
      })
    ).statusCode,
    400,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url,
        headers,
        payload: {
          status: "COMPLETED",
          expectedUpdatedAt: task.updatedAt.toISOString(),
        },
      })
    ).statusCode,
    200,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url,
        headers,
        payload: {
          status: "CANCELLED",
          expectedUpdatedAt: task.updatedAt.toISOString(),
        },
      })
    ).statusCode,
    409,
  );
  const event = await setup.database.taskEvent.findFirstOrThrow({
    where: { taskId: task.id, eventType: "OWNER_STATUS_CHANGED" },
  });
  assert(event.description.includes("Bukan hasil eksekusi agent"));
});

test("SQLite online backup preserves records while WAL is enabled", async () => {
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/backup-database.ts"],
    { env: { ...process.env, DATABASE_URL: setup.url }, stdio: "pipe" },
  );
  const backups = (await readdir(path.join(setup.directory, "backups"))).filter(
    (name) => name.endsWith(".db"),
  );
  assert.equal(backups.length, 1);
  const copy = new SQLite(path.join(setup.directory, "backups", backups[0]), {
    readonly: true,
  });
  try {
    assert.equal(copy.pragma("integrity_check", { simple: true }), "ok");
    assert.equal(
      (
        copy.prepare("SELECT COUNT(*) AS count FROM Task").get() as {
          count: number;
        }
      ).count,
      await setup.database.task.count(),
    );
  } finally {
    copy.close();
  }
});

test("expired sessions are rejected", async () => {
  const token = sessionCookie.split("=")[1];
  const session = await setup.database.session.findUniqueOrThrow({
    where: { tokenHash: tokenHash(token) },
  });
  await setup.database.session.update({
    where: { id: session.id },
    data: { expiresAt: new Date(0) },
  });
  assert.equal(
    (
      await app.inject({
        method: "GET",
        url: "/api/workspace",
        headers: { cookie: sessionCookie },
      })
    ).statusCode,
    401,
  );
  await setup.database.session.update({
    where: { id: session.id },
    data: { expiresAt: new Date(Date.now() + 60000) },
  });
});

test("logout revokes access even if an old cookie is replayed", async () => {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/logout",
    headers: { ...writeHeaders, cookie: sessionCookie },
    payload: {},
  });
  assert.equal(response.statusCode, 200);
  assert.equal(
    (
      await app.inject({
        method: "GET",
        url: "/api/workspace",
        headers: { cookie: sessionCookie },
      })
    ).statusCode,
    401,
  );
});

test("production requires HTTPS and issues HttpOnly Secure SameSite cookies", async () => {
  assert.throws(
    () => readConfig({ NODE_ENV: "production", PUBLIC_APP_URL: origin }),
    /HTTPS/,
  );
  const production = await createApp(
    setup.database,
    readConfig({
      NODE_ENV: "production",
      PUBLIC_APP_URL: "https://ai.nifserver.cloud",
    }),
    false,
  );
  try {
    const response = await production.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: "https://ai.nifserver.cloud", "x-nix-request": "1" },
      payload: { email: setup.email, password: setup.secret },
    });
    assert.equal(response.statusCode, 200);
    assert.match(response.headers["set-cookie"]!.toString(), /HttpOnly/);
    assert.match(response.headers["set-cookie"]!.toString(), /Secure/);
    assert.match(response.headers["set-cookie"]!.toString(), /SameSite=Strict/);
  } finally {
    await production.close();
  }
});

test("login attempts are throttled without granting access", async () => {
  const limited = await createApp(
    setup.database,
    readConfig({ NODE_ENV: "test", PUBLIC_APP_URL: origin }),
    false,
  );
  try {
    for (let attempt = 0; attempt < 5; attempt++)
      assert.equal(
        (
          await limited.inject({
            method: "POST",
            url: "/api/auth/login",
            headers: writeHeaders,
            payload: { email: setup.email, password: "wrong-password" },
          })
        ).statusCode,
        401,
      );
    assert.equal(
      (
        await limited.inject({
          method: "POST",
          url: "/api/auth/login",
          headers: writeHeaders,
          payload: { email: setup.email, password: setup.secret },
        })
      ).statusCode,
      429,
    );
  } finally {
    await limited.close();
  }
});
