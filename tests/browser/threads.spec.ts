import { test, expect } from "@playwright/test";
import { SESSION_COOKIE } from "../../apps/backend/src/auth.ts";

test("Threads policies are public and the employee panel distinguishes setup, sourced results and deletion", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto(
    "/integrations/threads/result?outcome=error&reason=APP_TOKEN_FAILED",
  );
  await expect(page.getByRole("status")).toContainText("APP_TOKEN_FAILED");
  await expect(
    page.getByText(/Backend gagal memperoleh token aplikasi/),
  ).toBeVisible();
  await page.goto(
    "/integrations/threads/result?outcome=error&reason=__proto__",
  );
  await expect(page.getByRole("status")).toContainText("UNKNOWN");
  await page.goto("/privacy");
  await expect(
    page.getByRole("heading", { name: "Kebijakan privasi Nix Workspace" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "hanifsalmizah0@gmail.com" }),
  ).toHaveAttribute("href", "mailto:hanifsalmizah0@gmail.com");
  await page.goto("/data-deletion");
  await expect(
    page.getByRole("heading", { name: "Penghapusan data Threads" }),
  ).toBeVisible();
  await expect(page.getByText(/backup lama secara otomatis/)).toBeVisible();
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
  await page.goto("/#threads");
  const section = page.locator("#threads");
  await expect(
    section.getByRole("button", { name: "Hubungkan Threads", exact: true }),
  ).toBeDisabled();
  await expect(
    section.getByText(/Setup Threads pada server belum selesai/),
  ).toBeVisible();

  // These responses exercise UI only, not a claim of live Meta approval/credentials.
  let disconnected = false;
  let statusReads = 0;
  let oauthStarts = 0;
  let disconnectCalls = 0;
  await page.route("**/api/integrations/threads", async (route) => {
    statusReads++;
    return route.fulfill({
      json: {
        configured: true,
        connected: !disconnected,
        username: disconnected ? null : "fixture_account",
        expiresAt: null,
        verifiedAt: new Date().toISOString(),
        reconnectRequired: false,
        grantedScopes: disconnected
          ? []
          : ["threads_basic", "threads_keyword_search"],
        publicSearchApproval: "NOT_VERIFIED",
      },
    });
  });
  await page.route("**/api/integrations/threads/connect", async (route) => {
    oauthStarts++;
    await route.fulfill({
      status: 503,
      json: { error: "Fixture: login gagal dimulai." },
    });
  });
  let empty = false;
  await page.route("**/api/integrations/threads/posts", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.mode).toBe("KEYWORD");
    expect(body.query).toBe("butuh website");
    await route.fulfill({
      json: {
        mode: "KEYWORD",
        after: null,
        notice: "Fixture: cakupan pencarian mengikuti izin Meta.",
        posts: empty
          ? []
          : [
              {
                id: "fixture-post",
                username: "prospect_fixture",
                text: "Butuh website <script>window.__threadsXss = true</script>",
                permalink:
                  "https://www.threads.com/@prospect_fixture/post/example",
                timestamp: "2026-11-08T00:00:00Z",
              },
            ],
      },
    });
  });
  await page.route("**/api/integrations/threads/disconnect", async (route) => {
    disconnectCalls++;
    disconnected = true;
    await route.fulfill({ json: { ok: true } });
  });
  await page.reload();
  await expect(
    section.getByText(/Terhubung sebagai @fixture_account/),
  ).toBeVisible();
  const previousReads = statusReads;
  await section
    .getByRole("button", { name: "Cek status koneksi", exact: true })
    .click();
  await expect(
    section.getByText(/Koneksi tersimpan masih aktif/),
  ).toBeVisible();
  expect(statusReads).toBeGreaterThan(previousReads);
  expect(oauthStarts).toBe(0);
  await section
    .getByRole("button", { name: "Ubah akun atau izin", exact: true })
    .click();
  const confirmation = section.getByRole("group", {
    name: "Konfirmasi perubahan koneksi",
  });
  await expect(confirmation).toBeVisible();
  expect(oauthStarts).toBe(0);
  await confirmation
    .getByRole("button", { name: "Batal", exact: true })
    .click();
  await expect(confirmation).toHaveCount(0);
  await section
    .getByRole("button", { name: "Ubah akun atau izin", exact: true })
    .click();
  await confirmation
    .getByRole("button", { name: "Lanjutkan login Meta", exact: true })
    .click();
  await expect(section.getByRole("alert")).toContainText(
    "Fixture: login gagal dimulai.",
  );
  expect(oauthStarts).toBe(1);
  await expect(
    section.getByText(/Terhubung sebagai @fixture_account/),
  ).toBeVisible();
  await confirmation
    .getByRole("button", { name: "Batal", exact: true })
    .click();
  await expect(
    section.getByText(/Advanced Access belum diverifikasi Nix/),
  ).toBeVisible();
  await section.getByLabel("Kata kunci Threads").fill("butuh website");
  await section
    .getByRole("button", { name: "Cari posting", exact: true })
    .click();
  await expect(section.getByText(/Butuh website <script>/)).toBeVisible();
  await expect(
    section.getByRole("link", { name: "Buka sumber di Threads ↗" }),
  ).toHaveAttribute(
    "href",
    "https://www.threads.com/@prospect_fixture/post/example",
  );
  expect(await page.evaluate(() => "__threadsXss" in window)).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(section.getByLabel("Kata kunci Threads")).toBeVisible();
  await page.screenshot({
    path: "test-results/threads-panel-mobile.png",
    animations: "disabled",
  });
  empty = true;
  await section
    .getByRole("button", { name: "Cari posting", exact: true })
    .click();
  await expect(
    section.getByText(/Tidak ada posting yang dikembalikan API/),
  ).toBeVisible();
  await section
    .getByRole("button", { name: "Hapus koneksi & data Threads", exact: true })
    .click();
  await expect(confirmation).toBeVisible();
  expect(disconnectCalls).toBe(0);
  await confirmation
    .getByRole("button", { name: "Batal", exact: true })
    .click();
  expect(disconnectCalls).toBe(0);
  await section
    .getByRole("button", { name: "Hapus koneksi & data Threads", exact: true })
    .click();
  await confirmation
    .getByRole("button", { name: "Ya, hapus koneksi", exact: true })
    .click();
  await expect(
    section.getByText(/Koneksi dan token telah dihapus dari Nix/),
  ).toBeVisible();
  await expect(
    section.getByRole("button", { name: "Hubungkan Threads", exact: true }),
  ).toBeEnabled();
  await expect(section.getByLabel("Kata kunci Threads")).toHaveCount(0);
  expect(disconnectCalls).toBe(1);
});
