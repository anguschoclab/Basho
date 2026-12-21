import { describe, it, expect, vi } from "vitest";
import { phase01_week_health } from "@/engine/tick/phases/phase01_week_health";
import { applyImpact } from "@/engine/core/ImpactResolver";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { WorldState, ActiveModifiers } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { RECOVERY_MULTIPLIER_DOUBLE_WEEK_THRESHOLD } from "@/constants/engine/condition";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { SeededRNG } from "@/engine/core/rng";
import { scriptedRng } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { Heya } from "@/engine/types/heya";

describe("phase01_week_health", () => {
  describe("recoveryMultiplier wiring", () => {
    function makeActiveModifiers(recoveryMultiplier: number): ActiveModifiers {
      return {
        facilityGrowthMult: 1.0,
        nutritionMult: 1.0,
        degeikoMult: 1.0,
        styleDriftMults: {
          power: 1.0,
          speed: 1.0,
          technique: 1.0,
          balance: 1.0,
          stamina: 1.0,
          mental: 1.0,
        },
        recoveryMultiplier,
        financialPenalty: false,
        moraleBoost: false,
      };
    }

    function makeHeya(id: string): Heya {
      return makeMockHeya(id, {
        name: `${id} name`,
        oyakataId: `oy-${id}`,
        funds: 1000,
        reputation: 50,
        facilities: { training: 50, recovery: 50, nutrition: 50 },
      });
    }

    function makeInjuredRikishi(id: string, heyaId: string, weeksRemaining: number): Rikishi {
      return MockFactory.createRikishi(id, {
        heyaId,
        birthYear: 2000,
        injured: true,
        injuryWeeksRemaining: weeksRemaining,
        injuryStatus: {
          type: "strain",
          severity: "moderate",
          weeksRemaining,
          weeksToHeal: weeksRemaining,
        },
      });
    }

    function buildWorldWithInjuredRikishi(
      recoveryMultiplier: number,
      weeksRemaining: number
    ): WorldState {
      const r = makeInjuredRikishi("r1", "heya-1", weeksRemaining);

      const rikishiMap = new Map<string, Rikishi>();
      rikishiMap.set("r1", r);

      const heyasMap = new Map<string, Heya>();
      heyasMap.set("heya-1", { ...makeHeya("heya-1"), staffIds: ["doc-1"] });

      const w = MockFactory.createWorld({
        playerHeyaId: "heya-1",
        rikishi: rikishiMap,
        heyas: heyasMap,
        // Staffed medical post keeps staffBonuses.medical at baseline —
        // vacant posts now apply the P2 recovery penalty.
        staff: new Map([
          ["doc-1", MockFactory.createStaff("doc-1", { role: "medical_staff", heyaId: "heya-1" })],
        ]),
        activeRikishiIds: new Set(["r1"]),
        year: 2026,
        week: 1,
        cyclePhase: "interim",
      });

      w.transientContext = { activeModifiers: makeActiveModifiers(recoveryMultiplier) };
      return w;
    }

    it("uses recoveryMultiplier from activeModifiers for recovery speed", () => {
      // With recoveryMultiplier = 1.0 (and staff medical default ~1.0),
      // recovery should reduce by 1 week (single week reduction)
      const w = buildWorldWithInjuredRikishi(1.0, 4);
      const impact = phase01_week_health(w);
      const updated = applyImpact(w, impact);

      const r = updated.rikishi.get("r1")!;
      expect(r.injuryWeeksRemaining).toBe(3); // 4 - 1 = 3
    });

    it("high recoveryMultiplier triggers double-week reduction", () => {
      // With recoveryMultiplier >= RECOVERY_MULTIPLIER_DOUBLE_WEEK_THRESHOLD (1.2),
      // combined with staff medical (~1.0), the effective mult should trigger double reduction.
      // We need effectiveRecoveryMult >= 1.2, so set recoveryMultiplier to 1.2
      // (staff medical defaults to 1.0 with no medical staff)
      const w = buildWorldWithInjuredRikishi(RECOVERY_MULTIPLIER_DOUBLE_WEEK_THRESHOLD, 4);
      const impact = phase01_week_health(w);
      const updated = applyImpact(w, impact);

      const r = updated.rikishi.get("r1")!;
      expect(r.injuryWeeksRemaining).toBe(2); // 4 - 2 = 3 (double reduction)
    });

    it("falls back to default when activeModifiers is not set", () => {
      const r = makeInjuredRikishi("r1", "heya-1", 4);
      const rikishiMap = new Map<string, Rikishi>();
      rikishiMap.set("r1", r);

      const heyasMap = new Map<string, Heya>();
      heyasMap.set("heya-1", makeHeya("heya-1"));

      const w = MockFactory.createWorld({
        playerHeyaId: "heya-1",
        rikishi: rikishiMap,
        heyas: heyasMap,
        activeRikishiIds: new Set(["r1"]),
        year: 2026,
        week: 1,
        cyclePhase: "interim",
      });

      // No transientContext.activeModifiers
      const impact = phase01_week_health(w);
      const updated = applyImpact(w, impact);

      const rUpdated = updated.rikishi.get("r1")!;
      expect(rUpdated.injuryWeeksRemaining).toBe(3); // Default: single week reduction
    });
  });

  describe("processInjuryRoll wiring", () => {
    function buildWorld(
      rikishi: Rikishi,
      cyclePhase: WorldState["cyclePhase"] = "interim"
    ): WorldState {
      const rikishiMap = new Map<string, Rikishi>();
      rikishiMap.set(rikishi.id, rikishi);

      const heyasMap = new Map<string, Heya>();
      heyasMap.set(rikishi.heyaId, makeMockHeya(rikishi.heyaId, {
        facilities: { training: 50, recovery: 50, nutrition: 50 },
      }));

      const w = MockFactory.createWorld({
        playerHeyaId: rikishi.heyaId,
        rikishi: rikishiMap,
        heyas: heyasMap,
        activeRikishiIds: new Set([rikishi.id]),
        year: 2026,
        week: 1,
        cyclePhase,
      });
      return w;
    }

    it("applies new injury to uninjured rikishi when roll is successful (interim)", () => {
      const rikishi = MockFactory.createRikishi("r1", {
        heyaId: "heya-1",
        injured: false,
        fatigue: 100,
        durability: 50,
      });

      const world = buildWorld(rikishi);

      vi.spyOn(RNGRegistry, "getSystemRNG").mockReturnValue(
        scriptedRng([0.0, 0.5, 0.5, 0.5])
      );

      const impact = phase01_week_health(world);
      const updated = applyImpact(world, impact);

      const rUpdated = updated.rikishi.get("r1")!;
      expect(rUpdated.injured).toBe(true);
      expect(rUpdated.injuryWeeksRemaining).toBeGreaterThan(0);
      expect(rUpdated.currentInjury?.id).toBe("IJ-scripted-1");

      vi.restoreAllMocks();
    });

    it("does not apply new injury when roll fails (interim)", () => {
      const rikishi = MockFactory.createRikishi("r1", {
        heyaId: "heya-1",
        injured: false,
        fatigue: 0,
      });

      const world = buildWorld(rikishi);

      vi.spyOn(RNGRegistry, "getSystemRNG").mockReturnValue(
        scriptedRng([0.99]) // fails chance check
      );

      const impact = phase01_week_health(world);
      const updated = applyImpact(world, impact);

      const rUpdated = updated.rikishi.get("r1")!;
      expect(rUpdated.injured).toBe(false);
      expect(rUpdated.currentInjury).toBeUndefined();

      vi.restoreAllMocks();
    });

    it("does not roll for injury during active_basho", () => {
      const rikishi = MockFactory.createRikishi("r1", {
        heyaId: "heya-1",
        injured: false,
        fatigue: 100,
      });

      const world = buildWorld(rikishi, "active_basho");

      const getSystemRNGSpy = vi.spyOn(RNGRegistry, "getSystemRNG");

      const impact = phase01_week_health(world);
      const updated = applyImpact(world, impact);

      const rUpdated = updated.rikishi.get("r1")!;
      expect(rUpdated.injured).toBe(false);
      expect(rUpdated.currentInjury).toBeUndefined();

      // Should not even get the RNG since it skips the roll
      expect(getSystemRNGSpy).not.toHaveBeenCalled();

      vi.restoreAllMocks();
    });
  });
});

describe("phase01_week_health — injury event severity threading", () => {
  function buildInjuryWorld(): WorldState {
    const rikishi = MockFactory.createRikishi("r1", {
      heyaId: "heya-1",
      injured: false,
      fatigue: 100,
      durability: 50,
    });
    return MockFactory.createWorld({
      playerHeyaId: "heya-1",
      rikishi: new Map([[rikishi.id, rikishi]]),
      heyas: new Map([
        ["heya-1", makeMockHeya("heya-1", { facilities: { training: 50, recovery: 50, nutrition: 50 } })],
      ]),
      activeRikishiIds: new Set([rikishi.id]),
      year: 2026,
      week: 1,
      cyclePhase: "interim",
    });
  }

  // sevRoll thresholds: <0.72 minor, <0.95 moderate, else serious.
  const cases: Array<{ sevRoll: number; expected: string }> = [
    { sevRoll: 0.5, expected: "minor" },
    { sevRoll: 0.8, expected: "moderate" },
    { sevRoll: 0.99, expected: "serious" },
  ];

  for (const c of cases) {
    it(`weekly injury roll logs exact severity in event data (${c.expected})`, () => {
      const world = buildInjuryWorld();
      vi.spyOn(RNGRegistry, "getSystemRNG").mockReturnValue(scriptedRng([0.0, c.sevRoll, 0.5, 0.5, 0.5, 0.5]));

      const impact = phase01_week_health(world);
      const injuryEvent = impact.events?.find(
        (e) => e.type === "LIFECYCLE_EVENT" && e.data?.status === "injury"
      );
      expect(injuryEvent!.data?.severity).toBe(c.expected);

      vi.restoreAllMocks();
    });
  }
});
