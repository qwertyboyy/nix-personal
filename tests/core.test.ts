import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures.ts";
import { createApp } from "../apps/backend/src/app.ts";
import { readConfig } from "../apps/backend/src/config.ts";

let setup: Awaited<ReturnType<typeof fixture>>;
let app: Awaited<ReturnType<typeof createApp>>;
let headers: { origin: string; "x-nix-request": string; cookie: string };
before(async () => {
  setup = await fixture("core");
  app = await createApp(
    setup.database,
    readConfig({ NODE_ENV: "test", PUBLIC_APP_URL: "http://localhost:3000" }),
    false,
  );
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    headers: { origin: "http://localhost:3000", "x-nix-request": "1" },
    payload: { email: setup.email, password: setup.secret },
  });
  headers = {
    origin: "http://localhost:3000",
    "x-nix-request": "1",
    cookie: login.headers["set-cookie"]!.toString().split(";")[0],
  };
});
after(async () => {
  await app?.close();
  await setup?.database.$disconnect();
});
async function createTask(
  title: string,
  assignedAgentId: string | null = null,
) {
  const response = await app.inject({
    method: "POST",
    url: "/api/tasks",
    headers,
    payload: { title, assignedAgentId },
  });
  assert.equal(response.statusCode, 201);
  return response.json().task as { id: string; updatedAt: string };
}
async function prepareApproval(
  task: { id: string; updatedAt: string },
  content = "Penawaran pengembangan website untuk bisnis Anda.",
) {
  const response = await app.inject({
    method: "POST",
    url: `/api/tasks/${task.id}/approvals`,
    headers,
    payload: {
      actionType: "SEND_EMAIL",
      target: "prospect@example.test",
      content,
      expectedUpdatedAt: task.updatedAt,
    },
  });
  assert.equal(response.statusCode, 201);
  assert.equal(response.json().executed, false);
  const list = await app.inject({
    method: "GET",
    url: "/api/approvals",
    headers,
  });
  return list
    .json()
    .approvals.find(
      (item: { id: string }) => item.id === response.json().approvalId,
    ) as { id: string; payloadHash: string };
}

test("new task, employee and approval routes require session and mutation origin", async () => {
  for (const url of [
    "/api/tasks",
    "/api/tasks/board",
    "/api/tasks/missing",
    "/api/approvals",
    "/api/employees/lead-researcher/workspace",
  ])
    assert.equal((await app.inject({ method: "GET", url })).statusCode, 401);
  for (const url of ["/api/tasks/missing", "/api/employees/lead-researcher"]) {
    assert.equal(
      (
        await app.inject({
          method: "PATCH",
          url,
          headers: { origin: headers.origin, "x-nix-request": "1" },
          payload: {},
        })
      ).statusCode,
      401,
    );
    assert.equal(
      (
        await app.inject({
          method: "PATCH",
          url,
          headers: { cookie: headers.cookie },
          payload: {},
        })
      ).statusCode,
      403,
    );
  }
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: "/api/approvals/missing/decision",
        headers: { origin: headers.origin, "x-nix-request": "1" },
        payload: {},
      })
    ).statusCode,
    401,
  );
});

test("employee workspace isolates tasks, projects, approvals and activity using actual records", async () => {
  const id = "content-creator";
  const otherId = "sales-assistant";
  const first = await app.inject({
    method: "GET",
    url: `/api/employees/${id}/workspace`,
    headers,
  });
  assert.equal(first.statusCode, 200);
  assert.equal(first.json().employee.status, "UNKNOWN");
  assert.equal(first.json().lastActivityAt, null);
  assert.deepEqual(first.json().tasks, []);
  const own = await createTask("Scoped creative instruction", id);
  const other = await createTask("Scoped sales instruction", otherId);
  const ownApproval = await prepareApproval(own);
  await prepareApproval(other);
  const project = await setup.database.project.create({
    data: { name: "Creative scoped project" },
  });
  await setup.database.task.update({
    where: { id: own.id },
    data: { projectId: project.id },
  });
  const scoped = (
    await app.inject({
      method: "GET",
      url: `/api/employees/${id}/workspace`,
      headers,
    })
  ).json();
  assert.equal(scoped.employee.status, "UNKNOWN");
  assert.deepEqual(
    scoped.tasks.map((task: { id: string }) => task.id),
    [own.id],
  );
  assert.equal(scoped.stats.activeTasks, 1);
  assert.equal(scoped.stats.pendingApprovals, 1);
  assert.deepEqual(
    scoped.projects.map((value: { id: string }) => value.id),
    [project.id],
  );
  assert.ok(scoped.lastActivityAt);
  assert.ok(
    scoped.activity.every(
      (value: { details: string }) =>
        !value.details.includes("Scoped sales instruction"),
    ),
  );
  const approvals = (
    await app.inject({
      method: "GET",
      url: `/api/approvals?employee=${id}`,
      headers,
    })
  ).json();
  assert.deepEqual(
    approvals.approvals.map((value: { id: string }) => value.id),
    [ownApproval.id],
  );
  assert.equal(
    (
      await app.inject({
        method: "GET",
        url: "/api/employees/missing/workspace",
        headers,
      })
    ).statusCode,
    404,
  );
});

test("employee edits preserve operational status and agent binding and reject stale changes", async () => {
  const snapshot = await app.inject({
    method: "GET",
    url: "/api/workspace",
    headers,
  });
  const employee = snapshot
    .json()
    .employees.find((item: { id: string }) => item.id === "lead-researcher");
  const payload = {
    name: "Research Desk",
    role: "Lead Researcher",
    department: "Research",
    description: "Riset prospek dari sumber publik yang diizinkan.",
    expectedVersion: employee.version,
  };
  const updated = await app.inject({
    method: "PATCH",
    url: "/api/employees/lead-researcher",
    headers,
    payload,
  });
  assert.equal(updated.statusCode, 200);
  assert.equal(updated.json().employee.status, "UNKNOWN");
  assert.equal(updated.json().employee.openclawAgentId, "main");
  assert.equal(
    (
      await app.inject({
        method: "PATCH",
        url: "/api/employees/lead-researcher",
        headers,
        payload: { ...payload, name: "Stale overwrite" },
      })
    ).statusCode,
    409,
  );
  assert.equal(
    (
      await app.inject({
        method: "PATCH",
        url: "/api/employees/lead-researcher",
        headers,
        payload: {
          ...payload,
          expectedVersion: updated.json().employee.version,
          status: "WORKING",
        },
      })
    ).statusCode,
    400,
  );
  assert.equal(
    await setup.database.activityLog.count({
      where: { agentId: "lead-researcher", activityType: "EMPLOYEE_UPDATED" },
    }),
    1,
  );
});

test("task editor supports assignment, priority and deadlines while preventing stale overwrites", async () => {
  const task = await createTask("Assignment workflow");
  const patched = await app.inject({
    method: "PATCH",
    url: `/api/tasks/${task.id}`,
    headers,
    payload: {
      assignedAgentId: "lead-researcher",
      priority: "HIGH",
      deadline: "2026-12-01T10:00:00.000Z",
      expectedUpdatedAt: task.updatedAt,
    },
  });
  assert.equal(patched.statusCode, 200);
  assert.equal(patched.json().task.status, "ASSIGNED");
  assert.equal(patched.json().task.priority, "HIGH");
  assert.equal(patched.json().task.deadline, "2026-12-01T10:00:00.000Z");
  assert.notEqual(patched.json().task.updatedAt, task.updatedAt);
  assert.equal(
    (
      await app.inject({
        method: "PATCH",
        url: `/api/tasks/${task.id}`,
        headers,
        payload: { priority: "LOW", expectedUpdatedAt: task.updatedAt },
      })
    ).statusCode,
    409,
  );
  const cleared = await app.inject({
    method: "PATCH",
    url: `/api/tasks/${task.id}`,
    headers,
    payload: {
      assignedAgentId: null,
      deadline: null,
      expectedUpdatedAt: patched.json().task.updatedAt,
    },
  });
  assert.equal(cleared.statusCode, 200);
  assert.equal(cleared.json().task.status, "BACKLOG");
  assert.equal(cleared.json().task.deadline, null);
  assert.equal(cleared.json().task.priority, "HIGH");
  const detail = await app.inject({
    method: "GET",
    url: `/api/tasks/${task.id}`,
    headers,
  });
  assert.equal(detail.json().task.eventCount, 3);
  assert.equal(detail.json().task.assignedAgent, null);
});

test("a partial task edit preserves omitted fields and no-op saves do not create activity", async () => {
  const task = await createTask(
    "Preserve all untouched fields",
    "sales-assistant",
  );
  const first = await app.inject({
    method: "PATCH",
    url: `/api/tasks/${task.id}`,
    headers,
    payload: {
      description: "Keep the full original instructions.",
      priority: "URGENT",
      deadline: "2026-12-15T10:00:00.000Z",
      expectedUpdatedAt: task.updatedAt,
    },
  });
  assert.equal(first.statusCode, 200);
  const second = await app.inject({
    method: "PATCH",
    url: `/api/tasks/${task.id}`,
    headers,
    payload: {
      title: "Only title changed",
      expectedUpdatedAt: first.json().task.updatedAt,
    },
  });
  assert.equal(second.statusCode, 200);
  assert.equal(second.json().task.assignedAgentId, "sales-assistant");
  assert.equal(
    second.json().task.description,
    "Keep the full original instructions.",
  );
  assert.equal(second.json().task.priority, "URGENT");
  assert.equal(second.json().task.deadline, "2026-12-15T10:00:00.000Z");
  const before = await setup.database.taskEvent.count({
    where: { taskId: task.id },
  });
  const unchanged = await app.inject({
    method: "PATCH",
    url: `/api/tasks/${task.id}`,
    headers,
    payload: {
      title: "Only title changed",
      expectedUpdatedAt: second.json().task.updatedAt,
    },
  });
  assert.equal(unchanged.statusCode, 200);
  assert.equal(unchanged.json().task.updatedAt, second.json().task.updatedAt);
  assert.equal(
    await setup.database.taskEvent.count({ where: { taskId: task.id } }),
    before,
  );
});

test("manual status changes obey assignment, version and engine-owned state boundaries", async () => {
  const task = await createTask("Manual status boundaries");
  const url = `/api/tasks/${task.id}/status`;
  for (const status of ["ASSIGNED", "IN_PROGRESS", "FAILED"]) {
    const response = await app.inject({
      method: "POST",
      url,
      headers,
      payload: { status, expectedUpdatedAt: task.updatedAt },
    });
    assert.equal(response.statusCode, status === "ASSIGNED" ? 409 : 400);
  }
  const review = await app.inject({
    method: "POST",
    url,
    headers,
    payload: { status: "REVIEW", expectedUpdatedAt: task.updatedAt },
  });
  assert.equal(review.statusCode, 200);
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url,
        headers,
        payload: { status: "COMPLETED", expectedUpdatedAt: task.updatedAt },
      })
    ).statusCode,
    409,
  );
  const detail = await app.inject({
    method: "GET",
    url: `/api/tasks/${task.id}`,
    headers,
  });
  assert(
    detail
      .json()
      .task.events[0].description.includes("Bukan hasil eksekusi agent"),
  );
  assert.equal(
    await setup.database.agent.count({ where: { status: { not: "UNKNOWN" } } }),
    0,
  );
});

test("editing tasks cannot forge execution metadata, mutate finished work or change active runs", async () => {
  const task = await createTask("Locked task boundaries");
  const url = `/api/tasks/${task.id}`;
  assert.equal(
    (
      await app.inject({
        method: "PATCH",
        url,
        headers,
        payload: { openclawRunId: "forged", expectedUpdatedAt: task.updatedAt },
      })
    ).statusCode,
    400,
  );
  assert.equal(
    (
      await app.inject({
        method: "PATCH",
        url,
        headers,
        payload: {
          assignedAgentId: "missing",
          expectedUpdatedAt: task.updatedAt,
        },
      })
    ).statusCode,
    400,
  );
  await setup.database.task.update({
    where: { id: task.id },
    data: { openclawRunId: "test-fixture-run", status: "IN_PROGRESS" },
  });
  const active = await setup.database.task.findUniqueOrThrow({
    where: { id: task.id },
  });
  assert.equal(
    (
      await app.inject({
        method: "PATCH",
        url,
        headers,
        payload: {
          title: "Unsafe rewrite",
          expectedUpdatedAt: active.updatedAt.toISOString(),
        },
      })
    ).statusCode,
    409,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: `${url}/status`,
        headers,
        payload: {
          status: "CANCELLED",
          expectedUpdatedAt: active.updatedAt.toISOString(),
        },
      })
    ).statusCode,
    409,
  );
  await setup.database.task.update({
    where: { id: task.id },
    data: { status: "COMPLETED", openclawRunId: null },
  });
  const finished = await setup.database.task.findUniqueOrThrow({
    where: { id: task.id },
  });
  assert.equal(
    (
      await app.inject({
        method: "PATCH",
        url,
        headers,
        payload: {
          title: "Rewrite completed",
          expectedUpdatedAt: finished.updatedAt.toISOString(),
        },
      })
    ).statusCode,
    409,
  );
});

test("task pagination and kanban count records beyond the overview snapshot without losing tasks", async () => {
  await setup.database.task.createMany({
    data: Array.from({ length: 105 }, (_, index) => ({
      title: `Pagination fixture ${index}`,
      status: "BACKLOG" as const,
      priority: "LOW" as const,
    })),
  });
  const seen = new Set<string>();
  for (let page = 1; page <= 6; page++) {
    const response = await app.inject({
      method: "GET",
      url: `/api/tasks?search=Pagination%20fixture&priority=LOW&employee=UNASSIGNED&page=${page}`,
      headers,
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().total, 105);
    for (const task of response.json().tasks) {
      assert(!seen.has(task.id));
      seen.add(task.id);
    }
  }
  assert.equal(seen.size, 105);
  const board = await app.inject({
    method: "GET",
    url: "/api/tasks/board?search=Pagination%20fixture",
    headers,
  });
  const backlog = board
    .json()
    .columns.find((column: { status: string }) => column.status === "BACKLOG");
  assert.equal(backlog.total, 105);
  assert.equal(backlog.tasks.length, 20);
  for (const query of ["page=-1", "page=10001", "status=FAKE", "priority=FAKE"])
    assert.equal(
      (await app.inject({ method: "GET", url: `/api/tasks?${query}`, headers }))
        .statusCode,
      400,
    );
});

test("approval requests validate targets, prevent duplicate pending drafts, and do not execute", async () => {
  const task = await createTask("Approval validation", "sales-assistant");
  const payload = {
    actionType: "SEND_EMAIL",
    target: "invalid-target",
    content: "Draft penawaran website untuk bisnis.",
    expectedUpdatedAt: task.updatedAt,
  };
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: `/api/tasks/${task.id}/approvals`,
        headers,
        payload,
      })
    ).statusCode,
    400,
  );
  await prepareApproval(task);
  const duplicate = await app.inject({
    method: "POST",
    url: `/api/tasks/${task.id}/approvals`,
    headers,
    payload: {
      ...payload,
      target: "prospect@example.test",
      content: "Penawaran pengembangan website untuk bisnis Anda.",
    },
  });
  assert.equal(duplicate.statusCode, 409);
  const stored = await setup.database.task.findUniqueOrThrow({
    where: { id: task.id },
  });
  assert.equal(stored.result, null);
  assert.equal(stored.openclawRunId, null);
  assert.equal(stored.status, "ASSIGNED");
});

test("approval decisions bind to the reviewed payload and cannot be replayed", async () => {
  const task = await createTask("Approval decision");
  const approval = await prepareApproval(task);
  const url = `/api/approvals/${approval.id}/decision`;
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url,
        headers,
        payload: { decision: "APPROVED", expectedPayloadHash: "0".repeat(64) },
      })
    ).statusCode,
    409,
  );
  const response = await app.inject({
    method: "POST",
    url,
    headers,
    payload: {
      decision: "APPROVED",
      expectedPayloadHash: approval.payloadHash,
    },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().executed, false);
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url,
        headers,
        payload: {
          decision: "APPROVED",
          expectedPayloadHash: approval.payloadHash,
        },
      })
    ).statusCode,
    409,
  );
  const stored = await setup.database.approval.findUniqueOrThrow({
    where: { id: approval.id },
  });
  assert.equal(stored.status, "APPROVED");
  assert(stored.approvedAt);
  assert.equal(
    await setup.database.activityLog.count({
      where: { taskId: task.id, activityType: "APPROVAL_APPROVED" },
    }),
    1,
  );
});

test("changed task context expires a pending approval instead of authorizing stale content", async () => {
  const task = await createTask("Draft before task edit");
  const approval = await prepareApproval(task);
  assert.equal(
    (
      await app.inject({
        method: "PATCH",
        url: `/api/tasks/${task.id}`,
        headers,
        payload: {
          title: "Changed requirements",
          expectedUpdatedAt: task.updatedAt,
        },
      })
    ).statusCode,
    200,
  );
  const response = await app.inject({
    method: "POST",
    url: `/api/approvals/${approval.id}/decision`,
    headers,
    payload: {
      decision: "APPROVED",
      expectedPayloadHash: approval.payloadHash,
    },
  });
  assert.equal(response.statusCode, 409);
  assert.equal(
    (
      await setup.database.approval.findUniqueOrThrow({
        where: { id: approval.id },
      })
    ).status,
    "EXPIRED",
  );
  assert.equal(
    await setup.database.activityLog.count({
      where: { taskId: task.id, activityType: "APPROVAL_EXPIRED" },
    }),
    1,
  );
});

test("simultaneous approval decisions record exactly one decision and reject the replay", async () => {
  const task = await createTask("Concurrent approval decision");
  const approval = await prepareApproval(task);
  const options = {
    method: "POST" as const,
    url: `/api/approvals/${approval.id}/decision`,
    headers,
    payload: {
      decision: "APPROVED",
      expectedPayloadHash: approval.payloadHash,
    },
  };
  const responses = await Promise.all([
    app.inject(options),
    app.inject(options),
  ]);
  assert.deepEqual(
    responses.map((response) => response.statusCode).sort(),
    [200, 409],
  );
  assert.equal(
    await setup.database.activityLog.count({
      where: { taskId: task.id, activityType: "APPROVAL_APPROVED" },
    }),
    1,
  );
});

test("a changed draft hash requires re-review; rejection is recorded without approval time", async () => {
  const task = await createTask("Review exact payload");
  const approval = await prepareApproval(task);
  const stored = await setup.database.approval.findUniqueOrThrow({
    where: { id: approval.id },
  });
  await setup.database.approval.update({
    where: { id: approval.id },
    data: {
      payload: stored.payload.replace(
        "prospect@example.test",
        "different@example.test",
      ),
    },
  });
  const url = `/api/approvals/${approval.id}/decision`;
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url,
        headers,
        payload: {
          decision: "APPROVED",
          expectedPayloadHash: approval.payloadHash,
        },
      })
    ).statusCode,
    409,
  );
  const list = await app.inject({
    method: "GET",
    url: "/api/approvals",
    headers,
  });
  const changed = list
    .json()
    .approvals.find((item: { id: string }) => item.id === approval.id);
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url,
        headers,
        payload: {
          decision: "REJECTED",
          expectedPayloadHash: changed.payloadHash,
        },
      })
    ).statusCode,
    200,
  );
  const rejected = await setup.database.approval.findUniqueOrThrow({
    where: { id: approval.id },
  });
  assert.equal(rejected.status, "REJECTED");
  assert.equal(rejected.approvedAt, null);
});

test("audit failures roll back task edits, employee changes and approval decisions", async () => {
  const task = await createTask("Atomic edits");
  const approval = await prepareApproval(task);
  const snapshot = await app.inject({
    method: "GET",
    url: "/api/workspace",
    headers,
  });
  const employee = snapshot
    .json()
    .employees.find((item: { id: string }) => item.id === "sales-assistant");
  await setup.database.$executeRawUnsafe(
    `CREATE TRIGGER fail_core_audit BEFORE INSERT ON "ActivityLog" BEGIN SELECT RAISE(ABORT, 'test audit failure'); END`,
  );
  try {
    assert.equal(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/tasks/${task.id}`,
          headers,
          payload: {
            title: "Untracked edit",
            expectedUpdatedAt: task.updatedAt,
          },
        })
      ).statusCode,
      500,
    );
    assert.equal(
      (await setup.database.task.findUniqueOrThrow({ where: { id: task.id } }))
        .title,
      "Atomic edits",
    );
    assert.equal(
      (
        await app.inject({
          method: "PATCH",
          url: "/api/employees/sales-assistant",
          headers,
          payload: {
            name: "Untracked name",
            role: employee.role,
            description: employee.description,
            department: employee.department,
            expectedVersion: employee.version,
          },
        })
      ).statusCode,
      500,
    );
    assert.equal(
      (
        await setup.database.agent.findUniqueOrThrow({
          where: { id: employee.id },
        })
      ).name,
      employee.name,
    );
    assert.equal(
      (
        await app.inject({
          method: "POST",
          url: `/api/approvals/${approval.id}/decision`,
          headers,
          payload: {
            decision: "APPROVED",
            expectedPayloadHash: approval.payloadHash,
          },
        })
      ).statusCode,
      500,
    );
    assert.equal(
      (
        await setup.database.approval.findUniqueOrThrow({
          where: { id: approval.id },
        })
      ).status,
      "PENDING",
    );
  } finally {
    await setup.database.$executeRawUnsafe("DROP TRIGGER fail_core_audit");
  }
});
