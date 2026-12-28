import { test, expect } from "@playwright/test";
test("contextual employee workspace supports profile, task editing, kanban and approval review", async ({
  page,
}) => {
  test.setTimeout(90000);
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
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await page
    .getByRole("button", { name: "Buka ruang kerja Analyst", exact: true })
    .click();
  const drawer = page.getByRole("complementary");
  await drawer
    .locator("summary")
    .filter({ hasText: "Profil & tanggung jawab" })
    .click();
  await drawer
    .getByRole("button", { name: "Edit profil", exact: true })
    .click();
  await drawer.getByLabel("Nama employee").fill("Analysis Desk");
  await drawer.getByLabel("Departemen").selectOption("Analysis");
  await drawer
    .getByRole("button", { name: "Simpan profil", exact: true })
    .click();
  await expect(
    drawer.getByRole("heading", { name: "Analysis Desk", exact: true }),
  ).toBeVisible();
  await drawer
    .getByLabel("Mau Analysis Desk kerjakan apa?")
    .fill("Penawaran website komunitas");
  await drawer.getByRole("button", { name: "Beri tugas", exact: true }).click();
  await drawer
    .locator(".office-task")
    .filter({ hasText: "Penawaran website komunitas" })
    .click();
  let dialog = page.getByRole("dialog").last();
  await dialog.getByRole("button", { name: "Edit tugas", exact: true }).click();
  await dialog
    .getByLabel("Judul tugas", { exact: true })
    .fill("Penawaran website kampus");
  await dialog
    .getByRole("combobox", { name: "Prioritas", exact: true })
    .selectOption("URGENT");
  await dialog
    .getByLabel("Deadline (opsional)", { exact: true })
    .fill("2026-12-02T10:30");
  await dialog
    .getByRole("button", { name: "Simpan perubahan", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toContainText(
    "Perubahan tugas tersimpan",
  );
  await dialog
    .getByLabel("Status baru (manual)", { exact: true })
    .selectOption("REVIEW");
  await dialog
    .getByRole("button", { name: "Terapkan status", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toContainText("Status diperbarui");
  await dialog
    .getByRole("button", { name: "Siapkan draft tindakan", exact: true })
    .click();
  await dialog
    .getByLabel("Email tujuan", { exact: true })
    .fill("prospect@example.test");
  await dialog
    .getByLabel("Isi draft", { exact: true })
    .fill(
      "Halo, berikut draft penawaran pengembangan website kampus untuk ditinjau.",
    );
  await dialog
    .getByRole("button", { name: "Ajukan persetujuan", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toContainText(
    "Draft masuk Approval Center",
  );
  await page.keyboard.press("Escape");
  await drawer.getByRole("button", { name: "Lihat semua" }).click();
  await page.getByRole("button", { name: "Kanban", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Kolom Review", exact: true }),
  ).toContainText("Penawaran website kampus");
  await page
    .getByRole("combobox", { name: "Employee tugas", exact: true })
    .selectOption("UNASSIGNED");
  await expect(page.getByRole("region", { name: "Kolom Review", exact: true })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Kolom Review", exact: true }),
  ).not.toContainText("Penawaran website kampus");
  await page
    .getByRole("combobox", { name: "Employee tugas", exact: true })
    .selectOption("business-analyst");
  await expect(
    page.getByRole("region", { name: "Kolom Review", exact: true }),
  ).toContainText("Penawaran website kampus");
  await page.keyboard.press("Escape");
  await drawer.locator("summary").filter({ hasText: "Persetujuan" }).click();
  await drawer
    .locator(".approval-card")
    .filter({ hasText: "Penawaran website kampus" })
    .click();
  dialog = page.getByRole("dialog").last();
  await expect(
    dialog.getByRole("button", { name: "Setujui draft", exact: true }),
  ).toBeDisabled();
  await dialog
    .getByRole("checkbox", {
      name: "Saya sudah meninjau tujuan dan isi draft ini.",
    })
    .check();
  await dialog
    .getByRole("button", { name: "Setujui draft", exact: true })
    .click();
  await expect(
    drawer.getByRole("status").filter({ hasText: "Persetujuan dicatat" }),
  ).toBeVisible();
  await expect(drawer.getByText("Unknown", { exact: true })).toBeVisible();
});
