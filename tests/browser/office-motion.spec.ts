import { test, expect } from "@playwright/test";
import { SESSION_COOKIE } from "../../apps/backend/src/auth.ts";
import { PerspectiveCamera, Vector3 } from "three";
import {
  overviewCamera,
  overviewTarget,
} from "../../apps/dashboard/components/office/layout";

test("avatar motion is visible, can be paused, and follows reduced-motion without inventing status", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.context().addCookies([
    {
      name: SESSION_COOKIE,
      value: process.env.NIX_E2E_SESSION_TOKEN!,
      url: "http://127.0.0.1:3100",
      httpOnly: true,
      sameSite: "Strict",
    },
  ]);
  await page.goto("/");
  const canvas = page.locator('canvas[aria-label="Kantor 3D Nix"]');
  await expect(page.locator(".office-nameplate")).toHaveCount(7, {
    timeout: 60000,
  });
  await expect(
    page.getByText("Menyiapkan kantor 3D", { exact: true }),
  ).toHaveCount(0, { timeout: 60000 });
  await expect(page.locator(".office-stage")).toHaveAttribute(
    "data-motion",
    "active",
  );
  const before = await canvas.screenshot();
  await page.waitForTimeout(600);
  const after = await canvas.screenshot();
  expect(before.equals(after)).toBe(false);
  await page
    .getByRole("button", { name: "Jeda gerakan avatar", exact: true })
    .click();
  await expect(page.locator(".office-stage")).toHaveAttribute(
    "data-motion",
    "paused",
  );
  await page.waitForTimeout(300);
  const paused = await canvas.screenshot();
  await page.waitForTimeout(500);
  expect(paused.equals(await canvas.screenshot())).toBe(true);
  await page.screenshot({
    path: "test-results/office-simple-animated.png",
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Aktifkan gerakan avatar", exact: true })
    .click();
  await expect(page.locator(".office-stage")).toHaveAttribute(
    "data-motion",
    "active",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".office-stage")).toHaveAttribute(
    "data-motion",
    "reduced",
  );
  await expect(
    page.getByRole("button", { name: "Aktifkan gerakan avatar", exact: true }),
  ).toBeDisabled();
  await expect(
    page.locator(".nameplate-state").filter({ hasText: "Unknown" }),
  ).toHaveCount(7);
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const camera = new PerspectiveCamera(38, box!.width / box!.height, 0.1, 160);
  camera.position.set(...overviewCamera);
  camera.lookAt(...overviewTarget);
  camera.updateMatrixWorld();
  const desk = new Vector3(-10.3, 0.06, -3.6).project(camera);
  const hit = {
    x: box!.x + ((desk.x + 1) * box!.width) / 2,
    y: box!.y + ((1 - desk.y) * box!.height) / 2,
  };
  await page.mouse.move(hit.x, hit.y);
  await expect
    .poll(() => page.evaluate(() => document.body.style.cursor))
    .toBe("pointer");
  await page.mouse.click(
    box!.x + ((desk.x + 1) * box!.width) / 2,
    box!.y + ((1 - desk.y) * box!.height) / 2,
  );
  await expect(
    page
      .getByRole("complementary")
      .getByRole("heading", { name: "Nix", exact: true }),
  ).toBeVisible();
});
