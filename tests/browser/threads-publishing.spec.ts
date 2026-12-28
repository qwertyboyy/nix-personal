import { test, expect } from "@playwright/test";
import { SESSION_COOKIE } from "../../apps/backend/src/auth.ts";

test("Content Creator requires an explicit posting choice and displays confirmed publication", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (["webgl", "webgl2"].includes(type)) return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.context().addCookies([
    {
      name: SESSION_COOKIE,
      value: process.env.NIX_E2E_SESSION_TOKEN!,
      url: "http://127.0.0.1:3100",
      httpOnly: true,
      sameSite: "Strict",
    },
  ]);
  const version = "10000000-0000-4000-8000-000000000001";
  let postingPermission = false;
  let submitted: Record<string, unknown> | undefined;
  const publishedTask = {
    id: "posting-fixture",
    title: "Posting website UMKM",
    description: "Buat satu posting tentang website untuk UMKM.",
    assignedAgentId: "content-creator",
    assignedAgent: {
      id: "content-creator",
      name: "Content Creator",
      role: "Content Creator",
    },
    status: "COMPLETED",
    priority: "MEDIUM",
    result: "Website membantu pelanggan menemukan bisnis kita.",
    deadline: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    openclawRunId: "fixture-run",
    executionState: "SUCCEEDED",
    executionError: null,
    threadsPublishRequested: true,
    threadsPublication: {
      state: "PUBLISHED",
      username: "fixture_writer",
      text: "Website membantu pelanggan menemukan bisnis kita.",
      error: null,
      permalink: "https://www.threads.com/@fixture_writer/post/fixture",
    },
    events: [],
    eventCount: 0,
  };
  await page.route(
    "**/api/employees/content-creator/workspace*",
    async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      await route.fulfill({
        json: { ...data, tasks: submitted ? [publishedTask] : [] },
      });
    },
  );
  await page.route("**/api/tasks/posting-fixture", (route) =>
    route.fulfill({ json: { task: publishedTask } }),
  );
  await page.route("**/api/automation", (route) =>
    route.fulfill({
      json: {
        enabled: true,
        connected: true,
        telegramConfigured: false,
        lastError: null,
        routines: [],
        tools: "PUBLIC_RESEARCH_AND_TEXT",
      },
    }),
  );
  await page.route("**/api/integrations/threads", (route) =>
    route.fulfill({
      json: {
        configured: true,
        connected: true,
        username: "fixture_writer",
        connectionVersion: version,
        expiresAt: null,
        verifiedAt: null,
        reconnectRequired: false,
        grantedScopes: postingPermission
          ? ["threads_basic", "threads_content_publish"]
          : ["threads_basic"],
        publicSearchApproval: "NOT_VERIFIED",
      },
    }),
  );
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    submitted = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      json: { task: { id: "posting-fixture", executionState: "QUEUED" } },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await page
    .getByRole("button", { name: "Buka ruang kerja Creator", exact: true })
    .click();
  const drawer = page.getByRole("complementary");
  const option = drawer.getByRole("checkbox", {
    name: "Posting langsung ke @fixture_writer",
  });
  await expect(option).toBeDisabled();
  await expect(drawer.getByText(/Izin posting belum tersedia/)).toBeVisible();
  postingPermission = true;
  await drawer
    .getByRole("button", { name: "Cek status koneksi", exact: true })
    .click();
  await expect(option).toBeEnabled();
  await expect(option).not.toBeChecked();
  await drawer
    .locator("textarea")
    .fill("Buat satu posting tentang website untuk UMKM.");
  await expect(
    drawer.getByRole("button", { name: "Buat draf", exact: true }),
  ).toBeVisible();
  await option.check();
  await drawer
    .getByRole("button", { name: "Buat & posting", exact: true })
    .click();
  await expect(
    drawer.getByText(/Content Creator akan membuat satu posting/),
  ).toBeVisible();
  expect(submitted?.assignedAgentId).toBe("content-creator");
  expect(submitted?.nixRole).toBe("social");
  expect(submitted?.publishToThreads).toEqual({ connectionVersion: version });
  expect(submitted?.execute).toBe(true);
  expect(submitted?.clientRequestId).toMatch(/^[a-f0-9-]{36}$/);
  await expect(drawer.locator("textarea")).toHaveValue("");
  await page.screenshot({
    path: "test-results/threads-direct-publishing.png",
    animations: "disabled",
  });
  await drawer.getByRole("button", { name: /Posting website UMKM/ }).click();
  await expect(page.getByText(/Posting telah diterbitkan/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Buka posting di Threads", exact: true }),
  ).toHaveAttribute("href", publishedTask.threadsPublication.permalink);
});
