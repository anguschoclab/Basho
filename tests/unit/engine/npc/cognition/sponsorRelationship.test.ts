/**
 * sponsorRelationship.test.ts — L3 red-test gate for sponsor logic as a
 * relationship decision (plan-d4440296c7a233a4 §4 L3 item 4).
 *
 * Pins:
 *  - sponsor pursuit utility responds to relationship strength and
 *    obligation state — not just tier pricing;
 *  - donor fatigue (the C12.3 emergency-drive cost) halves recruitment
 *    utility during its 6-month cooldown;
 *  - a sanctioned heya never recruits sponsors — the visibility
 *    constraint: no business association lends public backing to a
 *    stable under JSA sanction.
 */
import { describe, it, expect } from "vitest";
import { sponsorPursuitUtility } from "@/engine/npc/strategy/npcSponsorStrategyHelpers";

describe("sponsorPursuitUtility — relationship-driven, not tier-only", () => {
  const base = {
    tier: "T2" as const,
    relationshipStrength: 1 as const,
    donorFatigueMonthsRemaining: 0,
    governanceStatus: "good_standing" as const,
  };

  it("utility rises with relationship strength at fixed tier", () => {
    const weak = sponsorPursuitUtility({ ...base, relationshipStrength: 1 });
    const strong = sponsorPursuitUtility({ ...base, relationshipStrength: 5 });
    expect(strong).toBeGreaterThan(weak);
  });

  it("donor fatigue halves the utility exactly", () => {
    const fresh = sponsorPursuitUtility({ ...base, relationshipStrength: 3 });
    const fatigued = sponsorPursuitUtility({ ...base, relationshipStrength: 3, donorFatigueMonthsRemaining: 3 });
    expect(fatigued).toBeCloseTo(fresh / 2, 6);
  });

  it("full fatigue expiry restores the utility", () => {
    const fresh = sponsorPursuitUtility({ ...base, relationshipStrength: 3 });
    const expired = sponsorPursuitUtility({ ...base, relationshipStrength: 3, donorFatigueMonthsRemaining: 0 });
    expect(expired).toBeCloseTo(fresh, 6);
  });

  it("a sanctioned heya has zero pursuit utility — the visibility constraint", () => {
    expect(sponsorPursuitUtility({ ...base, relationshipStrength: 5, governanceStatus: "sanctioned" })).toBe(0);
  });

  it("probation does not zero the utility (only hard sanction invokes the constraint)", () => {
    const probated = sponsorPursuitUtility({ ...base, relationshipStrength: 3, governanceStatus: "probation" });
    expect(probated).toBeGreaterThan(0);
  });
});
