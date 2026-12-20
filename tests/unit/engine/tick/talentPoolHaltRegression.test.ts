/**
 * talentPoolHaltRegression.test.ts
 * ================================
 * T6 — end-to-end regression test for the search-oyakata e2e failure.
 *
 * Replicates the exact interactive worker cadence that leaves the talent
 * pipeline empty forever at HEAD:
 *   - genesis seed `search-oyakata-e2e-v1` produces a moderate+ injury in the
 *     first basho week, minting a blocking `kyujo_decision` mid-chunk
 *   - `TICK_MULTIPLE_DAYS` never passes haltOnPendingDecision, so the 7-day
 *     chunk burns through the gate day with the tick suppressed
 *   - the blocked gate consumes dayIndexGlobal 14 while the weekly counter
 *     holds at threshold, so the pipeline next runs on day 15+ — permanently
 *     off the `dayIndex % 14` phase the refresh is keyed to
 *   - the world then hits the senshuraku wall with `candidates: {}` — the
 *     exact state the e2e spec observes
 *
 * The test drives best-case resolution (every required decision resolved
 * immediately with its first option) — even that cannot save the absolute
 * cadence at HEAD. After the elapsed-weeks cadence fix, the refresh fires on
 * the first weekly tick whose gap reaches 2 weeks regardless of dayIndex
 * phase, and the pools populate well before the senshuraku wall.
 *
 * Cost: ~3s (genesis ~60ms + three fast-forwarded chunks; later chunks no-op
 * at the wall). Within the 10s fast-file budget — generateInitialWorld is
 * explicitly permitted in unit tests when not paired with simulateEntireBasho.
 */

import { describe, it, expect } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFastOrchestrator } from "@/engine/tick/tickOrchestrator";
import { resolveLoopDecision } from "@/engine/npc/decision/LoopDecisionEngine";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";

const SEED = "search-oyakata-e2e-v1";

function totalCandidates(world: WorldState): number {
  return Object.keys(world.recruitment?.talentPool?.candidates ?? {}).length;
}

function poolSummary(world: WorldState): string {
  const tp = world.recruitment?.talentPool;
  if (!tp) return "no talentPool";
  return (["high_school", "university", "foreign"] as const)
    .map(
      (k) =>
        `${k}:h${tp.pools[k]?.candidatesHidden?.length ?? 0}/v${tp.pools[k]?.candidatesVisible?.length ?? 0}`
    )
    .join(" ");
}

/** Best-case interactive resolution: every required decision resolved with
 *  its first option the moment the chunk ends, plus any crisis-only id (the
 *  resolveLoopDecision desync fallback clears a pendingCrisis whose decision
 *  is not in the queue). */
function resolveAllBlocking(world: WorldState): { world: WorldState; resolved: number } {
  let resolved = 0;
  let guard = 0;
  while (guard++ < 12) {
    const pend = (world.decisions.pendingDecisions ?? []).filter((d) => d.required);
    const crisisId = world.decisions.pendingCrisis?.id;
    if (pend.length === 0 && !crisisId) break;
    const target = pend[0];
    const id = target?.id ?? crisisId;
    if (!id) break;
    const opt = target?.options?.[0]?.id ?? world.decisions.pendingCrisis?.options?.[0]?.id;
    if (!opt) break;
    world = resolveImpacts(world, [resolveLoopDecision(world, id, opt)]);
    resolved++;
  }
  return { world, resolved };
}

describe("interactive halt cadence — talent pool regression (T6)", () => {
  it("talent pools populate despite blocking decisions displacing the weekly gates", () => {
    let world = generateInitialWorld(SEED);

    // Drain the pipeline to the exact pre-refresh genesis state. This keeps
    // the regression honest across the genesis-seeding workstream: the test
    // must prove a starved pipeline reseeds through halt-displaced gates,
    // not merely that candidates exist because genesis planted them.
    const tp = world.recruitment.talentPool!;
    for (const pt of ["high_school", "university", "foreign"] as const) {
      tp.pools[pt].candidatesHidden = [];
      tp.pools[pt].candidatesVisible = [];
      tp.pools[pt].lastRefreshWeek = world.week;
    }
    tp.candidates = {};
    expect(totalCandidates(world)).toBe(0);

    let requiredResolved = 0;
    let populated = false;
    // Two chunks suffice to cross the displaced gate: post-fix the refresh
    // fires on the first displaced weekly tick of week 3 (day ~15-16, inside
    // the second chunk). Tail days after the refresh are trimmed by the
    // day-by-day finish below — they only burn sim time in bout resolution.
    for (let chunk = 0; chunk < 2 && !populated; chunk++) {
      world = advanceDaysFastOrchestrator(world, 7);
      const out = resolveAllBlocking(world);
      world = out.world;
      requiredResolved += out.resolved;
      populated = totalCandidates(world) > 0;
    }
    // Day-by-day finish: stop the moment the pipeline populates instead of
    // burning a full third chunk on post-refresh basho days.
    for (let day = 0; day < 7 && !populated; day++) {
      world = advanceDaysFastOrchestrator(world, 1);
      const out = resolveAllBlocking(world);
      world = out.world;
      requiredResolved += out.resolved;
      populated = totalCandidates(world) > 0;
    }

    // Honesty guard: the regression scenario must actually engage — if future
    // tuning stops minting blocking decisions for this seed, the test degrades
    // to the pristine path (which passed even before the fix) and must be
    // re-seeded or re-instrumented rather than silently going vacuous.
    expect(
      requiredResolved,
      "regression scenario did not engage: no blocking decisions minted for this seed — " +
        "the test no longer exercises the halt-displaced cadence and must be re-seeded"
    ).toBeGreaterThan(0);

    expect(
      totalCandidates(world),
      `talent pipeline must populate despite halt displacement — ` +
        `day=${world.dayIndexGlobal} week=${world.week} bashoDay=${world.competition.basho?.day ?? "-"} ` +
        `phase=${world.cyclePhase} pools=[${poolSummary(world)}]`
    ).toBeGreaterThan(0);
  }, 15000);
});
