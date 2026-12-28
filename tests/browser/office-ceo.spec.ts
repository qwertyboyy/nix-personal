import { test, expect } from "@playwright/test";
import { SESSION_COOKIE } from "../../apps/backend/src/auth.ts";
import type { WorkspaceSnapshot, CEOReport } from "@nix/shared";

test("CEO receives completed work, gestures follow evidence, and review persists across views", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page
    .context()
    .addCookies([
      {
        name: SESSION_COOKIE,
        value: process.env.NIX_E2E_SESSION_TOKEN!,
        url: "http://127.0.0.1:3100",
        httpOnly: true,
        sameSite: "Strict",
      },
    ]);
  let reviewed = false;
  let meeting = false;
  const report: CEOReport = {
    taskId: "fixture-ceo-report",
    revision: "a".repeat(64),
    employeeId: "content-creator",
    roleKey: "social",
    title: "Tiga ide konten website UMKM",
    excerpt:
      "1. Audit halaman utama.\n2. Formulir calon klien.\n3. Website yang mudah dibuka di HP.",
    completedAt: new Date().toISOString(),
  };
  // Presentation fixtures only; office.test.ts verifies successful results and transactional review.
  await page.route("**/api/workspace", async (route) => {
    const response = await route.fetch();
    const data = (await response.json()) as WorkspaceSnapshot;
    data.office!.roles = data.office!.roles.map((r) =>
      r.key === "research" || r.key === "knowledge"
        ? {
            ...r,
            status: r.key === "knowledge" ? "THINKING" : "WORKING",
            evidenceExpiresAt: new Date(Date.now() + 60000).toISOString(),
            task: {
              id: `fixture-${r.key}`,
              title: "Mengolah materi pemilik",
              status: "IN_PROGRESS",
              executionState: "RUNNING",
            },
          }
        : r.key === "social"
          ? {
              ...r,
              status: "COMPLETED",
              task: {
                id: report.taskId,
                title: report.title,
                status: "COMPLETED",
                executionState: "SUCCEEDED",
              },
            }
          : r,
    );
    data.office!.reports = reviewed ? [] : [report];
    data.office!.meetings = meeting
      ? [
          {
            id: "fixture-live-briefing",
            taskId: "fixture-meeting-task",
            topic: "Rencana layanan",
            agenda: "Bandingkan dua rencana layanan dari data pemilik.",
            participants: ["personal", "business", "social"],
            createdAt: new Date().toISOString(),
            status: "IN_PROGRESS",
            executionState: "RUNNING",
            live: true,
            evidenceExpiresAt: new Date(Date.now() + 60000).toISOString(),
          },
        ]
      : [];
    await route.fulfill({ response, json: data });
  });
  await page.route(
    "**/api/office/reports/fixture-ceo-report/acknowledge",
    async (route) => {
      expect(route.request().method()).toBe("POST");
      expect(route.request().postDataJSON()).toEqual({
        revision: report.revision,
      });
      reviewed = true;
      await route.fulfill({ json: { acknowledged: true } });
    },
  );
  await page.goto("/");
  await expect(page.locator(".office-nameplate")).toHaveCount(7, {
    timeout: 60000,
  });
  await expect(page.locator(".ceo-nameplate")).toContainText("Pimpinan / CEO");
  await expect(
    page.locator('.office-nameplate[data-activity="thinking"]'),
  ).toHaveCount(1);
  await expect(
    page.locator('.office-nameplate[data-activity="working"]'),
  ).toHaveCount(1);
  const reporter = page.locator('.office-nameplate[data-activity="reporting"]');
  await expect(reporter).toHaveAttribute("data-location", "ceo");
  await expect(reporter).toHaveAttribute("data-travel", "arrived"); // reduced-motion snaps to destination
  await page.screenshot({ path: "test-results/office-ceo-overview.png" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await expect(reporter).toHaveAttribute("data-travel", "walking", {
    timeout: 60000,
  });
  await expect(reporter).toHaveAttribute("data-travel", "arrived", {
    timeout: 25000,
  });
  await page.getByRole("button", { name: "Ruang CEO", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: report.title, exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText(report.excerpt, { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/office-ceo-report.png" });
  await dialog.getByRole("button", { name: "Tutup dialog" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  meeting = true;
  await page
    .getByRole("button", { name: "Perbarui data", exact: true })
    .click();
  await expect(
    page.locator('.office-nameplate[data-activity="reporting"]'),
  ).toHaveCount(0);
  await expect(
    page.locator('.office-nameplate[data-activity="presenting"]'),
  ).toHaveCount(1);
  await expect(
    page.locator('.office-nameplate[data-activity="listening"]'),
  ).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Pilih Sales, Sales Assistant", exact: true }).locator(".nameplate-state")).toHaveText("Unknown");
  await expect(
    page.getByText("Gestur ilustrasi satu sintesis briefing.", { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/office-ceo-briefing.png" });
  meeting = false;
  await page
    .getByRole("button", { name: "Perbarui data", exact: true })
    .click();
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Ruang CEO", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: report.title, exact: true }),
  ).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.screenshot({ path: "test-results/office-ceo-mobile.png" });
  await dialog
    .getByRole("button", { name: "Sudah ditinjau", exact: true })
    .click();
  await expect(
    dialog.getByRole("heading", { name: "Meja laporan sudah bersih" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Tutup dialog" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Ruang CEO", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "Meja laporan sudah bersih" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
