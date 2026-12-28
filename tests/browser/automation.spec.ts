import { test, expect } from "@playwright/test";

test("Nix daily instructions select 08:00 WIB and report type, with explicit Telegram authorization and pause", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type === "webgl" || type === "webgl2") return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  let created: Record<string, unknown> | null = null;
  let paused = false;
  const routine = {
    id: "daily-workspace-report",
    kind: "WORKSPACE_REPORT",
    instruction: "Laporan ringkasan tugas",
    timeOfDay: "08:00",
    timezone: "Asia/Jakarta",
    enabled: true,
    version: 1,
    syncedVersion: 1,
    syncError: null,
    cronJobId: "fixture-native-job",
    nextRunAt: "2026-11-09T01:00:00Z",
    lastRunAt: null,
    lastRunStatus: null,
    deliveryStatus: null,
  };
  await page.route("**/api/automation", async (route) =>
    route.fulfill({
      json: {
        enabled: true,
        connected: true,
        telegramConfigured: true,
        lastError: null,
        tools: "PUBLIC_RESEARCH_AND_TEXT",
        routines: created
          ? [
              {
                ...routine,
                enabled: !paused,
                version: paused ? 2 : 1,
                syncedVersion: paused ? 2 : 1,
              },
            ]
          : [],
      },
    }),
  );
  await page.route("**/api/automation/routines", async (route) => {
    created = route.request().postDataJSON();
    await route.fulfill({ status: 201, json: { routine } });
  });
  await page.route(
    "**/api/automation/routines/daily-workspace-report",
    async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        enabled: false,
        expectedVersion: 1,
      });
      paused = true;
      await route.fulfill({
        json: { routine: { ...routine, enabled: false, version: 2 } },
      });
    },
  );
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("owner@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.NIX_E2E_PASSWORD!);
  await page.getByRole("button", { name: "Masuk ke workspace" }).click();
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await page
    .getByRole("button", { name: "Buka ruang kerja Nix", exact: true })
    .click();
  const drawer = page.getByRole("complementary");
  await drawer
    .locator("textarea")
    .fill("Kirim laporan tugas setiap jam 8 pagi");
  await expect(drawer.getByLabel("Pelaksanaan tugas")).toHaveValue("DAILY");
  await expect(drawer.getByLabel("Jenis rutinitas")).toHaveValue(
    "WORKSPACE_REPORT",
  );
  await drawer.getByLabel("Pelaksanaan tugas").selectOption("DAILY");
  await drawer.getByLabel("Jenis rutinitas").selectOption("WORKSPACE_REPORT");
  await expect(drawer.getByLabel("Jam rutinitas WIB")).toHaveValue("08:00");
  await page.setViewportSize({ width: 390, height: 844 });
  await drawer.getByLabel("Pelaksanaan tugas").scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/nix-routine-mobile.png",
    fullPage: true,
  });
  await expect(
    drawer.getByText(/Menyimpan rutinitas mengizinkan/),
  ).toBeVisible();
  await drawer.getByRole("button", { name: "Beri tugas", exact: true }).click();
  await expect(drawer.getByRole("status")).toContainText("Rutinitas tersimpan");
  expect(created).toMatchObject({
    kind: "WORKSPACE_REPORT",
    timeOfDay: "08:00",
    timezone: "Asia/Jakarta",
  });
  expect(
    (created as unknown as { clientRequestId: string }).clientRequestId,
  ).toMatch(/^[a-f0-9-]{36}$/);
  await drawer.getByRole("button", { name: "Jeda rutinitas" }).click();
  await expect(
    drawer.getByRole("button", { name: "Aktifkan rutinitas" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/nix-routine.png",
    fullPage: true,
  });
});
