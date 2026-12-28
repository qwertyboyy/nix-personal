import { test, expect } from "@playwright/test";
import { SESSION_COOKIE } from "../../apps/backend/src/auth.ts";

test("public office is an anonymous visual demo with no private API requests or controls", async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  const apiRequests: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/**", async (route) => {
    apiRequests.push(route.request().url());
    await route.abort();
  });
  // These probes use the unauthenticated API client, independently of the page request interception.
  expect((await request.get("/api/workspace")).status()).toBe(401);
  expect(
    (
      await request.post("/api/office/meetings", {
        headers: { origin: "http://127.0.0.1:3100", "x-nix-request": "1" },
        data: {},
      })
    ).status(),
  ).toBe(401);
  await page.goto("/public");
  await expect(page).toHaveURL(/\/public$/);
  await expect(page).toHaveTitle("Nix — Jelajahi kantor AI");
  await expect(
    page.getByText("Simulasi visual · bukan aktivitas live", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".office-nameplate")).toHaveCount(7, {
    timeout: 60000,
  });
  await expect(
    page.getByText("Menyiapkan demo kantor", { exact: true }),
  ).toHaveCount(0, { timeout: 60000 });
  await expect(
    page.locator(".nameplate-state").filter({ hasText: "Demo visual" }),
  ).toHaveCount(7);
  await expect(page.locator(".ceo-nameplate")).toContainText("Pimpinan");
  await expect(
    page.locator(".office-nameplate[data-activity='working']"),
  ).toHaveCount(1);
  await expect(
    page.locator(".office-nameplate[data-activity='thinking']"),
  ).toHaveCount(1);
  await page.screenshot({ path: "test-results/nix-public-office.png" });
  await page.getByRole("button", { name: "3D Office", exact: true }).click();
  await expect(
    page.getByText("Menyiapkan demo kantor", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Kenali Researcher", exact: true })
    .click();
  await expect(
    page
      .getByRole("complementary", { name: "Informasi ruang demo" })
      .getByRole("heading", { name: "Researcher", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Tutup informasi", exact: true })
    .click();
  await page.getByRole("button", { name: "Rapat", exact: true }).click();
  await expect(
    page.locator('.office-nameplate[data-location="meeting"]'),
  ).toHaveCount(3);
  await expect(
    page
      .getByRole("complementary")
      .getByRole("heading", { name: "Ruang rapat", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Lapor CEO", exact: true }).click();
  await expect(
    page.locator('.office-nameplate[data-activity="reporting"]'),
  ).toHaveAttribute("data-travel", "arrived");
  await expect(
    page
      .getByRole("complementary")
      .getByRole("heading", { name: "Ruang pimpinan", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: /Sudah ditinjau|Jalankan briefing|Beri tugas/,
    }),
  ).toHaveCount(0);
  await expect(page.locator("input,textarea,form")).toHaveCount(0);
  await page.screenshot({ path: "test-results/nix-public-ceo.png" });
  await page
    .getByRole("button", { name: "Tutup informasi", exact: true })
    .click();
  await page.getByRole("button", { name: "Bekerja", exact: true }).click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator(".public-stage")).toHaveAttribute(
    "data-motion",
    "active",
  );
  await page.getByRole("button", { name: "Jeda animasi", exact: true }).click();
  await expect(page.locator(".public-stage")).toHaveAttribute(
    "data-motion",
    "paused",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(
    page.getByRole("button", { name: "Aktifkan animasi", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await expect(page.locator(".public-catalogue button")).toHaveCount(7);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Kenali Knowledge", exact: true })
    .click();
  await expect(
    page
      .getByRole("complementary")
      .getByRole("heading", { name: "Knowledge", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/nix-public-mobile.png" });
  // A logged-in owner gets exactly the same static demo; no auto-fetch of their workspace.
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
  await page.reload();
  await expect(
    page.getByText("Simulasi visual · bukan aktivitas live", { exact: true }),
  ).toBeVisible();
  expect(apiRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test("public catalogue remains usable without WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = (() =>
      null) as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto("/public");
  await expect(page.locator(".public-catalogue button")).toHaveCount(7);
  await page.getByRole("button", { name: "Ruang CEO", exact: true }).click();
  await expect(
    page
      .getByRole("complementary")
      .getByRole("heading", { name: "Ruang pimpinan", exact: true }),
  ).toBeVisible();
});
