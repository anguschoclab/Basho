import { test, expect, type Page } from "@playwright/test";
import LZString from "lz-string";
import {
  createNewGame,
  dismissOnboardingTour,
  resolveCrisisIfPresent,
  sendWorkerCommand,
  setWorldSeed,
  waitForWorkerIdle,
} from "./helpers";
import type { WorldState } from "@/engine/types/world";
import type { useGameStore } from "@/state/stores/gameStore";

declare global {
  interface Window {
    __BASHO_WORLD__?: WorldState;
    __BASHO_STORE__?: typeof useGameStore;
    __REJECTIONS__?: string[];
  }
}



/** NOTE: page.waitForFunction's signature is (fn, arg, options). Passing the
 * options object as the SECOND argument silently treats it as `arg` and the
 * wait falls back to the 30s default — every wait below passes `null` or the
 * real argument explicitly. */

// Both local helpers delegate to the shared full-predicate versions: idle is
// the complete sync-machine convergence wait (no tick, no queued tick, no
// in-flight sync, no unapplied worker world, revisions converged) and send
// gates admission on it, so commands cannot be dropped by a pending tick.
async function send(page: Page, command: import("@/engine/worker/types").EngineCommand) {
  await sendWorkerCommand(page, command);
}

async function idle(page: Page, ms = 60000) {
  await waitForWorkerIdle(page, { timeout: ms });
}

test("cultural flow: policy, consultation, rejection, scheduling, birthday execution, and reload", async ({
  page,
}) => {
  test.setTimeout(300000);
  await page.goto("/");
  await expect(page.locator("h1").first()).toContainText(/Basho/i, { timeout: 60000 });
  await setWorldSeed(page, "culture-e2e-v30");
  await createNewGame(page);
  await dismissOnboardingTour(page);
  console.log("[culture-e2e] game created");

  const fixture = await page.evaluate(() => {
    const w = window.__BASHO_WORLD__;
    if (!w) throw new Error("no live world");
    const heyaId = w.playerHeyaId;
    if (!heyaId) throw new Error("no player heya in live world");
    const heya = w.heyas.get(heyaId);
    if (!heya) throw new Error("player heya missing from map");
    const rikishi = [...w.rikishi.values()].filter(
      (r) => r.heyaId === heyaId && r.personId && !r.isRetired
    );
    const dayOfYear = (month: number, day: number) => {
      const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      return days.slice(0, month - 1).reduce((a, b) => a + b, 0) + day;
    };
    const todayDoy = dayOfYear(w.calendar?.month ?? 1, w.calendar?.currentDay ?? 1);
    let best: {
      diff: number;
      personId: string;
      rikishiId: string;
      shikona: string;
      birthDate: { month: number; day: number };
      targetDate: { year: number; month: number; day: number };
    } | null = null;
    for (const r of rikishi) {
      if (!r.personId) continue;
      const person = w.personIdentities?.get?.(r.personId);
      if (!person) continue;
      let diff = dayOfYear(person.birthDate.month, person.birthDate.day) - todayDoy;
      if (diff < 0) diff += 365;
      if (!best || diff < best.diff) {
        best = {
          diff,
          personId: person.id,
          rikishiId: r.id,
          shikona: r.shikona,
          birthDate: person.birthDate,
          targetDate: {
            year: (w.calendar?.year ?? 2026) + (diff + todayDoy > 365 ? 1 : 0),
            month: person.birthDate.month,
            day: person.birthDate.day,
          },
        };
      }
    }
    return {
      heyaId,
      heyaFunds: heya.funds,
      target: best,
      calendar: { year: w.calendar?.year, month: w.calendar?.month, day: w.calendar?.currentDay },
    };
  });
  if (!fixture.target) {
    throw new Error("player roster has a person identity with an upcoming birthday");
  }
  const birthdayTarget = fixture.target;
  expect(
    birthdayTarget.diff,
    "fixed cultural fixture crosses a birthday within ten days"
  ).toBeLessThanOrEqual(10);
  console.log(
    "[culture-e2e] fixture",
    JSON.stringify({
      diff: birthdayTarget.diff,
      target: birthdayTarget.targetDate,
      cal: fixture.calendar,
    })
  );

  // Stable-level policy is saved through the real UI control, not injected state.
  await page.goto("/stable");
  await page.getByRole("tab", { name: /Health/i }).click();
  const healthPanel = page.getByRole("tabpanel", { name: /Health/i });
  await expect(healthPanel.getByText("Fortune & Tradition")).toBeVisible({ timeout: 15000 });
  await page.getByLabel("Ritual observance").selectOption("traditional");
  await page.getByLabel("Weekly cultural budget").fill("250000");
  await page.getByRole("button", { name: "Save policy" }).click();
  console.log("[culture-e2e] policy save clicked");
  await page.waitForFunction(
    () => {
      const w = window.__BASHO_STORE__?.getState?.().workerWorld ?? window.__BASHO_WORLD__ ?? null;
      const heyaId = w?.playerHeyaId;
      return (heyaId ? w?.narrative.culture?.heyas?.[heyaId] : undefined)?.ritualPolicy?.weeklyBudgetYen === 250000;
    },
    null,
    { timeout: 20000 }
  );
  console.log("[culture-e2e] policy applied");

  await send(page, {
    type: "CONSULT_URANAI",
    heyaId: fixture.heyaId,
    targetPersonId: birthdayTarget.personId,
    tradition: "western",
  });
  await page.waitForFunction(
    (personId) => {
      const w = window.__BASHO_STORE__?.getState?.().workerWorld ?? window.__BASHO_WORLD__ ?? null;
      const heyaId = w?.playerHeyaId;
      return Object.values((heyaId ? w?.narrative.culture?.heyas?.[heyaId] : undefined)?.readings ?? {}).some(
        (r) => r.personId === personId
      );
    },
    birthdayTarget.personId,
    { timeout: 20000 }
  );
  console.log("[culture-e2e] consultation applied");

  // A same-period retry is rejected through the worker feedback channel and does not charge again.
  // GlobalErrorBanner consumes commandRejected within one render frame (toast
  // + reset), so polling the store value races — capture transient rejections
  // through zustand subscribe instead.
  await page.evaluate(() => {
    const store = window.__BASHO_STORE__;
    if (!store) throw new Error("no live store");
    window.__REJECTIONS__ = [];
    store.subscribe?.((state) => {
      if (state?.commandRejected) {
        window.__REJECTIONS__?.push(
          state.commandRejected
        );
      }
    });
  });
  await send(page, {
    type: "CONSULT_URANAI",
    heyaId: fixture.heyaId,
    targetPersonId: birthdayTarget.personId,
    tradition: "western",
  });
  await page.waitForFunction(
    () =>
      (window.__REJECTIONS__ ?? []).some((r) =>
        r.includes("CONSULT_URANAI")
      ),
    null,
    { timeout: 20000 }
  );
  const afterReject = await page.evaluate((heyaId) => {
    const w = window.__BASHO_STORE__?.getState?.().workerWorld ?? window.__BASHO_WORLD__ ?? null;
    const heya = w?.heyas.get(heyaId);
    return {
      funds: heya?.funds,
      payments: Object.keys((heyaId ? w?.narrative.culture?.heyas?.[heyaId] : undefined)?.payments ?? {}).length,
    };
  }, fixture.heyaId);
  expect(afterReject.payments).toBe(1);
  expect(afterReject.funds).toBe(fixture.heyaFunds - 30000);
  console.log("[culture-e2e] rejection verified");

  // Schedule the birthday observance for the real birthday, then prove it survives reload.
  await send(page, {
    type: "SCHEDULE_CULTURAL_EVENT",
    heyaId: fixture.heyaId,
    targetPersonId: birthdayTarget.personId,
    eventKind: "birthday",
    date: birthdayTarget.targetDate,
  });
  await page.waitForFunction(
    (personId) => {
      const w = window.__BASHO_STORE__?.getState?.().workerWorld ?? window.__BASHO_WORLD__ ?? null;
      const heyaId = w?.playerHeyaId;
      return Object.values((heyaId ? w?.narrative.culture?.heyas?.[heyaId] : undefined)?.scheduledActions ?? {}).some(
        (a) => a.targetPersonId === personId && a.status === "scheduled"
      );
    },
    birthdayTarget.personId,
    { timeout: 20000 }
  );
  console.log("[culture-e2e] event scheduled");

  // The autosave captures the reducer world, which lags the worker through
  // startTransition-starved syncs, and the save itself is debounced 1.5s plus
  // multi-MB serialization time. Post-hydration saves land in IndexedDB (not
  // localStorage), so poll the IDB backend until the scheduled action is
  // provably persisted before reloading.
  const readIdbAutosave = () =>
    page.evaluate(
      () =>
        new Promise<string | null>((res) => {
          const req = indexedDB.open("basho-saves", 1);
          req.onsuccess = () => {
            try {
              const get = req.result
                .transaction("kv", "readonly")
                .objectStore("kv")
                .get("basho_save_autosave");
              get.onsuccess = () => res((get.result as string) ?? null);
              get.onerror = () => res(null);
            } catch {
              res(null);
            }
          };
          req.onerror = () => res(null);
        })
    );
  const autosaveDeadline = Date.now() + 45000;
  let persisted = false;
  while (Date.now() < autosaveDeadline) {
    const raw = await readIdbAutosave();
    if (raw) {
      const json = raw.startsWith("lz16:") ? LZString.decompressFromUTF16(raw.slice(5)) : raw;
      try {
        const saved = JSON.parse(json);
        const rows =
          saved?.world?.narrative.culture?.heyas?.[fixture.heyaId]?.scheduledActions ?? {};
        if (
          Object.values(rows as Record<string, { targetPersonId?: string; status?: string }>).some(
            (a) => a.targetPersonId === birthdayTarget.personId && a.status === "scheduled"
          )
        ) {
          persisted = true;
          break;
        }
      } catch {
        // partial/rotating write — keep polling
      }
    }
    await page.waitForTimeout(1500);
  }
  expect(persisted, "scheduled observance is captured in the autosave before reload").toBe(true);
  console.log("[culture-e2e] autosave captured");
  await page.goto("/stable");
  await page.waitForFunction(
    () =>
      typeof window.__BASHO_WORLD__?.dayIndexGlobal ===
      "number",
    null,
    { timeout: 20000 }
  );
  await page.getByRole("tab", { name: /Health/i }).click();
  const reloadedPanel = page.getByRole("tabpanel", { name: /Health/i });
  await expect(reloadedPanel.getByText("Fortune & Tradition")).toBeVisible({ timeout: 15000 });
  await expect(reloadedPanel.getByText(/Scheduled observances/i)).toBeVisible();
  await expect(reloadedPanel.getByText(/birthday/i).first()).toBeVisible();
  console.log("[culture-e2e] reload persistence verified, advancing to birthday");

  // Advance exactly to the birthday. The due scheduled action and the automatic
  // birthday observance must both fire once through fast advancement.
  for (let guard = 0; guard < 15; guard++) {
    const done = await page.evaluate((targetDate) => {
      const w = window.__BASHO_STORE__?.getState?.().workerWorld ?? window.__BASHO_WORLD__ ?? null;
      return (
        (w?.calendar?.year ?? 0) > targetDate.year ||
        ((w?.calendar?.year ?? 0) === targetDate.year &&
          ((w?.calendar?.month ?? 0) > targetDate.month ||
            ((w?.calendar?.month ?? 0) === targetDate.month &&
              (w?.calendar?.currentDay ?? 0) >= targetDate.day)))
      );
    }, birthdayTarget.targetDate);
    if (done) break;
    await idle(page);
    await resolveCrisisIfPresent(page);
    await page.evaluate(() => {
      // Decision reads come from the worker-backed copy — the worker owns the
      // queue; the UI world can lag a sync behind it.
      const w = window.__BASHO_STORE__?.getState?.().workerWorld ?? window.__BASHO_WORLD__;
      const store = window.__BASHO_STORE__;
      const sendCmd = store?.getState?.().sendCommand;
      sendCmd?.({ type: "RESUME_SIM" });
      for (const d of w?.decisions.pendingDecisions ?? []) {
        if (d?.required && d?.options?.[0]?.id) {
          sendCmd?.({ type: "RESOLVE_LOOP_DECISION", decisionId: d.id, optionId: d.options[0].id });
        }
      }
    });
    await idle(page);
    await send(page, { type: "TICK_MULTIPLE_DAYS", days: 1 });
    await idle(page);
    console.log("[culture-e2e] tick iteration", guard);
  }

  await page.waitForFunction(
    ({ personId, heyaId }: { personId: string; heyaId: string }) => {
      const w = window.__BASHO_STORE__?.getState?.().workerWorld ?? window.__BASHO_WORLD__ ?? null;
      const culture = (heyaId ? w?.narrative.culture?.heyas?.[heyaId] : undefined);
      const actions = Object.values(culture?.scheduledActions ?? {}) as Array<{
        targetPersonId?: string;
        status?: string;
      }>;
      const scheduled = actions.find((a) => a.targetPersonId === personId);
      const birthdayReceipt = Object.keys(culture?.receipts ?? {}).some((key) =>
        key.startsWith(`auto:birthday:${personId}:`)
      );
      return scheduled?.status === "completed" && birthdayReceipt;
    },
    { personId: birthdayTarget.personId, heyaId: fixture.heyaId },
    { timeout: 20000 }
  );
  console.log("[culture-e2e] birthday execution verified");

  const finalSnap = await page.evaluate(
    ({ heyaId, personId }) => {
      const w = window.__BASHO_STORE__?.getState?.().workerWorld ?? window.__BASHO_WORLD__ ?? null;
      const heya = w?.heyas.get(heyaId);
      const culture = (heyaId ? w?.narrative.culture?.heyas?.[heyaId] : undefined);
      return {
        funds: heya?.funds,
        payments: Object.values(culture?.payments ?? {}).map((p) => p.amountYen),
        // Birthday observances fire for every culture-tracked heya member — scope
        // the exactly-once assertion to the target person.
        birthdayEvents: (w?.narrative.events?.log ?? []).filter(
          (e) => e?.data?.observance === "birthday" && e?.data?.personId === personId
        ).length,
        cultureEvents: (w?.narrative.events?.log ?? []).filter((e) => e?.type === "CULTURAL_ACTION")
          .length,
      };
    },
    { heyaId: fixture.heyaId, personId: birthdayTarget.personId }
  );

  // Scheduling itself is free by design — the executed ritual charges on the
  // due date, so exactly two payments exist: consultation + execution.
  expect(finalSnap.payments).toHaveLength(2);
  expect(finalSnap.payments.reduce((a, b) => a + b, 0)).toBe(180000);
  expect(finalSnap.funds).toBeLessThan(fixture.heyaFunds - 150000);
  expect(finalSnap.birthdayEvents).toBe(1);
  expect(finalSnap.cultureEvents).toBeGreaterThanOrEqual(2);
  console.log("[culture-e2e] complete");
});
