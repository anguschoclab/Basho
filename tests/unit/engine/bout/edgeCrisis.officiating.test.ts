/**
 * edgeCrisis.officiating.test.ts — D13 architectural contract tests for the
 * downstream officiating semantics of multi-tick edge crises.
 *
 * Validated defect: once crises become multi-tick, intermediate ticks
 * naturally log `escaped: false` entries. Today's consumers cannot
 * distinguish those from terminal edge finishes:
 *  - missedCall.ts `hasCloseEdgeFinish` treats ANY `escaped === false` crisis
 *    log as a reviewable close finish — phantom reviews for bouts that ended
 *    cleanly elsewhere;
 *  - resultBuilders.ts flags `monoii` if ANY crisis log carries
 *    `controversial === true` — intermediate near-miss ticks would manufacture
 *    mono-ii even when the bout ends decisively mid-ring.
 *
 * Target semantics: controversy/monoii/review signals are TERMINAL-only —
 * they attach to the entry that actually ends the bout at the rope
 * (forced: true), never to intermediate struggle ticks.
 *
 * RED verification: the intermediate-tick missed-call test fails today
 * because hasCloseEdgeFinish is terminal-blind. The terminal-reviewability
 * tests are guards that must keep passing.
 */
import { describe, it, expect } from "vitest";
import { rollMissedCallReview } from "@/engine/bout/resolution/missedCall";
import { buildBoutResultV2 } from "@/engine/bout/physics/resultBuilders";
import { generateGyoji, generateShimpan } from "@/engine/officials/GyojiService";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { BoutResult, BoutLogEntry } from "@/engine/types/basho";
import { initEngineStateV2 } from "@/engine/bout/physics/initState";

function resultFor(overrides: Partial<BoutResult> = {}): BoutResult {
  return {
    boutId: "oc-1",
    day: 5,
    winner: "east",
    winnerRikishiId: "r-east",
    loserRikishiId: "r-west",
    kimarite: "yorikiri",
    kimariteName: "Yorikiri",
    stance: "belt-dominant",
    tachiaiWinner: "east",
    duration: 10,
    upset: false,
    isKinboshi: false,
    log: [{ phase: "finish", data: {} }],
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
    ...overrides,
  };
}

function officialsWorld() {
  return MockFactory.createWorld({
    gyojiPool: [generateGyoji("oc-gy", "sanyaku", 0)],
    shimpanPool: [0, 1, 2, 3, 4].map((i) => generateShimpan("oc-sh", i)),
  });
}

describe("missed-call review — intermediate crisis ticks are not finishes", () => {
  it("ignores escaped:false entries that are followed by continuation or escape", () => {
    // The canonical multi-tick shape: defender fails to escape on tick 1
    // (escaped: false — a NON-terminal struggle tick), escapes on tick 2,
    // and the bout later ends mid-ring by a throw. Nothing about this finish
    // is a close edge call.
    const world = officialsWorld();
    let fired = 0;
    for (let i = 0; i < 100; i++) {
      const r = resultFor({
        kimarite: "uwatenage",
        boutId: `oc-int-${i}`,
        log: [
          { phase: "edge_crisis", data: { side: "west", escaped: false, ticksInCrisis: 1 } },
          { phase: "edge_crisis", data: { side: "west", escaped: true, ticksInCrisis: 2 } },
          { phase: "engagement", data: { tick: 8 } },
          { phase: "finish", data: {} },
        ],
      });
      rollMissedCallReview(r, world, `oc-seed-int-${i}`);
      if (r.monoii) fired++;
    }
    expect(fired).toBe(0);
  });

  it("a clean forced-out remains reviewable despite intermediate struggle ticks (no overcorrection)", () => {
    // Multi-tick crisis ending in a clean dominant forced-out: the terminal
    // entry carries forced: true, so the finish IS an edge finish and the
    // design intent (occasional proactive scrutiny of unflagged edge
    // finishes) still applies. Intermediate ticks must not ADD reviewability,
    // but they must not subtract the terminal entry's either.
    const world = officialsWorld();
    let fired = 0;
    for (let i = 0; i < 200; i++) {
      const r = resultFor({
        kimarite: "yorikiri",
        boutId: `oc-clean-${i}`,
        log: [
          { phase: "edge_crisis", data: { side: "west", escaped: false, ticksInCrisis: 1 } },
          { phase: "edge_crisis", data: { side: "west", escaped: false, ticksInCrisis: 2 } },
          {
            phase: "edge_crisis",
            data: { side: "west", escaped: false, forced: true, ticksInCrisis: 3, controversial: false },
          },
          { phase: "finish", data: {} },
        ],
      });
      rollMissedCallReview(r, world, `oc-seed-clean-${i}`);
      if (r.monoii) fired++;
    }
    expect(fired).toBeGreaterThan(0);
    expect(fired).toBeLessThan(60);
  });
});

describe("missed-call review — terminal edge finishes remain reviewable (guard)", () => {
  it("a terminal forced-out without controversy still draws occasional proactive review", () => {
    const world = officialsWorld();
    let fired = 0;
    for (let i = 0; i < 200; i++) {
      const r = resultFor({
        kimarite: "yorikiri",
        boutId: `oc-term-${i}`,
        log: [
          {
            phase: "edge_crisis",
            data: { side: "west", escaped: false, forced: true, ticksInCrisis: 2 },
          },
          { phase: "finish", data: {} },
        ],
      });
      rollMissedCallReview(r, world, `oc-seed-term-${i}`);
      if (r.monoii) fired++;
    }
    // Same wide deterministic-safe band as the legacy hiwaza test.
    expect(fired).toBeGreaterThan(0);
    expect(fired).toBeLessThan(60);
  });

  it("crisis entries in a timeout-ended bout do not manufacture review", () => {
    // Edge case: the bout reaches the tick cap mid-crisis and resolves by
    // timeout — it did not end at the rope, so no edge review is legitimate.
    const world = officialsWorld();
    for (let i = 0; i < 60; i++) {
      const r = resultFor({
        kimarite: "yorikiri",
        boutId: `oc-to-${i}`,
        isTimeout: true,
        log: [
          { phase: "edge_crisis", data: { side: "east", escaped: false, ticksInCrisis: 1 } },
          { phase: "edge_crisis", data: { side: "east", escaped: false, ticksInCrisis: 2 } },
          { phase: "bout_timeout", data: { decisionBasis: "east_stability" } },
        ],
      });
      rollMissedCallReview(r, world, `oc-seed-to-${i}`);
      expect(r.monoii).toBeFalsy();
    }
  });
});

describe("result monoii derivation — controversy is terminal-only", () => {
  function buildWithLog(log: BoutLogEntry[]): BoutResult {
    const east = mockRikishi("r-east", { shikona: "Alpha" });
    const west = mockRikishi("r-west", { shikona: "Beta" });
    const bout = { id: "oc-build", day: 5, rikishiEastId: east.id, rikishiWestId: west.id };
    const st = initEngineStateV2(bout, east, west);
    st.tick = 10;
    return buildBoutResultV2(bout, east, west, st, "east", "uwatenage", log, false);
  }

  it("non-terminal controversial entries do not flag monoii when the bout continues past them", () => {
    // Intermediate crisis tick that was marginal (controversial) but NOT the
    // end of the bout — the defender escaped and the finish came mid-ring.
    const result = buildWithLog([
      { phase: "edge_crisis", data: { side: "west", escaped: false, ticksInCrisis: 1, controversial: true } },
      { phase: "edge_crisis", data: { side: "west", escaped: true, ticksInCrisis: 2 } },
      { phase: "engagement", data: { tick: 9 } },
      { phase: "finish", data: {} },
    ]);
    expect(result.monoii).toBeFalsy();
  });

  it("terminal controversial edge entries still flag monoii (guard)", () => {
    const result = buildWithLog([
      {
        phase: "edge_crisis",
        data: { side: "west", escaped: false, forced: true, controversial: true, ticksInCrisis: 2 },
      },
      { phase: "finish", data: {} },
    ]);
    expect(result.monoii).toBe(true);
  });
});
