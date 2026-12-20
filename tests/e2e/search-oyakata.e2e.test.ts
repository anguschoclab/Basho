import { test, expect, type Page } from "@playwright/test";
import {
  createNewGame,
  dismissOnboardingTour,
  resolveCrisisIfPresent,
  resolveLoopDecisionCrises,
  setWorldSeed,
  waitForAutosaveWorld,
  waitForWorkerIdle,
} from "./helpers";
import type { WorldState } from "@/engine/types/world";
import type { useGameStore } from "@/state/stores/gameStore";

declare global {
  interface Window {
    __BASHO_WORLD__?: WorldState;
    __BASHO_STORE__?: typeof useGameStore;
  }
}



/**
 * E2E coverage for the WS-search expansion:
 *  - global search surfaces oyakata / staff / prospects alongside
 *    rikishi + stables, with WS7 gating on rival archetype intel
 *  - /oyakata directory, /oyakata/$id profile, /stable/oyakata redirect
 *  - candidate hits deep-link into /jsa/talent?pool=&focus=
 *  - live theme assertions: canonical fonts are actually applied
 */

interface EntityFixtures {
  playerOyakataId: string;
  playerOyakataName: string;
  playerHeyaName: string | null;
  npcOyakataId: string | null;
  npcOyakataName: string | null;
  npcOyakataArchetype: string | null;
  npcHeyaName: string | null;
  staffName: string | null;
  staffIsPlayerOwned: boolean;
  staffHeyaId: string | null;
  staffHeyaName: string | null;
  candidateName: string | null;
  candidateId: string | null;
  candidatePool: string | null;
}

/**
 * Locate the option id (`gs-opt-N`) for `name` inside a specific group
 * section. Names can collide across entity kinds (e.g. a rikishi shikona
 * sharing an oyakata's name), so group scoping is required — the dropdown
 * renders group headers as sibling divs before their options.
 */
async function optionIdInGroup(page: Page, group: string, name: string, sub?: string) {
  return page.evaluate(
    ({ group, name, sub }) => {
      const res = document.getElementById("gs-results");
      if (!res) return null;
      let inGroup = false;
      for (const child of [...res.children]) {
        const header = child.firstElementChild;
        if (header && header.getAttribute("role") !== "option") {
          inGroup = (header.textContent ?? "").trim() === group;
        }
        const opt = child.querySelector('[role="option"]');
        if (!inGroup || !opt) continue;
        const text = opt.textContent ?? "";
        // Same-named entities can appear in one group — the row also shows
        // the heya name, so callers can pass it as a secondary matcher.
        if (text.includes(name) && (!sub || text.includes(sub))) {
          return opt.id;
        }
      }
      return null;
    },
    { group, name, sub }
  );
}

test("Global search finds oyakata/staff/prospects; oyakata pages and redirect work", async ({
  page,
}) => {
  test.setTimeout(300000);
  await page.goto("/");
  await expect(page.locator("h1").first()).toContainText(/Basho/i, { timeout: 60000 });
  await setWorldSeed(page, "search-oyakata-e2e-v1");
  await createNewGame(page);
  await dismissOnboardingTour(page);

  // A fresh world has no hired staff. Its talent pools ARE seeded at genesis
  // (hidden reserves filled at world creation, a small visible window opened
  // by the genesis passive-discovery tick), but the spec still advances the
  // sim through the canonical worker command path so the world matures a
  // little beyond creation before the search surface is exercised.
  // (commands → resolveImpacts → syncAndDigest → __BASHO_WORLD__ refresh.)

  // 1. Mint a scout through HIRE_STAFF — also lifts the scoutMult that
  //    scales SCOUT_CANDIDATE intel gain below.
  await page.evaluate(() => {
    const w = window.__BASHO_WORLD__;
    const store = window.__BASHO_STORE__;
    if (!w?.playerHeyaId) throw new Error("no player heya in live world");
    store?.getState?.().sendCommand?.({
      type: "HIRE_STAFF",
      heyaId: w.playerHeyaId,
      role: "scout",
    });
  });
  await page.waitForFunction(
    () => {
      const w = window.__BASHO_WORLD__;
      const staff = w?.staff instanceof Map ? [...w.staff.values()] : Object.values(w?.staff ?? {});
      return staff.length > 0;
    },
    { timeout: 15000 }
  );

  // 2. Advance the sim in weekly chunks until the pool refresh + passive
  //    discovery populate the talent pools. TICK_MULTIPLE_DAYS halts early
  //    on required decisions/major same-week events (shouldHaltAdvance), so
  //    drive it in a retry loop that clears blocking decisions first.
  //    sendCommand drops EVERY command while a tick is in flight — including
  //    RESOLVE_LOOP_DECISION — so each round gates on the full idle predicate
  //    (waitForWorkerIdle: no tick, no queued tick, no in-flight sync, no
  //    unapplied worker world, revisions converged) before sending. Iterate
  //    on world-age, not round count: a halted chunk may only advance a day
  //    or two. Decision reads come from workerWorld — the worker's own copy,
  //    which mints them first; the UI world can lag a sync behind it.
  const idle = (ms = 120000) => waitForWorkerIdle(page, { timeout: ms });
  const poolSnap = () =>
    page.evaluate(() => {
      const w = window.__BASHO_WORLD__;
      const ww = window.__BASHO_STORE__?.getState?.()
        ?.workerWorld;
      const pools: NonNullable<NonNullable<typeof w>["recruitment"]["talentPool"]>["pools"] | Record<string, never> = w?.recruitment?.talentPool?.pools ?? {};
      return {
        populated: Object.values(pools).some(
          (p) => (p?.candidatesHidden?.length ?? 0) + (p?.candidatesVisible?.length ?? 0) > 0
        ),
        uiDay: (w?.dayIndexGlobal ?? 0) as number,
        wkDay: (ww?.dayIndexGlobal ?? 0) as number,
        // advanceOneDay's senshuraku early-return freezes the worker world at
        // currentBasho.day > 15 — further ticks no-op until the player ends
        // the basho. The day-14 pool refresh lands before that wall, so a
        // frozen worker still means the pools exist; wait for the UI world
        // to converge rather than ticking forever.
        wkFrozen: (ww?.competition.basho?.day ?? 0) > 15,
      };
    });

  for (let i = 0; i < 15; i++) {
    const snap = await poolSnap();
    if (snap.populated || snap.wkFrozen || snap.uiDay >= 30) break;

    await idle();
    await resolveCrisisIfPresent(page);
    await page.evaluate(() => {
      const ww = window.__BASHO_STORE__?.getState?.().workerWorld;
      const store = window.__BASHO_STORE__;
      const send = store?.getState?.().sendCommand;
      send?.({ type: "RESUME_SIM" });
      for (const d of ww?.decisions?.pendingDecisions ?? []) {
        if (d?.required && d?.options?.[0]?.id) {
          send?.({
            type: "RESOLVE_LOOP_DECISION",
            decisionId: d.id,
            optionId: d.options[0].id,
          });
        }
      }
    });
    // Worker FIFO ordering guarantees the resolutions execute before the
    // tick posted after them — no need to observe their application first.
    await idle();
    await page.evaluate(() => {
      const store = window.__BASHO_STORE__;
      store?.getState?.().sendCommand?.({ type: "TICK_MULTIPLE_DAYS", days: 7 });
    });
    await idle();
  }

  // __BASHO_WORLD__ (the reducer state the search actually reads) converges
  // behind the worker under load — updateWorld dispatches ride
  // startTransition and starve while syncs stream in. Assert on the UI world
  // only after it has had a quiet window to catch up.
  const poolSeeded = await page
    .waitForFunction(
      () => {
        const w = window.__BASHO_WORLD__;
        const pools: NonNullable<NonNullable<typeof w>["recruitment"]["talentPool"]>["pools"] | Record<string, never> = w?.recruitment?.talentPool?.pools ?? {};
        return Object.values(pools).some(
          (p) => (p?.candidatesHidden?.length ?? 0) + (p?.candidatesVisible?.length ?? 0) > 0
        );
      },
      { timeout: 60000 }
    )
    .then(() => true)
    .catch(() => false);
  expect(poolSeeded, "talent pools populated after advancing the sim").toBe(true);

  // The seed loop can exit with a crisis minted by its final tick (the
  // populated-check breaks before the next resolve pass). A world-backed
  // pendingCrisis opens an undismissable modal on /dashboard — its scrim
  // intercepts every search click below (observed: combobox click blocked
  // by data-state=open aria-hidden scrim → 300s timeout, e.g. a "Nightlife
  // Scandal" narrative crisis). Resolve whatever is pending — modals
  // first, then any required decisions — before any UI interaction.
  for (let i = 0; i < 3; i++) {
    const viaCommand = await resolveLoopDecisionCrises(page);
    const viaDom = await resolveCrisisIfPresent(page);
    if (!viaCommand && !viaDom) break;
  }
  await idle();
  const sentResolutions = await page.evaluate(() => {
    // Decision reads come from the worker-backed copy — the worker mints and
    // owns the queue; the UI world can lag a sync behind it and would either
    // re-resolve ids the worker already cleared or miss freshly minted ones.
    const ww = window.__BASHO_STORE__?.getState?.().workerWorld;
    const store = window.__BASHO_STORE__;
    const send = store?.getState?.().sendCommand;
    const beforeVer = store?.getState?.().worldVersion ?? 0;
    let sent = 0;
    send?.({ type: "RESUME_SIM" });
    for (const d of ww?.decisions?.pendingDecisions ?? []) {
      if (d?.required && d?.options?.[0]?.id) {
        send?.({
          type: "RESOLVE_LOOP_DECISION",
          decisionId: d.id,
          optionId: d.options[0].id,
        });
        sent++;
      }
    }
    return { beforeVer, sent };
  });
  if (sentResolutions.sent > 0) {
    await page.waitForFunction(
      (prevVer: number) => {
        const st = window.__BASHO_STORE__?.getState?.();
        const ww = st?.workerWorld;
        const reqLeft = (ww?.decisions?.pendingDecisions ?? []).filter((d) => d?.required).length;
        return (st?.worldVersion ?? 0) > prevVer && !st?.worldSync?.workerBusy && reqLeft === 0;
      },
      sentResolutions.beforeVer,
      { timeout: 30000 }
    );
  }
  await idle();
  // Let any trailing worker sync / startTransition settle before grafting.
  await page.waitForTimeout(500);

  // 3. Graft a searchable prospect into the live world. No canonical command
  //    sequence produces one in a fresh world: the emergency demographic dump
  //    reveals every prospect at the day-14 refresh, domestic candidates are
  //    signed + materialized within the same weekly tick, and the survivors
  //    are all foreign — a pool listVisibleCandidates gates behind
  //    regionalPresence ≥ 40, which a new heya cannot raise quickly.
  //    So reuse a real generated candidate, mark it public, and park it in
  //    the ungated high_school visible list — exercising the real search
  //    projection + deep-link rather than the recruitment lifecycle.
  //
  //    The graft rides the canonical uiWorldRevision → LOAD_WORLD sync path
  //    (updateWorld + syncWorld from the GameContext debug bridge): the sync
  //    machine owns deferral/retry behind any in-flight tick, so the worker
  //    cannot clobber the graft with a pre-graft world the way a raw
  //    clientRevision:0 LOAD_WORLD could be dropped mid-tick. The full idle
  //    predicate (not just workerBusy) guarantees no sync is in flight or
  //    uncommitted when the graft reads the world.
  await waitForWorkerIdle(page);
  const grafted = await page.evaluate(() => {
    const w = window.__BASHO_WORLD__;
    const store = window.__BASHO_STORE__;
    const tp = w?.recruitment?.talentPool;
    const cid = Object.keys(tp?.candidates ?? {})[0];
    if (!tp || !cid) return null;
    // Move the candidate into high_school — strip it from every other pool
    // list first so it holds exactly one membership (SerializationService
    // flags cross-pool IDs as integrity violations).
    type Pools = import("@/engine/types/talent").TalentPoolWorldState["pools"];
    type PoolType = import("@/engine/types/talent").TalentPoolType;
    const stripFromPool = (p: Pools[PoolType]) => ({
      ...p,
      candidatesVisible: (p.candidatesVisible ?? []).filter((id: string) => id !== cid),
      candidatesHidden: (p.candidatesHidden ?? []).filter((id: string) => id !== cid),
    });
    const movedPools: Pools = {
      high_school: stripFromPool(tp.pools.high_school),
      university: stripFromPool(tp.pools.university),
      foreign: stripFromPool(tp.pools.foreign),
    };
    movedPools.high_school = {
      ...movedPools.high_school,
      candidatesVisible: [cid],
    };
    const toArr = <T,>(c: Map<string, T> | Record<string, T> | undefined): T[] => (c instanceof Map ? [...c.values()] : Object.values(c ?? {}));
    const allOyakata = toArr(w.oyakata);
    const uniqueName = <T extends { name?: string }>(list: T[], self: T) =>
      list.filter((x) => x.name === self.name).length === 1;
    const targetNpcO = allOyakata.find(
      (o) =>
        o.heyaId !== w.playerHeyaId && o.name && !o.isEmeritus && uniqueName(allOyakata, o)
    );
    const prevScouting = w.recruitment.playerKnowledge?.scouting ?? {};
    const nextScouting = targetNpcO
      ? Object.fromEntries(
          Object.entries(prevScouting).map(([k, v]) => [
            k,
            v?.publicInfo?.heyaId === targetNpcO.heyaId ? { ...v, timesObserved: 0 } : v,
          ])
        )
      : prevScouting;
    const patched = {
      ...w,
      recruitment: {
        ...w.recruitment,
        playerKnowledge: { ...w.recruitment?.playerKnowledge, scouting: nextScouting },
        talentPool: {
          ...tp,
          candidates: {
            ...tp.candidates,
            [cid]: { ...tp.candidates[cid], visibilityBand: "public" as const },
          },
          pools: movedPools,
        },
      },
    };
    // Canonical sync path: updateWorld commits the graft into the reducer
    // (bumping uiWorldRevision), syncWorld triggers the machine-driven
    // LOAD_WORLD — deferred/retried automatically if a tick is in flight,
    // unlike a raw clientRevision:0 post that sendCommand would drop.
    const preRev = store?.getState?.().worldSync?.localRevision ?? 0;
    const actions = window.__BASHO_GAME_ACTIONS__;
    if (!actions) return null;
    actions.updateWorld(patched);
    actions.syncWorld();
    return { cid, preRev };
  });
  expect(grafted, "a generated candidate exists to graft").toBeTruthy();
  const graftedCid = (grafted as { cid: string }).cid;
  // The worker must acknowledge the grafted revision before any downstream
  // read — minLocalRevision covers the React registration lag between the
  // dispatch above and the machine observing the bump.
  await waitForWorkerIdle(page, {
    minLocalRevision: ((grafted as { preRev?: number }).preRev ?? 0) + 1,
  });
  try {
    await page.waitForFunction(
      (cid) => {
        const w = window.__BASHO_WORLD__;
        const tp = w?.recruitment?.talentPool;
        return (
          tp?.candidates?.[cid]?.visibilityBand === "public" &&
          (tp?.pools?.high_school?.candidatesVisible ?? []).includes(cid)
        );
      },
      graftedCid,
      { timeout: 10000 }
    );
  } catch (err) {
    // Diagnostic: did the grafted world reach the UI (transition committed),
    // or was it clobbered by a later worker WORLD_UPDATED?
    const diag = await page
      .evaluate((cid) => {
        const w = window.__BASHO_WORLD__;
        const st = window.__BASHO_STORE__?.getState?.();
        const tp = w?.recruitment?.talentPool;
        return {
          dayIndex: w?.dayIndexGlobal,
          graftedBand: tp?.candidates?.[cid]?.visibilityBand,
          hsVisible: (tp?.pools?.high_school?.candidatesVisible ?? []).slice(0, 3),
          cidIn: (tp?.pools?.high_school?.candidatesVisible ?? []).includes(cid),
          workerDayIndex: st?.workerWorld?.dayIndexGlobal,
          workerBand: st?.workerWorld?.recruitment?.talentPool?.candidates?.[cid]?.visibilityBand,
          pendingTick: !!st?.worldSync?.workerBusy,
          tickQueued: !!st?.worldSync?.tickQueued,
          rejected: st?.commandRejected ?? null,
          error: st?.error ?? null,
        };
      }, graftedCid)
      .catch(() => "evaluate failed");
    console.log("GRAFT-DIAG", JSON.stringify(diag));
    throw err;
  }
  // The grafted world must be flushed to persistence BEFORE Section 3/5
  // trigger full document reloads via page.goto. Poll the autosave for the
  // graft semantically — a fixed margin past the 2000ms debounce is eaten
  // under parallel load, where serializing + LZ-compressing a multi-MB world
  // can outlast it (the line-730 flake this replaces).
  await waitForAutosaveWorld(
    page,
    `(w) => (w.recruitment?.talentPool?.pools?.high_school?.candidatesVisible ?? []).includes(${JSON.stringify(graftedCid)}) && Object.keys(w.staff ?? {}).length > 0`
  );

  // Pull real entity handles out of the live world (Maps on oyakata/staff,
  // Record on talentPool.candidates — normalize both).
  const fx = await page.evaluate((): EntityFixtures => {
    const w = window.__BASHO_WORLD__;
    if (!w) throw new Error("no live world");
    const toArr = <T,>(c: Map<string, T> | Record<string, T> | undefined): T[] => (c instanceof Map ? [...c.values()] : Object.values(c ?? {}));
    const playerHeyaId = w.playerHeyaId;
    if (!playerHeyaId) throw new Error("no player heya in live world");
    const heya = w.heyas.get(playerHeyaId);
    const allOyakata = toArr(w.oyakata);
    const playerO = allOyakata.find((o) => o.id === heya?.oyakataId);
    if (!playerO) throw new Error("no player oyakata in live world");
    // WS7 gating mirrors hasScoutingCoverage: a rival's archetype label is
    // only rendered when the player's knowledge already covers that heya —
    // so the "label absent" assertion needs an UNSCOUTED rival, not just any.
    const covered = (heyaId: string) =>
      Object.values(w.recruitment.playerKnowledge?.scouting ?? {}).some(
        (s) => s?.publicInfo?.heyaId === heyaId && (s?.timesObserved ?? 0) > 0
      );
    // Same-named elders/staff are legal in this world — optionIdInGroup
    // resolves by display name, so pick fixtures whose names are unique
    // within their bucket or the click lands on a different entity's page.
    const uniqueName = <T extends { name?: string }>(list: T[], self: T) =>
      list.filter((x) => x.name === self.name).length === 1;
    // Oyakata names are inherited elder names and legitimately repeat across
    // historical incumbents. The click path already disambiguates with the
    // heya name, so requiring a globally unique name made the fixture depend
    // on incidental name-generation collisions rather than the behavior under
    // test.
    const npcO = allOyakata.find(
      (o) => o.heyaId !== playerHeyaId && o.name && !o.isEmeritus && !covered(o.heyaId)
    );
    const allStaff = toArr(w.staff);
    const staff = allStaff.find((s) => s.name && uniqueName(allStaff, s)) ?? null;
    const candidates = toArr(w.recruitment?.talentPool?.candidates);
    // Mirror the search gate exactly: only pools listVisibleCandidates can
    // return without regional-presence gating (foreign needs presence ≥40),
    // and names are knowable when public or scouted ≥65.
    const searchablePools: import("@/engine/types/talent").TalentPoolType[] = ["high_school", "university"];
    const pub = candidates.find(
      (c) =>
        c.name &&
        (c.visibilityBand === "public" ||
          (w.recruitment?.talentPool?.playerScouting?.[c.candidateId]?.scoutingLevel ?? 0) >= 65) &&
        searchablePools.some((pt) =>
          w.recruitment?.talentPool?.pools?.[pt]?.candidatesVisible?.includes(c.candidateId)
        )
    );
    let candidatePool: string | null = null;
    if (pub && w.recruitment?.talentPool?.pools) {
      for (const pt of searchablePools) {
        if (w.recruitment?.talentPool.pools[pt]?.candidatesVisible?.includes(pub.candidateId)) {
          candidatePool = pt;
          break;
        }
      }
    }
    const heyaNameOf = (id: string | undefined | null) => {
      if (!id) return null;
      const h = w.heyas instanceof Map ? w.heyas.get(id) : w.heyas?.[id];
      return h?.name ?? null;
    };
    return {
      playerOyakataId: playerO.id,
      playerOyakataName: playerO.name,
      playerHeyaName: heyaNameOf(playerHeyaId),
      npcOyakataId: npcO?.id ?? null,
      npcOyakataName: npcO?.name ?? null,
      npcOyakataArchetype: npcO?.archetype ?? null,
      npcHeyaName: heyaNameOf(npcO?.heyaId),
      staffName: staff?.name ?? null,
      staffIsPlayerOwned: staff?.heyaId === playerHeyaId,
      staffHeyaId: staff?.heyaId ?? null,
      staffHeyaName: heyaNameOf(staff?.heyaId),
      candidateName: pub?.name ?? null,
      candidateId: pub?.candidateId ?? null,
      candidatePool,
    };
  });

  expect(fx.playerOyakataId, "player oyakata exists").toBeTruthy();
  expect(fx.npcOyakataId, "at least one unscouted rival oyakata exists").toBeTruthy();
  // Sections 4–5 are load-bearing claims — fail loudly if the generated
  // world can't exercise them instead of skipping silently.
  expect(fx.staffName, "a named staff member exists").toBeTruthy();
  expect(fx.candidateId, "a public talent-pool candidate exists").toBeTruthy();
  expect(fx.candidatePool, "the candidate sits in a visible pool").toBeTruthy();

  const searchInput = page.getByRole("combobox");
  const dropdown = page.locator("#gs-results");
  const searchFor = async (q: string) => {
    await searchInput.click();
    await searchInput.fill(q);
    await expect(dropdown).toBeVisible({ timeout: 10000 });
  };
  const clickGroupOption = async (group: string, name: string, sub?: string) => {
    const id = await optionIdInGroup(page, group, name, sub);
    expect(id, `a ${group} result matching "${name}"`).not.toBeNull();
    await page.locator(`#${id}`).click();
  };

  // ── 1. Oyakata bucket: player's own elder resolves and navigates ──
  await searchFor(fx.playerOyakataName);
  await expect(dropdown.getByText("Oyakata", { exact: true })).toBeVisible();
  await clickGroupOption("Oyakata", fx.playerOyakataName, fx.playerHeyaName ?? undefined);
  await page.waitForURL(`**/oyakata/${fx.playerOyakataId}`, { timeout: 10000 });

  // Profile renders real state: name as Shippori page title, record card,
  // player's own stable → succession + intel visible.
  const title = page.locator("h1").filter({ hasText: fx.playerOyakataName }).first();
  await expect(title).toBeVisible({ timeout: 10000 });
  await expect(page.getByText("Management Record")).toBeVisible();
  await expect(page.getByText("Basho", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Succession")).toBeVisible();
  await expect(page.locator('[data-testid="oyakata-intel"]')).toBeVisible();

  // Live theme checks — canonical fonts actually applied, not just in CSS.
  await expect(title).toHaveCSS("font-family", /Shippori|Noto Serif/);
  const bodyFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(bodyFont).toMatch(/Spectral/);
  await page.screenshot({ path: "test-results/oyakata-profile.png" });

  // ── 2. Rival oyakata: row renders but archetype intel stays gated ──
  await searchFor(fx.npcOyakataName!);
  const npcOptId = await optionIdInGroup(
    page,
    "Oyakata",
    fx.npcOyakataName!,
    fx.npcHeyaName ?? undefined
  );
  expect(npcOptId, "rival oyakata appears in results").not.toBeNull();
  const npcRow = page.locator(`#${npcOptId}`);
  if (fx.npcOyakataArchetype) {
    const archetypeLabel = fx.npcOyakataArchetype.replace(/_/g, " ");
    await expect(npcRow).not.toContainText(new RegExp(archetypeLabel, "i"));
  }
  await npcRow.click();
  await page.waitForURL(`**/oyakata/${fx.npcOyakataId}`, { timeout: 10000 });
  // Rival profile: public record visible, intel card shows gated copy.
  await expect(page.locator("h1").filter({ hasText: fx.npcOyakataName! }).first()).toBeVisible({
    timeout: 10000,
  });
  await expect(page.getByText("Limited intel").first()).toBeVisible();
  await expect(page.getByText("Succession")).toHaveCount(0);

  // ── 3. /oyakata directory + legacy /stable/oyakata redirect ──
  await page.goto("/oyakata");
  // Full-reload deep link under parallel load: the restored world can be
  // deep in a basho (hundreds of ticker items) — allow generous hydration time.
  await expect(page.getByRole("heading", { name: /Elders of the Kyokai/i })).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByText("All Oyakata")).toBeVisible();
  await expect(page.locator("main").getByText(fx.npcOyakataName!).first()).toBeVisible();

  await page.goto("/stable/oyakata");
  await page.waitForURL(`**/oyakata/${fx.playerOyakataId}`, { timeout: 10000 });

  // ── 4. Staff bucket ──
  if (fx.staffName) {
    await searchFor(fx.staffName);
    await expect(dropdown.getByText("Staff", { exact: true })).toBeVisible();
    await clickGroupOption("Staff", fx.staffName, fx.staffHeyaName ?? undefined);
    const expected = fx.staffIsPlayerOwned ? "**/stable/staff" : `**/stable/${fx.staffHeyaId}`;
    await page.waitForURL(expected, { timeout: 10000 });
  }

  // ── 5. Prospects bucket → /jsa/talent deep link ──
  if (fx.candidateId && fx.candidateName && fx.candidatePool) {
    const graftedCid2 = fx.candidateId;
    // Deterministic flush: the autosave must carry the graft before the
    // reload, however long serialization takes under parallel load.
    await waitForAutosaveWorld(
      page,
      `(w) => (w.recruitment?.talentPool?.pools?.high_school?.candidatesVisible ?? []).includes(${JSON.stringify(graftedCid2)})`
    );
    await page.goto("/dashboard");
    // The goto is a full reload — the world only returns once useRequireWorld
    // restores the autosave. The graft must survive the save/load round-trip.
    await page.waitForFunction(
      // World-handle presence, not a day-count truthiness hack — genesis
      // worlds sit at dayIndexGlobal 0 now that pools are seeded at creation
      // and the seed loop no longer needs to advance the sim.
      () => !!window.__BASHO_WORLD__,
      { timeout: 15000 }
    );
    const graftRestored = await page.evaluate((cid: string) => {
      const w = window.__BASHO_WORLD__;
      const tp = w?.recruitment?.talentPool;
      return (
        tp?.candidates?.[cid]?.visibilityBand === "public" &&
        (tp?.pools?.high_school?.candidatesVisible ?? []).includes(cid)
      );
    }, graftedCid2);
    expect(graftRestored, "grafted prospect survives the save/load round-trip").toBe(true);
    await searchFor(fx.candidateName);
    await expect(dropdown.getByText("Prospects", { exact: true })).toBeVisible();
    await clickGroupOption("Prospects", fx.candidateName);
    await page.waitForURL(/\/jsa\/talent/, { timeout: 10000 });
    expect(page.url()).toContain(`focus=${fx.candidateId}`);
    expect(page.url()).toContain(`pool=${fx.candidatePool}`);
  }

  // ── 5b. Foreign-pool Prospects gating + search + deep link (O6) ──
  // Verify foreign-pool candidates are hidden while regionalPresence < 40,
  // become searchable once regionalPresence >= 40 (using country -> ExhibitionRegion
  // mapping e.g. Russia -> Europe), survive autosave reload, and deep-link to
  // /jsa/talent?pool=foreign&focus=...
  await idle();
  const foreignGraft = await page.evaluate((excludeId: string | null) => {
    const w = window.__BASHO_WORLD__;
    const store = window.__BASHO_STORE__;
    const tp = w?.recruitment?.talentPool;
    const excludeName = excludeId ? tp?.candidates?.[excludeId]?.name : null;
    const cid = Object.keys(tp?.candidates ?? {}).find(
      (id) =>
        id !== excludeId && tp?.candidates?.[id]?.name && tp.candidates[id].name !== excludeName
    );
    if (!tp || !cid) return null;
    const cand = tp.candidates[cid];
    type Pools = import("@/engine/types/talent").TalentPoolWorldState["pools"];
    type PoolType = import("@/engine/types/talent").TalentPoolType;
    const stripFromPool = (p: Pools[PoolType]) => ({
      ...p,
      candidatesVisible: (p.candidatesVisible ?? []).filter((id: string) => id !== cid),
      candidatesHidden: (p.candidatesHidden ?? []).filter((id: string) => id !== cid),
    });
    const movedPools: Pools = {
      high_school: stripFromPool(tp.pools.high_school),
      university: stripFromPool(tp.pools.university),
      foreign: stripFromPool(tp.pools.foreign),
    };
    movedPools.foreign = {
      ...movedPools.foreign,
      candidatesVisible: [...(movedPools.foreign?.candidatesVisible ?? []), cid],
    };
    if (!w.playerHeyaId) throw new Error("no player heya in live world");
    const playerHeya = w.heyas.get(w.playerHeyaId);
    if (!playerHeya) throw new Error("player heya missing from map");
    const nextHeya = { ...playerHeya, regionalPresence: { Europe: 0 } };
    const nextHeyas = new Map(w.heyas).set(w.playerHeyaId, nextHeya);
    const patched = {
      ...w,
      heyas: nextHeyas,
      recruitment: {
        ...w.recruitment,
        talentPool: {
          ...tp,
          candidates: {
            ...tp.candidates,
            [cid]: {
              ...cand,
              originRegion: "Russia",
              nationality: "Russia",
              visibilityBand: "public" as const,
            },
          },
          pools: movedPools,
        },
      },
    };
    const preRev = store?.getState?.().worldSync?.localRevision ?? 0;
    const actions = window.__BASHO_GAME_ACTIONS__;
    if (!actions) return null;
    actions.updateWorld(patched);
    actions.syncWorld();
    return { cid, name: cand.name as string, preRev };
  }, fx.candidateId);
  expect(foreignGraft, "foreign graft candidate exists").toBeTruthy();
  const fCid = (foreignGraft as { cid: string }).cid;
  const fName = (foreignGraft as { name: string }).name;
  await waitForWorkerIdle(page, {
    minLocalRevision: ((foreignGraft as { preRev?: number }).preRev ?? 0) + 1,
  });

  await page.waitForFunction(
    (cid: string) => {
      const w = window.__BASHO_WORLD__;
      return (w?.recruitment?.talentPool?.pools?.foreign?.candidatesVisible ?? []).includes(cid);
    },
    fCid,
    { timeout: 10000 }
  );
  // Deterministic flush: the autosave must carry the foreign graft before
  // the reload — fixed margins past the 2000ms debounce are eaten under
  // parallel load (see the graft-#1 flush note above).
  await waitForAutosaveWorld(
    page,
    `(w) => (w.recruitment?.talentPool?.pools?.foreign?.candidatesVisible ?? []).includes(${JSON.stringify(fCid)})`
  );

  // Below threshold (< 40): foreign prospect must stay hidden from global search.
  await page.goto("/dashboard");
  await page.waitForFunction(
    // World-handle presence, not a day-count truthiness hack — genesis
    // worlds sit at dayIndexGlobal 0 now that pools are seeded at creation
    // and the seed loop no longer needs to advance the sim.
    () => !!window.__BASHO_WORLD__,
    { timeout: 15000 }
  );
  await searchFor(fName);
  const hiddenOpt = await optionIdInGroup(page, "Prospects", fName);
  expect(hiddenOpt, "foreign prospect hidden when regionalPresence < 40").toBeNull();

  // Raise Europe regionalPresence >= 40, persist through reload, and verify search + deep-link.
  await idle();
  const unlocked = await page.evaluate(() => {
    const w = window.__BASHO_WORLD__;
    const store = window.__BASHO_STORE__;
    if (!w) throw new Error("no live world");
    if (!w.playerHeyaId) throw new Error("no player heya in live world");
    const playerHeya = w.heyas.get(w.playerHeyaId);
    if (!playerHeya) throw new Error("player heya missing from map");
    const nextHeya = {
      ...playerHeya,
      regionalPresence: { ...(playerHeya.regionalPresence ?? {}), Europe: 45 },
    };
    const nextHeyas = new Map(w.heyas).set(w.playerHeyaId, nextHeya);
    const patched = { ...w, heyas: nextHeyas };
    const preRev = store?.getState?.().worldSync?.localRevision ?? 0;
    const actions = window.__BASHO_GAME_ACTIONS__;
    if (!actions) return null;
    actions.updateWorld(patched);
    actions.syncWorld();
    return { preRev };
  });
  expect(unlocked, "game actions bridge available for region graft").toBeTruthy();
  await waitForWorkerIdle(page, {
    minLocalRevision: ((unlocked as { preRev?: number } | null)?.preRev ?? 0) + 1,
  });
  await page.waitForFunction(
    () => {
      const w = window.__BASHO_WORLD__;
      const h = w?.playerHeyaId ? w.heyas.get(w.playerHeyaId) : undefined;
      return (h?.regionalPresence?.Europe ?? 0) >= 40;
    },
    { timeout: 10000 }
  );
  // Deterministic flush: the autosave must carry the regionalPresence
  // graft before the reload — fixed margins past the debounce are eaten
  // under parallel load. Serialized heyas are a plain Record.
  await waitForAutosaveWorld(
    page,
    `(w) => {
      const heya = Object.values(w.heyas ?? {}).find((h) => h && h.id === w.playerHeyaId);
      return (heya?.regionalPresence?.Europe ?? 0) >= 40;
    }`
  );

  await page.goto("/dashboard");
  await page.waitForFunction(
    // World-handle presence, not a day-count truthiness hack — genesis
    // worlds sit at dayIndexGlobal 0 now that pools are seeded at creation
    // and the seed loop no longer needs to advance the sim.
    () => !!window.__BASHO_WORLD__,
    { timeout: 15000 }
  );
  await searchFor(fName);
  await expect(dropdown.getByText("Prospects", { exact: true })).toBeVisible();
  await clickGroupOption("Prospects", fName);
  await page.waitForURL(/\/jsa\/talent/, { timeout: 10000 });
  expect(page.url()).toContain(`focus=${fCid}`);
  expect(page.url()).toContain("pool=foreign");
  await expect(page.locator(`#candidate-${fCid}`)).toBeVisible({ timeout: 10000 });

  // ── 6. Search group-header typography (mono section labels) ──
  await page.goto("/dashboard");
  await searchFor(fx.playerOyakataName);
  const groupHeader = dropdown.getByText("Oyakata", { exact: true });
  await expect(groupHeader).toHaveCSS("font-family", /JetBrains Mono/);
  await expect(groupHeader).toHaveCSS("text-transform", "uppercase");
  await page.screenshot({ path: "test-results/search-dropdown.png" });
});
