/**
 * rescueCrisisLogic.test.ts — L3 red-test gate for the C12.5/C12.6 crisis
 * response logic (plan-d4440296c7a233a4 §3 C12.5-6, §4 L3 item 2).
 *
 * Pins:
 *  - seek_pardon is a governance-relief response, never a cash response —
 *    it is NEVER selectable for financial_insolvency crises, across every
 *    archetype;
 *  - an insolvency crisis always offers ≥ 1 monetary path, or merger-
 *    solicitation when no monetary path is affordable;
 *  - merger-solicitation appears exactly when the C12.6 predicate holds:
 *    runway desperate AND total obligations > 24 months of burn AND no
 *    affordable rescue path.
 */
import { describe, it, expect } from "vitest";
import {
  rescueMenuForCrisis,
  shouldOfferMergerSolicitation,
} from "@/engine/npc/cognition/rescueObligations";

const ALL_ARCHETYPES = [
  "traditionalist",
  "scientist",
  "gambler",
  "nurturer",
  "tyrant",
  "publicityHawk",
  "survivor",
  "patriarch",
] as const;

describe("seek_pardon gating (C12.5)", () => {
  it("is never offered for financial_insolvency crises — any archetype", () => {
    for (const archetype of ALL_ARCHETYPES) {
      const menu = rescueMenuForCrisis({
        crisisKind: "financial_insolvency",
        archetype,
        runwayBand: "desperate",
        governanceStatus: "good_standing",
      });
      expect(menu).not.toContain("seek_pardon");
    }
  });

  it("remains available for governance-driven crises", () => {
    const menu = rescueMenuForCrisis({
      crisisKind: "governance_audit",
      archetype: "traditionalist",
      runwayBand: "comfortable",
      governanceStatus: "probation",
    });
    expect(menu).toContain("seek_pardon");
  });

  it("insolvency crises always offer at least one monetary path", () => {
    for (const archetype of ALL_ARCHETYPES) {
      const menu = rescueMenuForCrisis({
        crisisKind: "financial_insolvency",
        archetype,
        runwayBand: "desperate",
        governanceStatus: "good_standing",
      });
      const monetary = ["bridge_loan", "faction_solidarity", "supporter_drive", "emergency_loan"];
      expect(menu.some((m) => monetary.includes(m))).toBe(true);
    }
  });
});

describe("merger-solicitation predicate (C12.6)", () => {
  const base = {
    runwayBand: "desperate" as const,
    monthlyBurn: 2_000_000,
    totalObligations: 50_000_000, // 25 months of burn — over the bar
    anyRescueAffordable: false,
  };

  it("holds when runway desperate AND obligations > 24 months burn AND no affordable rescue", () => {
    expect(shouldOfferMergerSolicitation(base)).toBe(true);
  });

  it("fails when obligations are exactly 24 months of burn (strictly-greater boundary)", () => {
    expect(shouldOfferMergerSolicitation({ ...base, totalObligations: 48_000_000 })).toBe(false);
  });

  it("fails one yen over the boundary", () => {
    expect(shouldOfferMergerSolicitation({ ...base, totalObligations: 48_000_001 })).toBe(true);
  });

  it("fails when any rescue path is affordable", () => {
    expect(shouldOfferMergerSolicitation({ ...base, anyRescueAffordable: true })).toBe(false);
  });

  it("fails at merely-critical runway", () => {
    expect(shouldOfferMergerSolicitation({ ...base, runwayBand: "critical" })).toBe(false);
  });
});
