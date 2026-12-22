import { describe, it, expect, vi } from "vitest";
import {
  calculateWeeklyInjuryChance,
  rollWeeklyInjury,
  onBoutResolvedInjury,
  clearInjury,
  toInjuryEvent,
} from "@/engine/health/InjuryService";
import { SIMULATION_CONFIG } from "@/engine/core/SimulationConfig";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { rngFromSeed, SeededRNG } from "@/engine/core/rng";
import { createRikishiFixture, createWorldFixture, mockBoutResult, scriptedRng } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import type { MatchSchedule, BoutResult } from "@/engine/types/basho";

// Mock config if needed or just use default.
describe("InjuryService", () => {
  describe("calculateWeeklyInjuryChance", () => {
    it("returns base chance when fatigue is 0 and durability is 60", () => {
      const rikishi = createRikishiFixture("r1", { durability: 60 });
      const chance = calculateWeeklyInjuryChance(rikishi, 0);
      expect(chance).toBeCloseTo(SIMULATION_CONFIG.injuries.weeklyBaseChance * 0.75, 5); // 1.35 - 60/100 = 0.75
    });

    it("increases chance with high fatigue", () => {
      const rikishi = createRikishiFixture("r1", { durability: 60 });
      const chance = calculateWeeklyInjuryChance(rikishi, 100);
      // fatigueMult = 1 + 100/200 = 1.5
      expect(chance).toBeCloseTo(SIMULATION_CONFIG.injuries.weeklyBaseChance * 1.5 * 0.75, 5);
    });

    it("clamps fatigue at 100", () => {
      const rikishi = createRikishiFixture("r1", { durability: 60 });
      const chance1 = calculateWeeklyInjuryChance(rikishi, 100);
      const chance2 = calculateWeeklyInjuryChance(rikishi, 150);
      expect(chance1).toEqual(chance2);
    });

    it("clamps durability multiplier between 0.6 and 1.35", () => {
      const rikishiHighDur = createRikishiFixture("r1", { durability: 100 }); // 1.35 - 1.0 = 0.35, clamped to 0.6
      const chanceHigh = calculateWeeklyInjuryChance(rikishiHighDur, 0);
      expect(chanceHigh).toBeCloseTo(SIMULATION_CONFIG.injuries.weeklyBaseChance * 0.6, 5);

      const rikishiLowDur = createRikishiFixture("r2", { durability: -50 }); // 1.35 - (-0.5) = 1.85, clamped to 1.35
      const chanceLow = calculateWeeklyInjuryChance(rikishiLowDur, 0);
      expect(chanceLow).toBeCloseTo(SIMULATION_CONFIG.injuries.weeklyBaseChance * 1.35, 5);
    });
  });

  describe("rollWeeklyInjury", () => {
    it("returns null if rng rolls higher than chance", () => {
      const rng = { next: () => 0.99 } as SeededRNG;
      const rikishi = createRikishiFixture("r1");
      const result = rollWeeklyInjury({ rng, rikishi, fatigue: 0 });
      expect(result).toBeNull();
    });

    it("returns an injury if rng rolls lower than chance", () => {
      const rng = scriptedRng([0.0001, 0.5, 0.5, 0.5, 0.5]);

      const rikishi = createRikishiFixture("r1");
      const result = rollWeeklyInjury({ rng, rikishi, fatigue: 100 });
      expect(result).not.toBeNull();
      expect(result?.severity).toBe("minor");
    });

    it("returns serious injury correctly", () => {
      const rng = scriptedRng([0.0001, 0.96, 0.5, 0.5, 0.9]);

      const rikishi = createRikishiFixture("r1");
      const result = rollWeeklyInjury({ rng, rikishi, fatigue: 100 });
      expect(result).not.toBeNull();
      expect(result?.severity).toBe("serious");
      expect(result?.type).toBe("fracture");
      expect(result?.weeksOut).toBeGreaterThanOrEqual(1);
    });
  });

  // tickWeekInjury / tickWeekRecovery removed — dead world-level duplicates;
  // phase01_week_health drives rollWeeklyInjury + tickRikishiRecovery directly.

  describe("onBoutResolvedInjury", () => {
    it("returns empty impact if no result", () => {
      const world = createWorldFixture();
      const impact = onBoutResolvedInjury(world, {
        match: {} as MatchSchedule,
        result: null,
        east: null,
        west: null,
      });
      expect(impact.entities?.rikishiUpdates?.size).toBeUndefined();
    });

    it("returns empty impact if loser is already injured", () => {
      const world = createWorldFixture();
      const east = createRikishiFixture("e1", { injured: true });
      const west = createRikishiFixture("w1", { injured: false });
      const result = mockBoutResult({ winner: "west", kimarite: "yorikiri" });

      const impact = onBoutResolvedInjury(world, {
        match: {} as MatchSchedule,
        result,
        east,
        west,
      });
      expect(impact.entities?.rikishiUpdates?.size).toBeUndefined();
    });

    it("applies bout injury based on violent kimarite", () => {
      const world = createWorldFixture();
      const east = createRikishiFixture("e1", { injured: false });
      const west = createRikishiFixture("w1", { injured: false });
      const result = mockBoutResult({ winner: "west", kimarite: "uwatenage" }); // violent

      vi.spyOn(RNGRegistry, "getSystemRNG").mockReturnValue(scriptedRng([0.01, 0.5, 0.5]));

      const impact = onBoutResolvedInjury(world, {
        match: {} as MatchSchedule,
        result,
        east,
        west,
      });
      const updates = impact.entities?.rikishiUpdates?.get("e1");
      expect(updates?.injured).toBe(true);
      expect(updates?.injuryWeeksRemaining).toBeGreaterThanOrEqual(1);

      vi.restoreAllMocks();
    });
  });

  describe("clearInjury", () => {
    it("creates impact to clear injury", () => {
      const impact = clearInjury("r1");
      const updates = impact.entities?.rikishiUpdates?.get("r1");
      expect(updates?.injured).toBe(false);
      expect(updates?.injuryWeeksRemaining).toBe(0);
    });
  });

  describe("toInjuryEvent", () => {
    it("returns null if not injured or no currentInjury", () => {
      const r1 = createRikishiFixture("r1", { injured: false });
      const r2 = createRikishiFixture("r2", { injured: true });
      expect(toInjuryEvent(r1)).toBeNull();
      expect(toInjuryEvent(r2)).toBeNull();
    });

    it("returns formatted event when injured", () => {
      const rikishi = createRikishiFixture("r1", {
        injured: true,
        currentInjury: {
          id: "ij-1",
          severity: "moderate",
          area: "knee",
          type: "strain",
          weeksOut: 3,
          weekOccurred: 5,
        },
      });

      const event = toInjuryEvent(rikishi);
      expect(event).toEqual({
        type: "INJURY",
        rikishiId: "r1",
        severity: "moderate",
        weeksOut: 3,
      });
    });
  });
});
