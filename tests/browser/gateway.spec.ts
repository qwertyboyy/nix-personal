import { test, expect } from "@playwright/test";

test("Gateway check shows setup state, distinguishes read access from employee work, and expires old evidence", async ({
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
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("owner@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.NIX_E2E_PASSWORD!);
  await page.getByRole("button", { name: "Masuk ke workspace" }).click();
  await page
    .getByRole("button", { name: "Koneksi OpenClaw", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("status")).toHaveText(
    "OpenClaw belum disiapkan",
  );
  await dialog
    .getByRole("button", { name: "Periksa koneksi", exact: true })
    .click();
  await expect(
    dialog.getByText(/Token Gateway belum dikonfigurasi/),
  ).toBeVisible();
  await page.clock.install();
  let checks = 0;
  await page.route("**/api/integrations/openclaw/check", async (route) => {
    checks++;
    const checkedAt = new Date().toISOString();
    await route.fulfill({
      json: {
        integration: {
          status: checks === 1 ? "PAIRING_REQUIRED" : "CONNECTED",
          note: "Fixture: read-only probe accepted.",
          agentId: "main",
          serverVersion: "2026.10.7",
          protocol: 4,
          deviceId: "a".repeat(64),
          ...(checks === 1
            ? {
                pairingRequestId: "12345678-1234-4321-9876-123456789abc",
                failedMethod: "connect",
              }
            : {}),
          checkedAt,
          validUntil: new Date(Date.now() + 60000).toISOString(),
          executionEnabled: false,
        },
      },
    });
  });
  await dialog
    .getByRole("button", { name: "Periksa koneksi", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Pairing Gateway diperlukan",
  );
  await expect(
    dialog.getByText("12345678-1234-4321-9876-123456789abc", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText("a".repeat(64), { exact: true })).toBeVisible();
  await dialog
    .getByRole("button", { name: "Periksa koneksi", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Gateway terverifikasi · baca",
  );
  await expect(
    dialog.getByText("Belum diaktifkan", { exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(61000);
  await expect(dialog.getByRole("status")).toHaveText(
    "Koneksi perlu diperiksa ulang",
  );
  await page.screenshot({
    path: "test-results/openclaw-connection.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Buka ruang kerja Nix", exact: true })
    .click();
  await expect(
    page.getByRole("complementary").getByText("Unknown", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Tutup employee" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Koneksi OpenClaw", exact: true }),
  ).toBeVisible();
});
