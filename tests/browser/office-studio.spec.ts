import { test, expect } from "@playwright/test";
import { SESSION_COOKIE } from "../../apps/backend/src/auth.ts";
import type { WorkspaceSnapshot, MeetingSummary } from "@nix/shared";

test("seven role office has seated work, evidence-based meeting seats, and a downloadable knowledge vault", async ({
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
  let meeting: MeetingSummary | null = null;
  let expiresFast = false;
  let meetingLive = false;
  // These browser-only event fixtures test presentation; backend evidence/transactions are covered by office.test.ts.
  await page.route("**/api/workspace", async (route) => {
    const response = await route.fetch();
    const data = (await response.json()) as WorkspaceSnapshot;
    data.office!.roles = data.office!.roles.map((r) =>
      r.key === "research"
        ? {
            ...r,
            status: "WORKING",
            evidenceExpiresAt: new Date(Date.now() + 60000).toISOString(),
            task: {
              id: "fixture-research",
              title: "Riset dokumentasi resmi",
              status: "IN_PROGRESS",
              executionState: "RUNNING",
            },
          }
        : r,
    );
    data.office!.meetings = meeting
      ? [
          {
            ...meeting,
            live: meetingLive,
            evidenceExpiresAt: new Date(
              Date.now() + (expiresFast ? 700 : 60000),
            ).toISOString(),
            executionState: meetingLive ? "RUNNING" : "QUEUED",
            status: meetingLive ? "IN_PROGRESS" : "ASSIGNED",
          },
        ]
      : [];
    await route.fulfill({ response, json: data });
  });
  await page.route("**/api/office/meetings", async (route) => {
    const input = route.request().postDataJSON();
    expect(input.participants.length).toBeGreaterThanOrEqual(2);
    expect(input.clientRequestId).toMatch(/^[a-f0-9-]{36}$/);
    meeting = {
      id: "fixture-meeting",
      topic: input.topic,
      agenda: input.agenda,
      participants: input.participants,
      taskId: "fixture-briefing",
      status: "ASSIGNED",
      executionState: "QUEUED",
      live: false,
      createdAt: new Date().toISOString(),
    };
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ taskId: meeting.taskId, meetingId: meeting.id }),
    });
  });
  await page.goto("/");
  await expect(page.locator(".office-nameplate")).toHaveCount(7, {
    timeout: 60000,
  });
  await expect(
    page.getByText("Menyiapkan kantor 3D", { exact: true }),
  ).toHaveCount(0, { timeout: 60000 });
  const researcher = page.getByRole("button", {
    name: "Pilih Researcher, Lead Researcher",
    exact: true,
  });
  await expect(researcher).toHaveAttribute("data-pose", "seated");
  await expect(researcher).toHaveAttribute("data-location", "desk");
  await page.screenshot({ path: "test-results/office-studio-overview.png" });
  await expect(
    page.getByRole("button", {
      name: "Pilih Knowledge, Second Brain & Knowledge Manager",
      exact: true,
    }),
  ).toHaveAttribute("data-pose", "standing");
  await researcher.click();
  await expect(
    page
      .getByRole("complementary")
      .getByText("Research Assistant", { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/office-working-seated.png" });
  await page
    .getByRole("button", { name: "Tutup employee", exact: true })
    .click();
  await page.getByRole("button", { name: "Ruang rapat", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Belum ada briefing tercatat", { exact: true }),
  ).toBeVisible();
  await dialog.getByLabel("Topik briefing").fill("Strategi layanan dan konten");
  await dialog
    .getByLabel("Agenda & data pendukung")
    .fill(
      "Bandingkan dua usulan paket dan ide konten berdasarkan brief pemilik yang sudah tersedia.",
    );
  await dialog
    .getByRole("button", { name: "Jalankan briefing", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toContainText(
    "Briefing masuk antrean",
  );
  await expect(dialog.locator(".meeting-record")).toContainText(
    "Strategi layanan dan konten",
  );
  await expect(
    page.locator('.office-nameplate[data-location="meeting"]'),
  ).toHaveCount(0);
  await page.screenshot({ path: "test-results/office-meeting-agenda.png" });
  await dialog.getByRole("button", { name: "Tutup dialog" }).click();
  meetingLive = true;
  await page
    .getByRole("button", { name: "Perbarui data", exact: true })
    .click();
  await expect(
    page.locator('.office-nameplate[data-location="meeting"]'),
  ).toHaveCount(3);
  await page.screenshot({
    path: "test-results/office-meeting-live-fixture.png",
  });
  expiresFast = true;
  await page
    .getByRole("button", { name: "Perbarui data", exact: true })
    .click();
  await expect(
    page.locator('.office-nameplate[data-location="meeting"]'),
  ).toHaveCount(0, { timeout: 5000 });
  meetingLive = false;
  await page.getByRole("button", { name: "Knowledge", exact: true }).click();
  await expect(
    dialog.getByText("Isi empat catatan pertama", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Tutup dialog" }).focus();
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("link", { name: "Unduh template Obsidian" }),
  ).toBeFocused();
  const downloadEvent = page.waitForEvent("download");
  await dialog.getByRole("link", { name: "Unduh template Obsidian" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("nix-obsidian-starter.zip");
  await download.saveAs("test-results/nix-obsidian-starter.zip");
  await expect(dialog.locator(".vault-folders article")).toHaveCount(9);
  await page.screenshot({ path: "test-results/office-knowledge-center.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    dialog.getByRole("link", { name: "Unduh template Obsidian" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/office-knowledge-mobile.png" });
  await dialog.getByRole("button", { name: "Tutup dialog" }).click();
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await expect(page.locator(".fallback-employee")).toHaveCount(7);
  await page
    .getByRole("button", { name: "Buka Knowledge", exact: true })
    .click();
  await expect(
    page
      .getByRole("complementary")
      .getByText("Second Brain & Knowledge Manager", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("complementary")
    .getByLabel("Mau Knowledge kerjakan apa?")
    .fill("Ringkas catatan teknis yang diberikan pemilik.");
  await page.getByRole("button", { name: "Beri tugas", exact: true }).click();
  await expect(
    page.getByRole("complementary").getByRole("status"),
  ).toContainText("Tugas tersimpan");
  await page.screenshot({ path: "test-results/office-role-mobile.png" });
  expect(errors).toEqual([]);
});
