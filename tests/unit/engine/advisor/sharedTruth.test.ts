/**
 * L7 red-test gate — C13.3 advisor parity.
 *
 * The contract (exact):
 * - AdvisorService consumes the IDENTICAL assessment functions for the player
 *   heya (buildFinanceAssessment etc.) — same truth, same numbers. Test:
 *   byte-identical assessment objects as NPC evaluators given the same
 *   fixture input — direct equality assertion.
 * - Advisor output frames tradeoffs: each recommendation carries
 *   considerationsFor / considerationsAgainst qualitative arrays; never a
 *   single "optimal" answer.
 * - Advisor visibility uses only information the player legitimately has
 *   (own stable exact, others banded).
 *
 * RED state: the advisor does not expose its assessment-building seam and
 * carries no considerations arrays.
 */
import { describe, expect, it } from "vitest";
import { buildAdvisorAssessments, generateRecommendations } from "@/engine/npc/advisor/AdvisorService";
import { buildFinanceAssessment, L1_INTERIM_RESERVE_TARGET_MONTHS } from "@/engine/npc/cognition/stateAssessment";
import { createWorldFixture, createHeyaFixture } from "@tests/helpers/utils/factoryCore";
import { toIdMap } from "@/engine/utils/index";
import type { WorldState } from "@/engine/types/world";

const PLAYER_HEYA_ID = "heya-player";

function fixtureWorld(funds: number): WorldState {
  const player = createHeyaFixture(PLAYER_HEYA_ID, { funds } as never);
  return createWorldFixture({
    seed: "l7-shared-truth",
    year: 2027,
    week: 12,
    playerHeyaId: PLAYER_HEYA_ID,
    heyas: toIdMap([player]),
  } as never);
}

describe("C13.3 — advisor parity: byte-identical assessment objects", () => {
  it("the advisor's finance assessment is byte-identical to the evaluator's", () => {
    const world = fixtureWorld(5_000_000);
    const advisorSide = buildAdvisorAssessments(world, PLAYER_HEYA_ID);
    const evaluatorSide = buildFinanceAssessment(world, PLAYER_HEYA_ID, {
      reserveTargetMonths: L1_INTERIM_RESERVE_TARGET_MONTHS,
    });
    // direct equality assertion — the contract exactly
    expect(advisorSide.finance).toEqual(evaluatorSide);
    expect(JSON.stringify(advisorSide.finance)).toBe(JSON.stringify(evaluatorSide));
  });

  it("identical inputs produce identical advisor assessments — purity pin", () => {
    const world = fixtureWorld(5_000_000);
    const a = buildAdvisorAssessments(world, PLAYER_HEYA_ID);
    const b = buildAdvisorAssessments(world, PLAYER_HEYA_ID);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe("C13.3 — tradeoff framing, never a single optimal answer", () => {
  it("finance recommendations carry considerationsFor AND considerationsAgainst when both exist", () => {
    // mid-runway fixture: both sides of the tradeoff genuinely exist —
    // spending preserves competitive trajectory (for) but deepens the
    // runway problem (against).
    const world = fixtureWorld(5_000_000);
    const recs = generateRecommendations(world, PLAYER_HEYA_ID);
    const financeRecs = recs.filter((r) => r.category === "finance");
    expect(financeRecs.length).toBeGreaterThan(0);
    for (const r of financeRecs) {
      expect(Array.isArray(r.considerationsFor), `recommendation ${r.id} missing considerationsFor`).toBe(true);
      expect(Array.isArray(r.considerationsAgainst), `recommendation ${r.id} missing considerationsAgainst`).toBe(true);
      if (r.considerationsFor!.length > 0) {
        expect(typeof r.considerationsFor![0]).toBe("string");
      }
    }
    // at least one finance recommendation must present BOTH sides —
    // tradeoff framing is the contract, not one-sided advocacy
    const both = financeRecs.filter(
      (r) => (r.considerationsFor?.length ?? 0) > 0 && (r.considerationsAgainst?.length ?? 0) > 0
    );
    expect(both.length).toBeGreaterThan(0);
  });

  it("no recommendation is framed as the single optimal answer", () => {
    const world = fixtureWorld(5_000_000);
    const recs = generateRecommendations(world, PLAYER_HEYA_ID);
    for (const r of recs) {
      const text = `${r.title} ${r.detail}`.toLowerCase();
      expect(text).not.toMatch(/the optimal (move|choice|answer)/);
      expect(text).not.toMatch(/you must\b/);
      expect(text).not.toMatch(/the correct decision/);
    }
  });
});
