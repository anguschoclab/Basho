/**
 * heyaUI.test.ts
 *
 * Tests for heyaUI presenter functions.
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { projectHeya } from "@/presenters/projections/heyaUI";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { Staff } from "@/engine/types/staff";
import type { Oyakata } from "@/engine/types/oyakata";

// Local type definition for Style (matches usage in queries.ts)
type Style = "oshi" | "yotsu" | "hybrid";

// Mock only the three query fns this suite controls — keep the real
// implementations for everything else (getHeya et al. are reached through
// FinanceCalculator now that projectHeya computes a real monthly burn).
vi.mock("@/engine/core/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/engine/core/queries")>();
  return {
    ...actual,
    getOyakataForHeya: vi.fn(),
    getHeyaStaff: vi.fn(),
    getHeyaStyleBias: vi.fn(),
  };
});

import { getOyakataForHeya, getHeyaStaff, getHeyaStyleBias } from "@/engine/core/queries";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

const mockGetOyakataForHeya = getOyakataForHeya as Mock;
const mockGetHeyaStaff = getHeyaStaff as Mock;
const mockGetHeyaStyleBias = getHeyaStyleBias as Mock;

/** Wire the three controlled query mocks in one call. */
function setupMocks(opts: { oyakata?: Oyakata; staff?: Staff[]; styleBias?: Style } = {}): void {
  mockGetOyakataForHeya.mockReturnValue(opts.oyakata);
  mockGetHeyaStaff.mockReturnValue(opts.staff ?? []);
  mockGetHeyaStyleBias.mockReturnValue((opts.styleBias ?? "neutral"));
}

describe("heyaUI - projectHeya", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Basic Property Mapping", () => {
    it("should map id, name, isPlayerOwned correctly", () => {
      const heya = createHeyaFixture("h1", {
        id: "h1",
        name: "Test Heya",
      });
      const world = createWorldFixture({ playerHeyaId: "h1" });

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.id).toBe("h1");
      expect(result.name).toBe("Test Heya");
      expect(result.isPlayerOwned).toBe(true);
    });

    it("should map prestige, funds, location, ichimon with defaults", () => {
      const heya = createHeyaFixture("h1", {
        prestige: 65,
        funds: 1_000_000,
        location: "Osaka",
        ichimon: "Nishonoseki",
      });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.prestige).toBe(65);
      expect(result.funds).toBe(1_000_000);
      expect(result.location).toBe("Osaka");
      expect(result.ichimon).toBe("Nishonoseki");
    });

    it("should handle undefined optional fields with defaults", () => {
      const heya = createHeyaFixture("h1", {
        location: undefined,
        ichimon: undefined,
      });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.location).toBe("Tokyo");
      expect(result.ichimon).toBe("Independent");
    });

    it("should default isPlayerOwned to false when not set", () => {
      const heya = createHeyaFixture("h1", {});
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.isPlayerOwned).toBe(false);
    });
  });

  describe("Oyakata Resolution", () => {
    it("should resolve oyakataName when oyakata exists", () => {
      const heya = createHeyaFixture("h1", { oyakataId: "oyakata-1" });
      const world = createWorldFixture();

      const mockOyakata: Oyakata = {
        id: "oyakata-1",
        heyaId: "h1",
        name: "Test Oyakata",
        shikona: "TestShikona",
        age: 50,
        archetype: "traditionalist",
        traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    mood: "content",
    quirks: ["old_school_stickler"],
    rivalrySensitivity: 0.5,
        yearsInCharge: 10,
      };

      setupMocks({ oyakata: mockOyakata });

      const result = projectHeya(heya, world);

      expect(result.oyakataName).toBe("TestShikona");
      expect(result.oyakataId).toBe("oyakata-1");
    });

    it("should default to Vacant when oyakata not found", () => {
      const heya = createHeyaFixture("h1", { oyakataId: "oyakata-1" });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.oyakataName).toBe("Vacant");
      expect(result.oyakataId).toBe("oyakata-1");
    });
  });

  describe("Staff Mapping", () => {
    it("should map staff to UIStaffEntry with id, name, role", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      const mockStaff: Staff[] = [
        {
          id: "staff-1",
          heyaId: "h1",
          name: "Coach A",
          role: "technique_coach",
          age: 40,
          careerPhase: "established",
          reputationBand: "respected",
          loyaltyBand: "stable",
          competenceBands: { primary: "strong" },
          fatigue: 10,
          morale: 80,
          scandalExposure: 0,
          yearsAtBeya: 5,
          priorAffiliations: [],
          successorEligible: false,
        },
      ];

      setupMocks({ staff: mockStaff });

      const result = projectHeya(heya, world);

      expect(result.staff).toHaveLength(1);
      expect(result.staff[0].id).toBe("staff-1");
      expect(result.staff[0].name).toBe("Coach A");
      expect(result.staff[0].role).toBe("technique_coach");
    });

    it("should use specialty field when present", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      // `specialty` no longer exists on Staff, but the presenter still
      // defends legacy saves that carry it — probe that path honestly.
      const legacyStaff = malformedInput<Staff>(
        {
          id: "staff-1",
          heyaId: "h1",
          name: "Coach A",
          role: "technique_coach",
          age: 40,
          careerPhase: "established",
          reputationBand: "respected",
          loyaltyBand: "stable",
          competenceBands: { primary: "strong" },
          fatigue: 10,
          morale: 80,
          scandalExposure: 0,
          yearsAtBeya: 5,
          priorAffiliations: [],
          successorEligible: false,
          specialty: "Throwing",
        },
        "legacy save staff carrying the removed specialty field"
      );
      const mockStaff: Staff[] = [legacyStaff];

      setupMocks({ staff: mockStaff });

      const result = projectHeya(heya, world);

      expect(result.staff[0].specialty).toBe("Throwing");
    });

    it("should default to General when specialty absent", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      const mockStaff: Staff[] = [
        {
          id: "staff-1",
          heyaId: "h1",
          name: "Coach A",
          role: "technique_coach",
          age: 40,
          careerPhase: "established",
          reputationBand: "respected",
          loyaltyBand: "stable",
          competenceBands: { primary: "strong" },
          fatigue: 10,
          morale: 80,
          scandalExposure: 0,
          yearsAtBeya: 5,
          priorAffiliations: [],
          successorEligible: false,
        },
      ];

      setupMocks({ staff: mockStaff });

      const result = projectHeya(heya, world);

      expect(result.staff[0].specialty).toBe("General");
    });

    it("should return empty array when no staff", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.staff).toHaveLength(0);
    });
  });

  describe("Roster Mapping", () => {
    it("should map rikishiIds to UIRosterEntry", () => {
      const rikishi1 = createRikishiFixture("r1", { shikona: "Rikishi A", heyaId: "h1" });
      const rikishi2 = createRikishiFixture("r2", { shikona: "Rikishi B", heyaId: "h1" });

      const heya = createHeyaFixture("h1", { rikishiIds: ["r1", "r2"] });
      const world = createWorldFixture({
        rikishi: new Map([
          ["r1", rikishi1],
          ["r2", rikishi2],
        ]),
      });

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.roster).toHaveLength(2);
      expect(result.roster[0].shikona).toBe("Rikishi A");
      expect(result.roster[1].shikona).toBe("Rikishi B");
      expect(result.rosterSize).toBe(2);
    });

    it("should handle dangling references (rikishi not in world)", () => {
      const rikishi1 = createRikishiFixture("r1", { shikona: "Rikishi A", heyaId: "h1" });

      const heya = createHeyaFixture("h1", { rikishiIds: ["r1", "r2"] }); // r2 doesn't exist
      const world = createWorldFixture({
        rikishi: new Map([["r1", rikishi1]]),
      });

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.roster).toHaveLength(1); // Only r1
      expect(result.rosterSize).toBe(1);
    });

    it("should return empty array when no rikishiIds", () => {
      const heya = createHeyaFixture("h1", { rikishiIds: [] });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.roster).toHaveLength(0);
      expect(result.rosterSize).toBe(0);
    });

    it("should handle undefined rikishiIds", () => {
      const heya = createHeyaFixture("h1", { rikishiIds: undefined });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.roster).toHaveLength(0);
      expect(result.rosterSize).toBe(0);
    });
  });

  describe("Prestige Band Calculation", () => {
    it("should return Emerging for prestige < 20", () => {
      const heya = createHeyaFixture("h1", { prestige: 15 });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.prestigeBand).toBe("Emerging");
    });

    it("should return Respected for prestige < 50", () => {
      const heya = createHeyaFixture("h1", { prestige: 35 });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.prestigeBand).toBe("Respected");
    });

    it("should return Elite for prestige < 80", () => {
      const heya = createHeyaFixture("h1", { prestige: 65 });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.prestigeBand).toBe("Elite");
    });

    it("should return Legendary for prestige >= 80", () => {
      const heya = createHeyaFixture("h1", { prestige: 85 });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.prestigeBand).toBe("Legendary");
    });

    it("should return Legendary for prestige exactly 80", () => {
      const heya = createHeyaFixture("h1", { prestige: 80 });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.prestigeBand).toBe("Legendary");
    });
  });

  describe("Style Bias Integration", () => {
    it("should call getHeyaStyleBias and return result", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      setupMocks({ styleBias: "oshi" as Style });

      const result = projectHeya(heya, world);

      expect(result.styleBias).toBe("oshi");
      expect(getHeyaStyleBias).toHaveBeenCalledWith(world, "h1");
    });

    it("should return neutral when style bias is neutral", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.styleBias).toBe("neutral");
    });
  });

  describe("Hardcoded Values", () => {
    it("should project monthlyExpense from the heya's real computed burn", () => {
      // monthlyExpense was a fabricated 0 — it now projects the stable's
      // actual weekly burn x4 (V18-S8-1; see v18Projections pins).
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);
      const expected = Math.round(calculateHeyaWeeklyFinances(heya, world).totalBurn * 4);

      expect(result.monthlyExpense).toBe(expected);
    });

    it("should expose the honest roster size with no legal limit", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.rosterSize).toBe(result.roster.length);
      expect("rosterLimit" in result).toBe(false);
    });

    it("should set achievements.yushoCount to 0", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.achievements.yushoCount).toBe(0);
    });

    it("should set achievements.specialPrizeCount to 0", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.achievements.specialPrizeCount).toBe(0);
    });

    it("should set rivalStableIds to empty array", () => {
      const heya = createHeyaFixture("h1");
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.rivalStableIds).toEqual([]);
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty rikishiIds array", () => {
      const heya = createHeyaFixture("h1", { rikishiIds: [] });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.roster).toHaveLength(0);
      expect(result.rosterSize).toBe(0);
    });

    it("should handle empty staffIds array", () => {
      const heya = createHeyaFixture("h1", { staffIds: [] });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.staff).toHaveLength(0);
    });

    it("should handle missing optional heya fields", () => {
      const heya = createHeyaFixture("h1", {
        location: undefined,
        ichimon: undefined,
        prestige: undefined,
        funds: undefined,
      });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.location).toBe("Tokyo");
      expect(result.ichimon).toBe("Independent");
      expect(result.prestige).toBeUndefined(); // undefined passes through
      expect(result.funds).toBe(0); // undefined defaults to 0 in projection
    });

    it("should handle funds defaulting to 0 when not set", () => {
      const heya = createHeyaFixture("h1", { funds: undefined });
      const world = createWorldFixture();

      setupMocks();

      const result = projectHeya(heya, world);

      expect(result.funds).toBe(0);
    });
  });
});
