import { test, expect, type Page } from "@playwright/test";
async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("owner@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.NIX_E2E_PASSWORD!);
  await page.getByRole("button", { name: "Masuk ke workspace" }).click();
  await expect(
    page.getByRole("heading", { name: "Tempat ide mulai bekerja." }),
  ).toBeVisible();
}
test("compact 3D office renders seven role workspaces and employee tasks persist without fabricated status", async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  const models = new Set<string>();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.url().endsWith(".glb") && response.ok())
      models.add(response.url());
  });
  await login(page);
  await expect(page.locator('canvas[aria-label="Kantor 3D Nix"]')).toBeVisible({
    timeout: 60000,
  });
  await expect(
    page.getByText("Menyiapkan kantor 3D", { exact: true }),
  ).toHaveCount(0, { timeout: 60000 });
  expect(models.size).toBe(0);
  await expect(
    page.getByRole("button", { name: "Aktifkan gerakan avatar", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".office-nameplate")).toHaveCount(7);
  await expect(
    page.locator(".nameplate-state").filter({ hasText: "Unknown" }),
  ).toHaveCount(7);
  await page.screenshot({
    path: "test-results/office-desktop.png",
    animations: "disabled",
  });
  expect(
    (await context.cookies()).find((cookie) => cookie.name === "nix_session")
      ?.httpOnly,
  ).toBe(true);
  await page
    .getByRole("button", { name: "Perbesar kantor", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Perkecil kantor", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Pilih Researcher, Lead Researcher",
      exact: true,
    })
    .click();
  const drawer = page.getByRole("complementary");
  await expect(
    drawer.getByRole("heading", { name: "Researcher", exact: true }),
  ).toBeVisible();
  await expect(drawer.getByText("Unknown", { exact: true })).toBeVisible();
  await drawer
    .getByLabel("Mau Researcher kerjakan apa?")
    .fill(
      "Riset calon pelanggan website\nKumpulkan sumber publik dan siapkan draft.",
    );
  await drawer.getByRole("button", { name: "Beri tugas", exact: true }).click();
  await expect(drawer.getByRole("status")).toContainText("Tugas tersimpan");
  await expect(
    drawer
      .locator(".office-task")
      .filter({ hasText: "Riset calon pelanggan website" }),
  ).toBeVisible();
  await expect(drawer.getByText("Unknown", { exact: true })).toBeVisible();
  await page.screenshot({
    path: "test-results/office-employee-desktop.png",
    animations: "disabled",
  });
  await page.reload();
  await expect(page.locator(".office-nameplate")).toHaveCount(7, {
    timeout: 60000,
  });
  await expect(
    page.getByText("Menyiapkan kantor 3D", { exact: true }),
  ).toHaveCount(0, { timeout: 60000 });
  await page
    .getByRole("button", { name: "Buka ruang kerja Researcher", exact: true })
    .click();
  await expect(
    drawer
      .locator(".office-task")
      .filter({ hasText: "Riset calon pelanggan website" }),
  ).toBeVisible();
  await drawer.getByRole("button", { name: "Lihat semua" }).click();
  await page
    .getByRole("button", {
      name: "Tandai selesai: Riset calon pelanggan website",
      exact: true,
    })
    .click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "ditandai selesai",
    { timeout: 20000 },
  );
  await page.keyboard.press("Escape");
  await drawer
    .locator("summary")
    .filter({ hasText: "Aktivitas terbaru" })
    .click();
  await expect(
    drawer
      .locator(".office-activity")
      .filter({ hasText: "Bukan hasil eksekusi agent" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/office-mobile-employee.png",
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Tutup employee" }).click();
  await expect(page.getByRole("complementary")).toHaveCount(0);
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await expect(page.locator(".fallback-employee")).toHaveCount(7);
  await expect(page.getByText(/Tampilan 3D gagal dimuat/)).toHaveCount(0);
  await page.screenshot({
    path: "test-results/office-mobile-list.png",
    animations: "disabled",
  });
  await page.getByRole("button", { name: "3D Office", exact: true }).click();
  await expect(page.locator(".office-nameplate")).toHaveCount(7, {
    timeout: 60000,
  });
  await expect(
    page.getByText("Menyiapkan kantor 3D", { exact: true }),
  ).toHaveCount(0, { timeout: 60000 });
  await page.screenshot({
    path: "test-results/office-mobile-3d.png",
    animations: "disabled",
  });
  await page
    .locator('canvas[aria-label="Kantor 3D Nix"]')
    .evaluate((element) => {
      (element as HTMLCanvasElement)
        .getContext("webgl2")
        ?.getExtension("WEBGL_lose_context")
        ?.loseContext();
    });
  await expect(page.getByText(/Tampilan 3D gagal dimuat/)).toBeVisible();
  await expect(page.locator(".fallback-employee")).toHaveCount(7);
  await page.getByRole("button", { name: "Akun", exact: true }).click();
  await page.getByRole("button", { name: "Keluar", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});
test("WebGL unavailable falls back to functional employee workspace", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type === "webgl2" || type === "webgl") return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await login(page);
  await expect(page.locator(".fallback-employee")).toHaveCount(7);
  await page.getByRole("button", { name: "Buka Nix", exact: true }).click();
  await expect(
    page
      .getByRole("complementary")
      .getByRole("heading", { name: "Nix", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary").getByText("Unknown", { exact: true }),
  ).toBeVisible();
});
