/**
 * src/engine/__tests__/governance/GovernanceService.test.ts
 * ==========================================================
 * Tests for scandal reporting and weekly governance tick.
 *
 * Key behaviors:
 *   - reportScandal: adds 5 / 15 / 30 to scandalScore by severity
 *   - tickWeekGovernance: decays score by 1/week, syncs governanceStatus
 *   - Status thresholds (post-decay): 0-14 = good_standing, 15-29 = warning,
 *                                      30-59 = probation, 60+ = sanctioned
 */

import { describe, it, expect } from "vitest";
import { reportScandal } from "@/engine/governance/services/ScandalService";
import { phase01_week_governance } from "@/engine/tick/phases/phase01_week_governance";
import { PoliticalFavorsService } from "@/engine/governance/services/PoliticalFavorsService";
import { POLITICAL_FAVOR_ADVANCE_PAYOUT } from "@/constants/engine/economic";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import { assertDefined } from "@tests/helpers/assertions";

// ── Setup ──────────────────────────────────────────────────────────────────

function makeWorld(heyaId = "h1", initialScore = 0): WorldState {
  const heya = createHeyaFixture(heyaId, {
    scandalScore: initialScore,
    governanceStatus: "good_standing",
  });
  const world = createWorldFixture();
  world.playerHeyaId = heyaId;
  world.heyas.set(heyaId, heya);
  return world;
}

// ── reportScandal ──────────────────────────────────────────────────────────

describe("reportScandal — score bumps", () => {
  it("adds 5 for minor severity", () => {
    const world = makeWorld();
    const impact = reportScandal(world, "h1", "minor", "misconduct");
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.scandalScore).toBe(5);
  });

  it("adds 15 for major severity", () => {
    const world = makeWorld();
    const impact = reportScandal(world, "h1", "major", "betting scandal");
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.scandalScore).toBe(15);
  });

  it("adds 30 for critical severity", () => {
    const world = makeWorld();
    const impact = reportScandal(world, "h1", "critical", "match fixing");
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.scandalScore).toBe(30);
  });

  it("accumulates across multiple scandals", () => {
    const world = makeWorld();
    const impact1 = reportScandal(world, "h1", "minor", "incident 1"); // +5
    const updatedWorld1 = resolveImpacts(world, [impact1]);
    const impact2 = reportScandal(updatedWorld1, "h1", "major", "incident 2"); // +15
    const updatedWorld2 = resolveImpacts(updatedWorld1, [impact2]);
    expect(updatedWorld2.heyas.get("h1")!.scandalScore).toBe(20);
  });

  it("is a no-op for a non-existent heya", () => {
    const world = makeWorld();
    expect(() => reportScandal(world, "ghost", "minor", "test")).not.toThrow();
  });
});

describe("reportScandal — governance log", () => {
  it("creates a ruling entry in world.economy.governanceLog", () => {
    const world = makeWorld();
    const impact = reportScandal(world, "h1", "major", "betting");
    const updatedWorld = resolveImpacts(world, [impact]);
    const log = assertDefined(updatedWorld.economy.governanceLog);
    expect(log).toHaveLength(1);
    expect(log[0].heyaId).toBe("h1");
  });

  it("ruling records the correct scandalScoreDelta", () => {
    const world = makeWorld();
    const impact = reportScandal(world, "h1", "critical", "match fixing");
    const updatedWorld = resolveImpacts(world, [impact]);
    const log = assertDefined(updatedWorld.economy.governanceLog);
    expect(log[0].effects.scandalScoreDelta).toBe(30);
  });

  it("ruling severity maps: critical→high, major→medium, minor→low", () => {
    const world = makeWorld();
    const impact = reportScandal(world, "h1", "critical", "critical event");
    const updatedWorld = resolveImpacts(world, [impact]);
    const log = assertDefined(updatedWorld.economy.governanceLog);
    expect(log[0].severity).toBe("high");
  });
});

// ── phase01_week_governance — decay ─────────────────────────────────────────────

describe("phase01_week_governance — scandal score decay", () => {
  it("decays by 1 per week", () => {
    const world = makeWorld("h1", 10);
    const impact = phase01_week_governance(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.scandalScore).toBe(9);
  });

  it("does not decay below 0", () => {
    const world = makeWorld("h1", 0);
    const impact = phase01_week_governance(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.scandalScore).toBe(0);
  });

  it("handles score of 1 correctly (floors at 0)", () => {
    const world = makeWorld("h1", 1);
    const impact = phase01_week_governance(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.scandalScore).toBe(0);
  });
});

// ── phase01_week_governance — status thresholds ─────────────────────────────────
// Note: decay runs BEFORE status evaluation. Tests set score so that
// post-decay value lands on the intended threshold.

describe("phase01_week_governance — status threshold transitions", () => {
  it("remains 'good_standing' when post-decay score is 14 (< 15)", () => {
    const world = makeWorld("h1", 15); // decays to 14
    const impact = phase01_week_governance(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.governanceStatus).toBe("good_standing");
  });

  it("transitions to 'warning' when post-decay score is exactly 15", () => {
    const world = makeWorld("h1", 16); // decays to 15
    const impact = phase01_week_governance(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.scandalScore).toBe(15);
    expect(updatedWorld.heyas.get("h1")!.governanceStatus).toBe("warning");
  });

  it("transitions to 'probation' when post-decay score is 30", () => {
    const world = makeWorld("h1", 31); // decays to 30
    const impact = phase01_week_governance(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.governanceStatus).toBe("probation");
  });

  it("transitions to 'sanctioned' when post-decay score is 60", () => {
    const world = makeWorld("h1", 61); // decays to 60
    const impact = phase01_week_governance(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.governanceStatus).toBe("sanctioned");
  });

  it("does not change status when score remains in same band", () => {
    const world = makeWorld("h1", 5); // decays to 4, still good_standing
    world.heyas.get("h1")!.governanceStatus = "good_standing";
    const impact = phase01_week_governance(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    expect(updatedWorld.heyas.get("h1")!.governanceStatus).toBe("good_standing");
  });

  it("handles multiple heyas independently", () => {
    const world = createWorldFixture();
    world.playerHeyaId = "h1";
    world.heyas.set(
      "h1",
      createHeyaFixture("h1", { scandalScore: 31, governanceStatus: "good_standing" })
    );
    world.heyas.set(
      "h2",
      createHeyaFixture("h2", { scandalScore: 5, governanceStatus: "good_standing" })
    );

    const impact = phase01_week_governance(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    expect(updatedWorld.heyas.get("h1")!.governanceStatus).toBe("probation");
    expect(updatedWorld.heyas.get("h2")!.governanceStatus).toBe("good_standing");
  });
});

/**
 * V18 — advance_payout is a stipend advance, not a gift.
 *
 * `requestFavor(…, "advance_payout")` deducts 25 political capital and
 * credits POLITICAL_FAVOR_ADVANCE_PAYOUT to heya funds, but records no
 * advance draw and nothing ever docks the monthly stipend — the favor is a
 * repeatable money printer. Each redemption below goes through the real
 * command path (requestFavor → resolveImpacts), so the second draw sees the
 * post-first-redemption world and still pays out.
 */
describe("V18 — advance_payout cannot mint repeatable funds", () => {
  it("a second stipend advance inside the same month credits nothing further", () => {
    const world = makeWorld("h1");
    world.heyas.get("h1")!.politicalCapital = 100;
    const prior = world.heyas.get("h1")!.funds;

    const w1 = resolveImpacts(world, [
      PoliticalFavorsService.requestFavor(world, "h1", "advance_payout"),
    ]);
    const afterFirst = w1.heyas.get("h1")!.funds;
    // The advance itself is legitimate — control that it pays once.
    expect(afterFirst).toBe(prior + POLITICAL_FAVOR_ADVANCE_PAYOUT);

    const w2 = resolveImpacts(w1, [
      PoliticalFavorsService.requestFavor(w1, "h1", "advance_payout"),
    ]);
    // An advance on THE monthly stipend can be drawn once per period —
    // nothing marks the draw today, so the second redemption mints
    // another payout (repeatable print for 25 political capital each).
    expect(w2.heyas.get("h1")!.funds).toBe(afterFirst);
  });
});

/**
 * C11.4 — the matchmaking favor is the player surface of the canonical
 * torikumi-influence mechanism. Registration reorders FUTURE days' pairing
 * preference, so a purchase is meaningful any time before the senshuraku
 * weekend; once only exempt days remain it is a guaranteed waste and must
 * be refused, mirroring the insufficient-capital no-op convention. The cost
 * is exact: 8 political capital per requested bout, debited at registration.
 */
describe("C11.4 — matchmaking influence favor through canonical registration", () => {
  it("refuses at the senshuraku weekend — no capital spent, no registration", () => {
    const world = makeWorld("h1");
    world.heyas.get("h1")!.politicalCapital = 100;
    world.cyclePhase = "active_basho";
    world.competition.basho = { ...(world.competition.basho ?? {}), day: 13 } as never;
    // A rivalry must exist for the default target resolution.
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {},
      heyaRivalryPairs: {
        "h1|h2": { id: "h1|h2", heyaAId: "h1", heyaBId: "h2", heat: 50, aWins: 1, bWins: 1 },
      },
    } as never;

    const impact = PoliticalFavorsService.requestFavor(world, "h1", "matchmaking_avoid");
    const updated = resolveImpacts(world, [impact]);

    expect(updated.heyas.get("h1")!.politicalCapital).toBe(100);
    expect(updated.competition.torikumiInfluence?.registrations ?? []).toHaveLength(0);
  });

  it("registers mid-basho before the weekend — influence applies to future days", () => {
    const world = makeWorld("h1");
    world.heyas.get("h1")!.politicalCapital = 100;
    world.cyclePhase = "active_basho";
    world.competition.basho = { ...(world.competition.basho ?? {}), day: 5 } as never;
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {},
      heyaRivalryPairs: {
        "h1|h2": { id: "h1|h2", heyaAId: "h1", heyaBId: "h2", heat: 50, aWins: 1, bWins: 1 },
      },
    } as never;

    const impact = PoliticalFavorsService.requestFavor(world, "h1", "matchmaking_avoid");
    const updated = resolveImpacts(world, [impact]);

    // Exact cost: one bout × 8 capital, debited at registration.
    expect(updated.heyas.get("h1")!.politicalCapital).toBe(92);
    const regs = updated.competition.torikumiInfluence?.registrations ?? [];
    expect(regs).toHaveLength(1);
    expect(regs[0].heyaId).toBe("h1");
    expect(regs[0].direction).toBe("avoid");
    // The legacy day-1 override channel is NOT written — the favor now
    // flows exclusively through canonical registration.
    expect(updated.competition.matchmakingOverride).toBeUndefined();
  });

  it("a two-bout registration debits exactly 16 capital", () => {
    const world = makeWorld("h1");
    world.heyas.get("h1")!.politicalCapital = 100;
    world.cyclePhase = "pre_basho";
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {},
      heyaRivalryPairs: {
        "h1|h2": { id: "h1|h2", heyaAId: "h1", heyaBId: "h2", heat: 50, aWins: 1, bWins: 1 },
      },
    } as never;

    const impact = PoliticalFavorsService.requestFavor(world, "h1", "matchmaking_avoid", {
      direction: "attract",
      boutsTotal: 2,
    });
    const updated = resolveImpacts(world, [impact]);

    expect(updated.heyas.get("h1")!.politicalCapital).toBe(84);
    const regs = updated.competition.torikumiInfluence?.registrations ?? [];
    expect(regs).toHaveLength(1);
    expect(regs[0].direction).toBe("attract");
    expect(regs[0].boutsTotal).toBe(2);
  });
});
