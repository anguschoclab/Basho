/* eslint-disable @typescript-eslint/no-explicit-any */
// TEMPORARY live-validation spec for the interactive player-bout path —
// not committed. Validates the exact reproduction from the bug report:
// Confirm & Sim Bout -> pre-match overlay -> Begin Bout -> bout resolves.
import { test, expect } from "@playwright/test";
import { advanceToBasho, createNewGame, dismissOnboardingTour } from "./helpers";

test("Begin Bout on a pending player bout resolves it in the live game", async ({ page }) => {
  test.setTimeout(420000);
  await page.goto("/");
  await expect(page.locator("h1").first()).toContainText(/Basho/i, { timeout: 60000 });
  await createNewGame(page);
  await dismissOnboardingTour(page);
  await advanceToBasho(page);

  if (!page.url().includes("/basho")) {
    await page.goto("/basho");
  }

  const confirmBadge = page.getByText(/Confirm & Sim Bout/).first();
  await expect(confirmBadge).toBeVisible({ timeout: 20000 });

  const countResolved = () =>
    page.evaluate(() => {
      const w = (window as any).__BASHO_WORLD__;
      const b = w?.competition?.basho;
      if (!b) return -1;
      return b.matches.filter((m: any) => m.day === b.day && m.result).length;
    });
  const before = await countResolved();
  expect(before).toBeGreaterThanOrEqual(0);

  await confirmBadge.click();
  const beginBtn = page.getByRole("button", { name: /begin bout/i });
  await expect(beginBtn).toBeVisible({ timeout: 5000 });
  await beginBtn.click();

  await expect.poll(countResolved, { timeout: 15000 }).toBeGreaterThan(before);
  await expect(page.getByRole("dialog").first()).toBeVisible({ timeout: 10000 });
});
