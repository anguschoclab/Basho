// Browser-level regression for the interactive player-bout path:
// Confirm & Sim Bout -> pre-match overlay -> Begin Bout must resolve the
// bout in the live world (previously a silent dead end — the unit seam
// only asserted the callback fired). Advance logic is probe-verified:
// the first post-wizard click drops while the worker syncs, and the week
// fast-forward resolves several basho days in a single tick.
import { test, expect } from "@playwright/test";
import type { WorldState } from "@/engine/types/world";

declare global {
  interface Window {
    /** Debug handle the app exposes on window for e2e probing. */
    __BASHO_WORLD__?: WorldState;
  }
}
import { createNewGame, dismissOnboardingTour, readLiveWorldMeta } from "./helpers";

test("Begin Bout on a pending player bout resolves it in the live game", async ({ page }) => {
  test.setTimeout(420000);
  await page.goto("/");
  await expect(page.locator("h1").first()).toContainText(/Basho/i, { timeout: 60000 });
  await createNewGame(page);
  await dismissOnboardingTour(page);

  // Probe-verified advance: the first post-wizard click is dropped while the
  // worker syncs; a landed Week click jumps interim -> active_basho directly.
  // Poll-click with generous gaps instead of the shared helper's 700ms cadence.
  const weekBtn = page
    .getByRole("button", { name: /Progress simulation by one full week/i })
    .first();
  for (let i = 0; i < 20; i++) {
    const meta = await readLiveWorldMeta(page);
    if (meta?.cyclePhase === "active_basho") break;
    if (await weekBtn.isVisible().catch(() => false)) {
      await weekBtn.click().catch(() => {});
    }
    await page.waitForTimeout(2000);
  }
  const meta = await readLiveWorldMeta(page);
  expect(meta?.cyclePhase, "world reaches active_basho").toBe("active_basho");

  // The week fast-forward resolves several basho days in one worker tick;
  // the UI world can read mid-transition with phase flipped but the basho
  // object not yet materialized. Poll until the card exists.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const w = window.__BASHO_WORLD__;
          return w?.competition?.basho ? w.competition.basho.matches?.length ?? 0 : 0;
        }),
      { timeout: 30000 }
    )
    .toBeGreaterThan(0);

  // SPA client-side navigation — page.goto would full-reload and the app
  // would reboot from a stale autosave, losing the live in-memory world.
  await page.getByRole("link", { name: /current basho/i }).first().click();
  const confirmBadge = page.getByText(/Confirm & Sim Bout/).first();
  await expect(confirmBadge).toBeVisible({ timeout: 20000 });

  const countResolved = () =>
    page.evaluate(() => {
      const w = window.__BASHO_WORLD__;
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
  console.log(`[validate] resolved count ${before} -> ${await countResolved()} after Begin Bout`);
});
