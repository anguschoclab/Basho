import { expect, type Page } from "@playwright/test";
import LZString from "lz-string";
import type { AwardLogEntry, BashoResult } from "../../src/engine/types/basho";
import type { BanzukeSnapshot } from "../../src/engine/types/banzuke";
import type { Rikishi } from "../../src/engine/types/rikishi";

declare global {
  interface Window {
    /** Debug handle the app exposes on window for e2e probing (the live WorldState). */
    __BASHO_WORLD__?: import("../../src/engine/types/world").WorldState;
    /** Debug handle: the zustand game store. */
    __BASHO_STORE__?: typeof import("../../src/state/stores/gameStore").useGameStore;
    /** Debug handle: the canonical updateWorld + syncWorld pair from GameContext —
     *  graft world edits through this (uiWorldRevision → LOAD_WORLD sync machine)
     *  instead of posting raw clientRevision:0 loads to the worker. */
    __BASHO_GAME_ACTIONS__?: {
      updateWorld: (world: import("../../src/engine/types/world").WorldState) => void;
      syncWorld: () => void;
    };
    /** Console/pageerror rejections captured by e2e harnesses. */
    __REJECTIONS__?: string[];
  }
}

/**
 * Shared Playwright helpers for full-stack lifecycle E2E specs.
 *
 * The canonical verification surface is the autosave in localStorage:
 * every world change serializes the whole WorldState through
 * SerializationService.serializeWorld into `basho_save_autosave`.
 * Serialized shape notes (keep in sync with SerializationService):
 *   - `world.rikishi` / `world.heyas` are plain objects (Map → Record)
 *   - `world.history.ledger` is BashoResult[] (last entry = most recent basho)
 *   - `world.history.awardLog` is AwardLogEntry[]
 *   - `world.competition.banzuke` / `world.history.historyIndex` are plain snapshots/index
 *   - `world.competition.basho` is the serialized BashoState or undefined
 */

export const AUTOSAVE_KEY = "basho_save_autosave";

/**
 * The web storage fallback LZ-compresses save values (`lz16:` prefix in
 * electronStorageProvider). localStorage reads therefore need to decode
 * before JSON.parse. Decompression can't run inside page.evaluate, so the
 * raw string is pulled out and decoded on the Node side.
 */
/**
 * Loose structural shape of the serialized world produced by
 * SerializationService (Maps/Sets already flattened to plain objects).
 * The index signature keeps arbitrary field access legal; the declared
 * fields document what the specs assert on.
 */
export interface SerializedWorld {
  seed: string;
  dayIndexGlobal: number;
  week: number;
  year: number;
  cyclePhase: string;
  calendar?: { month?: number; currentDay?: number; currentWeek?: number } & Record<
    string,
    unknown
  >;
  playerHeyaId?: string;
  competition: {
    basho?:
      | ({
          day?: number;
          currentDay?: number;
          bashoName?: string;
          year?: number;
          matches?: unknown[];
        } & Record<string, unknown>)
      | null;
    bashoName?: string;
    banzuke?: BanzukeSnapshot | null;
    yokozunaVacancyStreak?: number;
  };
  decisions: {
    pendingCrisis?: { id?: string; type?: string } | null;
    pendingDecisions?: Array<{ id?: string; required?: boolean }>;
  };
  history: {
    ledger: BashoResult[];
    awardLog?: AwardLogEntry[];
    historyIndex?: { banzukeByBasho?: Record<string, BanzukeSnapshot> } & Record<string, unknown>;
  };
  rikishi?: Record<string, Rikishi>;
  historicalRikishi?: Record<string, unknown>;
  events?: { log?: Array<Record<string, unknown>> };
  meta?: Record<string, unknown>;
  recruitment?: {
    talentPool?: {
      pools?: Record<string, { candidatesVisible?: string[]; candidatesHidden?: string[] }>;
    };
  };
  staff?: Record<string, unknown>;
  heyas?: Record<string, { id?: string; regionalPresence?: Record<string, number> } | null>;
  [key: string]: unknown;
}

/** Autosave envelope — `{ world, savedAt, ... }` as written by SaveSlotService. */
export interface SerializedSave {
  world?: SerializedWorld;
  [key: string]: unknown;
}

/** Cheap metadata projection of the live world — see readLiveWorldMeta. */
export interface LiveWorldMeta {
  seed?: string;
  dayIndexGlobal?: number;
  cyclePhase?: string;
  week?: number;
  year?: number;
  calendar: { month?: number; currentDay?: number; currentWeek?: number } | null;
  playerHeyaId?: string;
  competition: {
    basho: { day?: number; matchCount: number } | null;
    yokozunaVacancyStreak: number;
  };
  decisions: {
    pendingCrisis: { id?: string } | null;
  };
  historyLength: number;
  awardLogLength: number;
  rikishiCount: number;
  banzukeIndexLength: number;
  requiredDecisionCount: number;
}

/** Live in-page world handle shape (Maps still live — unlike SerializedWorld). */
export interface LiveWorldHandle {
  seed?: string;
  dayIndexGlobal?: number;
  cyclePhase?: string;
  week?: number;
  year?: number;
  calendar?: { month?: number; currentDay?: number; currentWeek?: number };
  playerHeyaId?: string;
  competition: {
    basho?: { day?: number; currentDay?: number; year?: number; matches?: unknown[] } | null;
    banzuke?: unknown;
    yokozunaVacancyStreak?: number;
  };
  decisions: {
    pendingCrisis?: { id?: string; type?: string } | null;
    pendingDecisions?: Array<{ id?: string; required?: boolean }>;
  };
  history?: {
    ledger?: Array<
      {
        nextBanzuke?: unknown;
        year?: number;
        bashoNumber?: number;
      } & Record<string, unknown>
    >;
    awardLog?: unknown[];
    historyIndex?: { banzukeByBasho?: Record<string, unknown> };
  };
  rikishi?: Map<string, unknown> | Record<string, unknown>;
}

export async function readAutosaveSave(page: Page): Promise<SerializedSave | null> {
  // The web storage backend is IndexedDB (`basho-saves`/`kv`) with a
  // read-through cache — post-hydration writes never touch localStorage at
  // all (electronStorageProvider.webSet). Mirror webGet's priority: IDB
  // first, localStorage only as the pre-hydration/legacy fallback. IDB
  // values are stored uncompressed, but tolerate the lz16: prefix anyway
  // since the localStorage fallback compresses.
  const raw = await page.evaluate(async (key) => {
    const idbValue = await new Promise<string | null>((resolve) => {
      let settled = false;
      const done = (v: string | null) => {
        if (!settled) {
          settled = true;
          resolve(v);
        }
      };
      try {
        const req = indexedDB.open("basho-saves", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("kv");
        req.onerror = () => done(null);
        req.onsuccess = () => {
          const db = req.result;
          try {
            const get = db.transaction("kv", "readonly").objectStore("kv").get(key);
            get.onsuccess = () => {
              done((get.result as string | undefined) ?? null);
              db.close();
            };
            get.onerror = () => {
              done(null);
              db.close();
            };
          } catch {
            done(null);
            db.close();
          }
        };
      } catch {
        done(null);
      }
      setTimeout(() => done(null), 5000);
    });
    return idbValue ?? localStorage.getItem(key);
  }, AUTOSAVE_KEY);
  if (!raw) return null;
  const json = raw.startsWith("lz16:") ? LZString.decompressFromUTF16(raw.slice(5)) : raw;
  if (!json) return null;
  try {
    return JSON.parse(json) as SerializedSave;
  } catch {
    return null;
  }
}

/** Read the autosave's serialized world, or null if absent/unparseable. */
export async function readAutosaveWorld(page: Page): Promise<SerializedWorld | null> {
  return (await readAutosaveSave(page))?.world ?? null;
}

/**
 * Lightweight metadata read from the live in-memory world
 * (window.__BASHO_WORLD__, exposed by GameContext). Only plain fields —
 * no serialization — so it's safe to poll every few hundred ms even with
 * a multi-MB world. Use for loop diagnostics and phase/day checks.
 */
export async function readLiveWorldMeta(page: Page): Promise<LiveWorldMeta | null> {
  return page
    .evaluate(() => {
      const w = window.__BASHO_WORLD__;
      if (!w) return null;
      return {
        seed: w.seed,
        dayIndexGlobal: w.dayIndexGlobal,
        cyclePhase: w.cyclePhase,
        week: w.week,
        year: w.year,
        calendar: w.calendar
          ? {
              month: w.calendar.month,
              currentDay: w.calendar.currentDay,
              currentWeek: w.calendar.currentWeek,
            }
          : null,
        playerHeyaId: w.playerHeyaId,
        competition: {
          basho: w.competition.basho
            ? {
                day: w.competition.basho.day ?? w.competition.basho.currentDay,
                matchCount: w.competition.basho.matches?.length ?? 0,
              }
            : null,
          yokozunaVacancyStreak: w.competition.yokozunaVacancyStreak ?? 0,
        },
        decisions: {
          pendingCrisis: w.decisions.pendingCrisis
            ? { id: w.decisions.pendingCrisis.id ?? w.decisions.pendingCrisis.type }
            : null,
        },
        historyLength: w.history?.ledger?.length ?? 0,
        awardLogLength: w.history?.awardLog?.length ?? 0,
        rikishiCount:
          w.rikishi instanceof Map ? w.rikishi.size : Object.keys(w.rikishi ?? {}).length,
        banzukeIndexLength: Object.keys(w.history?.historyIndex?.banzukeByBasho ?? {}).length,
        requiredDecisionCount: (w.decisions.pendingDecisions ?? []).filter((d) => d.required)
          .length,
      };
    })
    .catch(() => null);
}

/**
 * Read the full live world from the in-memory handle, converting Maps to
 * Records in-page so the result matches SerializationService output.
 * Costs a multi-MB JSON.stringify on the page's main thread — call only
 * at checkpoints (a few times per basho), never inside tight poll loops.
 * Falls back to the autosave when the debug handle is absent.
 */
export async function readWorldSnapshot(page: Page): Promise<SerializedWorld | null> {
  const json = await page
    .evaluate(() => {
      const w = window.__BASHO_WORLD__;
      if (!w) return null;
      return JSON.stringify(w, (_k, v) => {
        if (v instanceof Map) return Object.fromEntries(v);
        if (v instanceof Set) return [...v];
        return v;
      });
    })
    .catch(() => null);
  if (json) {
    try {
      return JSON.parse(json);
    } catch {
      /* fall through to autosave */
    }
  }
  return readAutosaveWorld(page);
}

/**
 * Poll the LIVE world until `predicate` is truthy, then return a full
 * serialized-shaped snapshot. Predicates
 * evaluate in-page against the object (no per-poll serialization), so
 * this neither depends on localStorage quota nor pays an MB-scale parse
 * every 500ms the way the autosave poller did.
 */
export async function waitForWorld<P = null>(
  page: Page,
  predicate: (world: LiveWorldHandle, param: P) => unknown,
  timeout = 120_000,
  param?: P
): Promise<SerializedWorld> {
  // The predicate is a real typechecked function at the callsite. It must
  // execute inside the browser against the live handle, so its source rides
  // playwright's own evaluation channel as an expression string — the same
  // compilation path every page.evaluate(fn) call takes internally. `param`
  // embeds as a JSON literal (JSON is a subset of JS expression syntax),
  // replacing the old freehand string interpolation with a typed channel.
  const predSrc = predicate.toString();
  const expr = `(() => {
    const w = window.__BASHO_WORLD__;
    if (!w) return false;
    try {
      return !!(${predSrc})(w, ${JSON.stringify(param ?? null)});
    } catch {
      return false;
    }
  })()`;
  const deadline = Date.now() + timeout;
  let lastMeta: LiveWorldMeta | null = null;
  while (Date.now() < deadline) {
    const hit = await page.evaluate(expr).catch(() => false);
    if (hit) {
      const snap = await readWorldSnapshot(page);
      if (snap) return snap;
    }
    lastMeta = await readLiveWorldMeta(page);
    await page.waitForTimeout(500);
  }
  throw new Error(
    `waitForWorld timed out after ${timeout}ms (last world: ${
      lastMeta
        ? `seed=${lastMeta.seed} day=${lastMeta.dayIndexGlobal} phase=${lastMeta.cyclePhase}`
        : "none"
    })`
  );
}

/**
 * Poll the autosave until `predicate` returns truthy, then return the world.
 *
 * Polling is required because autosave can transiently hold a stale
 * pre-resolution world during multi-impact operations (e.g.
 * recordBashoHistory autosaves mid-construction). Reading once races.
 */
export async function waitForAutosaveWorld(
  page: Page,
  predicate: (world: SerializedWorld) => unknown,
  timeout = 120_000
): Promise<SerializedWorld> {
  // Node-side polling — the stored value is LZ-compressed in the web
  // fallback, so it can't be parsed inside page.evaluate. The predicate is a
  // real function called directly in this process; no eval anywhere.
  const deadline = Date.now() + timeout;
  let lastWorld: SerializedWorld | null = null;
  while (Date.now() < deadline) {
    lastWorld = await readAutosaveWorld(page).catch(() => null);
    if (lastWorld) {
      try {
        if (predicate(lastWorld)) return lastWorld;
      } catch {
        /* predicate threw — keep polling */
      }
    }
    await page.waitForTimeout(500);
  }
  throw new Error(
    `waitForAutosaveWorld timed out after ${timeout}ms (last world: ${
      lastWorld
        ? `seed=${lastWorld.seed} day=${lastWorld.dayIndexGlobal} phase=${lastWorld.cyclePhase}`
        : "none"
    })`
  );
}

/**
 * Main Menu → Manual Seed → enter `seed` → Sync Seed.
 *
 * createWorld() is fire-and-forget: it only sends START_WORLD to the
 * worker, and the previous world's stable cards stay rendered until the
 * worker emits WORLD_UPDATED. Waiting for "a stable card" is therefore a
 * race — the visible card may belong to the boot world (random timestamp
 * seed) and carry a heyaId that doesn't exist in the seeded world.
 * Instead, wait for the seeded world to reach UI state, proven by its
 * autosave (the GameContext effect autosaves every world update, and
 * serializeWorld stamps `seed` first).
 */
export async function setWorldSeed(page: Page, seed: string): Promise<void> {
  await page.getByRole("button", { name: /Manual Seed/i }).click();
  await page.getByPlaceholder(/Enter specific world seed/i).fill(seed);
  await page.getByRole("button", { name: /Sync Seed/i }).click();
  await waitForWorld(page, (w, s) => w.seed === s, 180_000, seed);
  await expect(page.locator(".space-y-6 .grid .cursor-pointer").first()).toBeVisible({
    timeout: 60_000,
  });
}

/** Complete the New Game Wizard: stable pick → name → background → ichimon → bout preview → dashboard. */
export async function createNewGame(page: Page, elderName = "TestOyakata"): Promise<void> {
  const firstStable = page.locator(".space-y-6 .grid .cursor-pointer").first();
  await firstStable.click();

  const inaugurateBtn = page.getByRole("button", { name: /Inaugurate/i });
  await expect(inaugurateBtn).toBeVisible();
  await inaugurateBtn.click({ force: true });

  await expect(page.getByRole("heading", { name: /Begin Your Legacy/i })).toBeVisible({
    timeout: 10_000,
  });
  const nameInput = page.getByRole("textbox", { name: /Official Elder Name/i });
  await nameInput.fill(elderName);
  await page.getByRole("main").getByText("Champion Inheritor").click();
  await page.getByRole("button", { name: /Next Submission/i }).click();

  await expect(page.getByRole("heading", { name: /Choose Your Ichimon/i })).toBeVisible({
    timeout: 10_000,
  });
  await page.getByRole("main").getByText("Dewanoumi").click();
  await page.getByRole("button", { name: /Verify Allegiance/i }).click();

  await expect(page.getByRole("heading", { name: /Live Bout Preview/i })).toBeVisible({
    timeout: 10_000,
  });
  const dismissBtn = page.getByRole("button", { name: /^Dismiss$/i });
  if (await dismissBtn.isVisible().catch(() => false)) {
    await dismissBtn.click();
  }
  for (let i = 0; i < 80; i++) {
    const nextBtn = page.getByRole("button", { name: /^Next$/i }).first();
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click();
      await page.waitForTimeout(100);
    } else {
      break;
    }
  }
  const beginCareerBtn = page.getByRole("button", { name: /Begin My Career/i });
  await expect(beginCareerBtn).toBeVisible({ timeout: 10_000 });
  await beginCareerBtn.click();
  await page.waitForURL("**/dashboard", { timeout: 10_000 });
}

/** Dismiss the onboarding tour overlay if it is showing. */
export async function dismissOnboardingTour(page: Page): Promise<void> {
  await page.waitForTimeout(1000);
  const skipTourBtn = page.getByRole("button", { name: /Skip Tour/i }).first();
  if (await skipTourBtn.isVisible().catch(() => false)) {
    await skipTourBtn.click();
    await page.waitForTimeout(500);
  }
  for (let i = 0; i < 5; i++) {
    const btn = page.getByRole("button", { name: /Next Guide|Begin Your Legacy/i }).first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
      await page.waitForTimeout(200);
    } else {
      break;
    }
  }
}

/**
 * From the interim dashboard, advance days until the basho begins
 * ("Sim All" becomes visible). Uses the Week fast-forward when available.
 */
export async function advanceToBasho(page: Page): Promise<void> {
  const simAllBtn = page
    .getByRole("button", { name: /Automatically simulate the remainder/i })
    .first();
  const weekBtn = page
    .getByRole("button", { name: /Progress simulation by one full week/i })
    .first();
  const continueBtn = page.getByRole("button", { name: /Continue|Start Basho/i }).first();
  const dayBtn = page.getByRole("button", { name: /Advance the simulation by one day/i }).first();
  const endBashoBtn = page.getByRole("button", { name: /^End Basho$/i }).first();

  // Wait for the dashboard's advance controls to mount — the dashboard
  // lazy-renders after the wizard navigation and an early poll sees none
  // of them, which would break the loop on its first iteration. A seed
  // can also land the world mid-basho (e.g. past Day 15 waiting for the
  // interactive End Basho) before this is ever called.
  await expect(
    simAllBtn.or(weekBtn).or(continueBtn).or(dayBtn).or(endBashoBtn).first()
  ).toBeVisible({ timeout: 30_000 });

  for (let i = 0; i < 120; i++) {
    if (await simAllBtn.isVisible().catch(() => false)) return;
    // Already inside an active basho — let driveBashoToRecap take over.
    // A Week click can fast-forward straight into active_basho while the
    // URL stays on /dashboard, so detect the phase via autosave too.
    if (page.url().includes("/basho") || (await endBashoBtn.isVisible().catch(() => false))) {
      return;
    }
    if (i % 5 === 4) {
      const w = await readLiveWorldMeta(page);
      if (w?.cyclePhase === "active_basho" || w?.competition.basho) return;
    }

    // A blocking decision can halt the interim advance — resolve it so
    // the next tick can proceed.
    if (await resolveCrisisIfPresent(page)) continue;

    if (await weekBtn.isVisible().catch(() => false)) {
      if (!(await tryClick(weekBtn))) await resolveCrisisIfPresent(page);
      await page.waitForTimeout(700);
    } else if (await continueBtn.isVisible().catch(() => false)) {
      if (!(await tryClick(continueBtn))) await resolveCrisisIfPresent(page);
      await page.waitForTimeout(700);
    } else if (await dayBtn.isVisible().catch(() => false)) {
      if (!(await tryClick(dayBtn))) await resolveCrisisIfPresent(page);
      await page.waitForTimeout(700);
    } else {
      // Controls briefly unmount during world sync — keep polling.
      await page.waitForTimeout(1000);
    }

    if (i % 5 === 4) {
      const w = await readLiveWorldMeta(page);
      const dlgInfo = await page
        .evaluate(() =>
          [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].map((d) => ({
            state: d.getAttribute("data-state"),
            hidden: d.getAttribute("aria-hidden"),
            text: (d.textContent ?? "").slice(0, 90),
          }))
        )
        .catch((): { state: string | null; hidden: string | null; text: string }[] => []);
      console.log(
        `[advanceToBasho] iter ${i + 1}: url=${page.url().replace(/.*:\d+/, "")} ` +
          `world=${w ? `day${w.dayIndexGlobal} wk${w.week} ${w.cyclePhase}${w.competition.basho ? " bashoDay" + w.competition.basho.day : ""}${w.decisions.pendingCrisis ? " crisis:" + w.decisions.pendingCrisis.id : ""} reqDecisions=${w.requiredDecisionCount}` : "none"} ` +
          `dialogs=${JSON.stringify(dlgInfo)}`
      );
    }
  }
  await expect(simAllBtn).toBeVisible({ timeout: 10_000 });
}

/** Dismiss queued retirement ceremonies (IntaiCeremony dialog) if present. */
export async function dismissRetirementCeremonies(page: Page): Promise<void> {
  for (let i = 0; i < 10; i++) {
    const clicked = await page
      .evaluate(() => {
        for (const b of document.querySelectorAll("button")) {
          if (/Acknowledge Retirement/i.test(b.textContent ?? "") && !b.disabled) {
            b.click();
            return true;
          }
        }
        return false;
      })
      .catch(() => false);
    if (!clicked) break;
    await page.waitForTimeout(500);
  }
}

/**
 * From the Recap page: clear ceremony overlays, click "Finalize Basho",
 * and wait for the dashboard.
 *
 * The recap page runs continuous Framer Motion animations (ceremony
 * layer), so Playwright's actionability/stability checks can stall
 * indefinitely — drive the click at DOM level like the basho-page path.
 */
export async function finalizeRecap(page: Page): Promise<void> {
  for (let i = 0; i < 20; i++) {
    if (page.url().includes("/dashboard")) return;
    await dismissRetirementCeremonies(page);
    await resolveCrisisIfPresent(page);
    const clicked = await page
      .evaluate(() => {
        for (const b of document.querySelectorAll("button")) {
          if (/Finalize Basho/i.test(b.textContent ?? "") && !b.disabled) {
            b.click();
            return true;
          }
        }
        return false;
      })
      .catch(() => false);
    if (clicked) {
      await page.waitForURL("**/dashboard", { timeout: 8_000 }).catch(() => {});
    } else {
      await page.waitForTimeout(1000);
    }
  }
  await page.waitForURL("**/dashboard", { timeout: 10_000 });
}

/**
 * Wait until the UI↔worker synchronization machine is fully idle and
 * converged:
 *   - no command executing in the worker (`workerBusy` false)
 *   - no queued tick intent (`tickQueued` false)
 *   - no delivered-but-unapplied worker world (`workerUpdatePending` false)
 *   - no LOAD_WORLD posted-but-unacknowledged (`syncInFlightRevision` null)
 *   - every UI-authored world revision acknowledged by the worker
 *     (`acknowledgedRevision >= localRevision` — the two copies agree)
 *
 * The bare `workerBusy` probe misses the windows where the world is
 * mid-sync: a LOAD_WORLD can sit deferred behind a finishing tick, or a
 * delivered worker world can wait uncommitted in the React tree — states
 * where acting on `window.__BASHO_WORLD__` reads a copy the worker is about
 * to clobber (or has already moved past). Any harness action that grafts
 * world state, posts commands, or reads decision/crisis state must gate on
 * this predicate first — at full convergence the live world handle IS the
 * worker's world, so plain reads are safe afterwards.
 */
export async function waitForWorkerIdle(
  page: Page,
  opts: { timeout?: number; minLocalRevision?: number } = {}
): Promise<void> {
  const { timeout = 90_000, minLocalRevision } = opts;
  await page.waitForFunction(
    (minRev) => {
      const ws = window.__BASHO_STORE__?.getState?.().worldSync as
        | {
            workerBusy?: boolean;
            tickQueued?: boolean;
            workerUpdatePending?: boolean;
            syncInFlightRevision?: number | null;
            acknowledgedRevision?: number;
            localRevision?: number;
          }
        | undefined;
      if (!ws) return false;
      // Registration gate for graft callers: updateWorld/syncWorld dispatches
      // commit through React asynchronously, so a machine read immediately
      // after grafting can show the pre-graft revision and pass vacuously.
      // Requiring localRevision to reach the post-graft value proves the
      // dispatch registered before convergence is evaluated.
      if (minRev != null && (ws.localRevision ?? 0) < minRev) return false;
      return (
        !ws.workerBusy &&
        !ws.tickQueued &&
        !ws.workerUpdatePending &&
        (ws.syncInFlightRevision ?? null) === null &&
        (ws.acknowledgedRevision ?? 0) >= (ws.localRevision ?? 0)
      );
    },
    minLocalRevision,
    { timeout }
  );
}

/**
 * Post a worker command with idle-before/idle-after guarantees: waits for
 * full machine convergence before sending (so the command cannot be dropped
 * by a pending tick) and again after sending. For tick commands
 * (TICK_DAY/TICK_MULTIPLE_DAYS/GO_ON_HOLIDAY) the idle-after wait spans the
 * whole execution — the machine's workerBusy facet arms synchronously inside
 * sendCommand. For non-tick commands (RESOLVE_LOOP_DECISION, HIRE_STAFF, …)
 * execution never arms workerBusy, so the idle-after wait only proves machine
 * convergence, not application — callers must observe the mutation through a
 * semantic predicate on the world (e.g. the decision leaving the queue),
 * exactly as the canonical UI does. Returns the command acceptance — `false`
 * means the store dropped it despite the idle gate, which the caller should
 * surface rather than retry blindly.
 */
export async function sendWorkerCommand(
  page: Page,
  command: import("../../src/engine/worker/types").EngineCommand,
  timeout = 90_000
): Promise<boolean> {
  await waitForWorkerIdle(page, { timeout });
  const accepted = await page.evaluate(
    (cmd) =>
      window.__BASHO_STORE__?.getState?.().sendCommand?.(cmd),
    command
  );
  if (accepted === false) return false;
  await waitForWorkerIdle(page, { timeout });
  return accepted ?? false;
}

/**
 * Resolve blocking loop-decision crises through the canonical command
 * channel rather than the CrisisModal DOM. A blocking loop decision
 * surfaces as `pendingCrisis` with type "loop_decision" whose id IS the
 * decision id — resolving it via RESOLVE_LOOP_DECISION clears the world
 * state, so the modal unmounts as a consequence instead of needing a fragile
 * click through its scrim/animation states. Reads the worker-backed copy
 * (the worker owns the queue). Resolutions are non-tick commands and worker
 * FIFO preserves their order ahead of any tick posted after them. Returns
 * the number of resolutions posted.
 */
export async function resolveLoopDecisionCrises(page: Page): Promise<number> {
  const pending = await page.evaluate(() => {
    const ww = window.__BASHO_STORE__?.getState?.().workerWorld;
    const crisis = ww?.decisions?.pendingCrisis;
    if (!crisis || crisis.type !== "loop_decision" || !crisis.id) return null;
    const opt = crisis.options?.[0]?.id;
    if (!opt) return null;
    return { id: crisis.id, opt };
  });
  if (!pending) return 0;
  await sendWorkerCommand(page, {
    type: "RESOLVE_LOOP_DECISION",
    decisionId: pending.id,
    optionId: pending.opt,
  });
  return 1;
}

/** Advance the interim simulation by `days` via the calendar Day button. */
export async function advanceDays(page: Page, days: number): Promise<void> {
  const dayBtn = page.getByRole("button", { name: /Advance the simulation by one day/i }).first();
  const continueBtn = page.getByRole("button", { name: /Continue|Start Basho/i }).first();
  for (let i = 0; i < days; i++) {
    if (await dayBtn.isVisible().catch(() => false)) {
      if (!(await tryClick(dayBtn))) await resolveCrisisIfPresent(page);
    } else if (await continueBtn.isVisible().catch(() => false)) {
      if (!(await tryClick(continueBtn))) await resolveCrisisIfPresent(page);
    }
    await page.waitForTimeout(800);
  }
}

/**
 * Repair stale Radix overlay state. When a dialog unmounts mid-animation
 * (e.g. confirming "End Basho" navigates to /recap during the close
 * animation), Radix can leave `pointer-events:none` on <body> and stale
 * aria-hidden on siblings — Playwright hit-testing then fails on every
 * element with no dialog visible. If no dialog/alertdialog is open, the
 * locks are stale: clear them.
 */
async function repairStaleOverlayState(page: Page): Promise<void> {
  const repaired = await page
    .evaluate(() => {
      const open = document.querySelector(
        '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'
      );
      if (open) return null;
      const found: string[] = [];
      if (document.body.style.pointerEvents === "none") {
        document.body.style.pointerEvents = "";
        found.push("body:pointer-events");
      }
      // Elements hidden by Radix's aria-hidden package carry a
      // data-aria-hidden marker — restore them if their dialog is gone.
      for (const el of document.querySelectorAll('[data-aria-hidden="true"]')) {
        el.removeAttribute("aria-hidden");
        el.removeAttribute("data-aria-hidden");
        found.push("data-aria-hidden");
      }
      return found.length ? found : null;
    })
    .catch(() => null);
  if (repaired) {
    console.log(`[helpers] repaired stale overlay state: ${repaired.join(",")} @ ${page.url()}`);
  }
}

/**
 * Click with a bounded actionability timeout. Returns false instead of
 * hanging when a modal overlay intercepts pointer events — the caller
 * then resolves the blocking dialog and retries.
 */
async function tryClick(
  // both accessors return Locator — the union was a redundant duplicate
  loc: ReturnType<Page["locator"]>
): Promise<boolean> {
  try {
    await loc.click({ timeout: 2_500 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolve a blocking modal if one is currently displayed. Covers the
 * CrisisModal ("Emergency Protocol" header) and any other open dialog
 * that intercepts pointer events — clicking its first action button.
 * Returns true if a dialog was handled.
 */
export async function resolveCrisisIfPresent(page: Page): Promise<boolean> {
  // Clear stale pointer-events/aria-hidden locks when no dialog is open
  // (Radix cleanup leak after mid-animation navigation) — otherwise every
  // Playwright click silently fails with nothing visibly blocking.
  await repairStaleOverlayState(page);
  // Radix aria-hides covered layers — but the topmost dialog can also be
  // flagged aria-hidden transiently, so do NOT filter it out. Use CSS
  // locators (getByRole skips aria-hidden subtrees) and resolve dialogs
  // topmost-last; each handled dialog returns true so the caller loops.
  // Radix AlertDialog (e.g. the End Basho confirmation) uses
  // role="alertdialog" — include it or the confirm deadlocks the loop.
  const dialogs = page.locator(
    '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'
  );
  const count = await dialogs.count().catch(() => 0);
  if (count === 0) return false;

  // Viewer overlays (BoutNarrativeModal, replay viewer) also carry
  // role="dialog", and their last substantive button is "Replay" —
  // clicking it restarts the animation instead of dismissing, which
  // wedges the drive loop (observed: frozen at bashoDay12, 60+ iters).
  // Escape is safe here: a world-backed CrisisModal no-ops its
  // onOpenChange while a decision is pending, so Escape only dismisses
  // pure viewers.
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(300);
  if ((await dialogs.count().catch(() => 0)) === 0) return true;

  // Topmost dialog is last in DOM order. Choose the LAST substantive
  // button: Radix AlertDialogs render [Cancel][Action] so the action is
  // last, and a world-backed CrisisModal ignores its Close control while a
  // decision is pending (any option resolves it). Pure-close controls are
  // only a fallback for dialogs whose sole action is dismissal.
  const dialog = dialogs.last();
  // DOM-click the target: a stale pointer-events lock on <body> (Radix
  // cleanup leak after mid-animation navigation) makes Playwright clicks
  // dead while dialogs are still open — el.click() bypasses hit-testing.
  const clicked = await dialog
    .evaluate((d) => {
      const btns = [...d.querySelectorAll("button")];
      const action =
        btns
          .filter((b) => {
            const t = (b.textContent ?? "").trim();
            const al = b.getAttribute("aria-label") ?? "";
            if (/^(close|x|×|cancel)$/i.test(t) || /^(close|x|×|cancel)$/i.test(al)) return false;
            return t || al;
          })
          .pop() ?? btns[0];
      if (!action || (action).disabled) return false;
      (action as HTMLElement).click();
      return true;
    })
    .catch(() => false);
  if (clicked) {
    await page.waitForTimeout(500);
    return true;
  }
  return false;
}

/**
 * Drive the active basho to the post-basho Recap page.
 *
 * Assumes the dashboard shows "Sim All". Clicks it, then loops:
 *   - resolves blocking crisis modals (they halt TICK_MULTIPLE_DAYS),
 *   - clicks "End Basho" once Day 15 resolves (the pipeline never
 *     auto-ends a basho),
 *   - resumes the fast path via dashboard Sim All if halted.
 * Returns once the Recap's "Finalize Basho" button is visible — the caller
 * is responsible for finalizing after verifying recap state.
 */
export async function driveBashoToRecap(page: Page): Promise<void> {
  const simAllBtn = page
    .getByRole("button", { name: /Automatically simulate the remainder/i })
    .first();
  // The world can already be inside an active basho (e.g. the previous
  // fast-forward ran straight through to Day 15+). Only click Sim All
  // when it's actually offered; otherwise skip to the drive loop.
  if (!page.url().includes("/basho") && (await simAllBtn.isVisible().catch(() => false))) {
    // A crisis modal can open between the visibility check and the click —
    // clear it before clicking Sim All.
    if (!(await tryClick(simAllBtn))) {
      await resolveCrisisIfPresent(page);
      await tryClick(simAllBtn);
    }
    // Sim All normally navigates to /basho, but if the world was already
    // mid-basho the app may stay on the dashboard — the drive loop below
    // handles either case.
    await page.waitForURL("**/basho", { timeout: 10_000 }).catch(() => {});
  } else if (!page.url().includes("/basho")) {
    // Neither on /basho nor showing Sim All. A modal may be covering the
    // controls — or the world is already inside an active basho that the
    // dashboard can't advance (a Week fast-forward can land mid-basho).
    // Resolve any modal, then navigate to the basho page.
    await resolveCrisisIfPresent(page);
    if (await tryClick(simAllBtn)) {
      await page.waitForURL("**/basho", { timeout: 10_000 });
    } else {
      // World is mid-basho on the dashboard — navigate via the TopNavBar
      // "Day N" pill (its onClick routes to /basho during active_basho),
      // falling back to the sidebar link by href. NEVER page.goto() here:
      // a full reload discards the worker world and restores only via the
      // Main Menu's user-triggered autosave load — i.e., never in a test.
      const dayPill = page.getByRole("button", { name: /^Day \d+/ }).first();
      const bashoNavLink = page.locator('a[href="/basho"]').first();
      if (await dayPill.isVisible().catch(() => false)) {
        await tryClick(dayPill);
      } else if (await bashoNavLink.isVisible().catch(() => false)) {
        await tryClick(bashoNavLink);
      }
      await page.waitForURL("**/basho", { timeout: 10_000 }).catch(() => {});
    }
  }

  const finalizeBtn = page.getByRole("button", { name: /Finalize Basho/i }).first();

  for (let i = 0; i < 60; i++) {
    if (i % 5 === 4) {
      const w = await readLiveWorldMeta(page);
      const dlgInfo = await page
        .evaluate(() => {
          const st = window.__BASHO_STORE__?.getState?.();
          const worldSync = st?.worldSync as
            { workerBusy?: unknown; tickQueued?: unknown; simPaused?: unknown } | undefined;
          return {
            dialogs: [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].map(
              (d) => ({
                state: d.getAttribute("data-state"),
                text: (d.textContent ?? "").slice(0, 80),
                btns: [...d.querySelectorAll("button")]
                  .map((b) => (b.textContent ?? "").trim())
                  .slice(0, 6),
              })
            ),
            // Wave 4: the booleans folded into the sync machine's facets.
            pendingTick: !!worldSync?.workerBusy,
            queuedTick: !!worldSync?.tickQueued,
            simPaused: !!worldSync?.simPaused,
            commandRejected: st?.commandRejected ?? null,
            error: st?.error ?? null,
          };
        })
        .catch(() => ({
          dialogs: [] as { state: string | null; text: string; btns: string[] }[],
          pendingTick: null,
          queuedTick: null,
          simPaused: null,
          commandRejected: null,
          error: null,
        }));
      console.log(
        `[driveBasho] iter ${i + 1}: url=${page.url().replace(/.*:\d+/, "")} ` +
          `world=${w ? `day${w.dayIndexGlobal} ${w.cyclePhase}${w.competition.basho ? " bashoDay" + w.competition.basho.day + " matches" + w.competition.basho.matchCount : ""}${w.decisions.pendingCrisis ? " crisis:" + w.decisions.pendingCrisis.id : ""}` : "none"} ` +
          `tick={pending:${dlgInfo.pendingTick} queued:${dlgInfo.queuedTick} paused:${dlgInfo.simPaused} rejected:${dlgInfo.commandRejected} err:${dlgInfo.error}} ` +
          `dialogs=${JSON.stringify(dlgInfo.dialogs)}`
      );
    }
    if (
      (await page
        .getByText(/No Active Tournament/i)
        .isVisible()
        .catch(() => false)) ||
      (await finalizeBtn.isVisible().catch(() => false))
    ) {
      break;
    }

    if (await resolveCrisisIfPresent(page)) continue;

    // On the basho page, drive via DOM-level clicks. Stale aria-hidden
    // layers (Radix hideOthers leaks when a dialog unmounts mid-nav) make
    // getByRole locators report "invisible" while the element is rendered,
    // and non-dialog overlays can fail Playwright's hit-test. el.click()
    // fires the React handler regardless — acceptable for a sim driver.
    if (page.url().includes("/basho")) {
      const action = await page
        .evaluate(() => {
          // "Next Day"/"End Basho" — rendered once today's bouts are done.
          const advance = document.querySelector("#advance-basho-btn") as HTMLButtonElement | null;
          if (advance && !advance.disabled) {
            const label = (advance.textContent ?? "").trim();
            advance.click();
            return `advance:${label}`;
          }
          // "Sim All" — simulate the remainder of today's bouts.
          for (const b of document.querySelectorAll("button")) {
            if ((b.textContent ?? "").trim() === "Sim All" && !b.disabled) {
              b.click();
              return "sim-all";
            }
          }
          return null;
        })
        .catch(() => null);

      if (action === "sim-all") {
        await page.waitForTimeout(1500);
        continue;
      }
      if (action?.startsWith("advance:")) {
        await page.waitForTimeout(800);
        // "End Basho" opens a Radix AlertDialog — confirm via DOM click on
        // the last non-cancel button.
        const confirm = await page
          .evaluate(() => {
            const dlg = document.querySelector(
              '[role="alertdialog"][data-state="open"], [role="dialog"][data-state="open"]'
            );
            if (!dlg) return "no-dialog";
            const btns = [...dlg.querySelectorAll("button")];
            const btn = btns
              .filter((b) => !/^(close|cancel|x|×)$/i.test((b.textContent ?? "").trim()))
              .pop();
            if (!btn) return "no-action";
            (btn as HTMLElement).click();
            return `confirmed:"${(btn.textContent ?? "").trim()}"`;
          })
          .catch(() => "err");
        console.log(`[driveBasho] iter ${i + 1}: ${action} → ${confirm}`);
        await page.waitForTimeout(2000);
        continue;
      }

      if (i % 5 === 4) {
        const ctl = await page
          .evaluate(() => {
            const btn = document.querySelector("#advance-basho-btn") as HTMLElement | null;
            return {
              advanceBtn: btn
                ? {
                    text: btn.textContent?.trim(),
                    disabled: (btn as HTMLButtonElement).disabled,
                    ariaHidden: btn.closest('[aria-hidden="true"]') != null,
                  }
                : null,
            };
          })
          .catch(() => null);
        console.log(`[driveBasho] no actionable control — bashoCtl=${JSON.stringify(ctl)}`);
      }
      await page.waitForTimeout(2000);
      continue;
    }

    if (!page.url().includes("/dashboard")) {
      const backBtn = page.getByRole("button", { name: /Dashboard/i }).first();
      if (await backBtn.isVisible().catch(() => false)) {
        await backBtn.click();
        await page.waitForTimeout(1000);
      }
    }
    const dashSimAll = page
      .getByRole("button", { name: /Automatically simulate the remainder/i })
      .first();
    if (await dashSimAll.isVisible().catch(() => false)) {
      if (await tryClick(dashSimAll)) {
        await page.waitForURL("**/basho", { timeout: 10_000 }).catch(() => {});
      } else {
        await resolveCrisisIfPresent(page);
      }
    }
    await page.waitForTimeout(6000);
  }

  await expect(finalizeBtn).toBeVisible({ timeout: 120_000 });
}
