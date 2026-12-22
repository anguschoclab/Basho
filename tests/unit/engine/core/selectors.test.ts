import { describe, it, expect } from "vitest";
import {
  getActiveRikishi,
  getEligibleOpponents,
  getAvailableStables,
  getStableFinances,
  selectInjuredRikishi,
} from "@/engine/core/selectors";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";

describe("selectors", () => {
  describe("getActiveRikishi", () => {
    it("should return empty array if no active rikishi", () => {
      const world = createWorldFixture();
      world.rikishi.clear();
      world.activeRikishiIds.clear();
      expect(getActiveRikishi(world)).toEqual([]);
    });

    it("should return active rikishi from world", () => {
      const r1 = createRikishiFixture("r1", { isRetired: false });
      const r2 = createRikishiFixture("r2", { isRetired: true });
      const world = createWorldFixture({
        rikishi: new Map([
          ["r1", r1],
          ["r2", r2],
        ]),
      });
      // The utils handles activeRikishiIds sync

      const result = getActiveRikishi(world);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("r1");
    });

    it("should return memoized result if dayIndexGlobal unchanged", () => {
      const r1 = createRikishiFixture("r1", { isRetired: false });
      const world = createWorldFixture({
        rikishi: new Map([["r1", r1]]),
        dayIndexGlobal: 0,
      });

      const result1 = getActiveRikishi(world);

      // Mutate internal state directly to bypass set wrapper to test memoization
      const r2 = createRikishiFixture("r2", { isRetired: false });
      world.activeRikishiIds.add("r2");
      world.rikishi.set("r2", r2);

      // Because dayIndexGlobal hasn't changed, memoization should return the first array reference
      const result2 = getActiveRikishi(world);
      expect(result2).toBe(result1);
      expect(result2).toHaveLength(1);

      // Change tick
      world.dayIndexGlobal = 1;
      const result3 = getActiveRikishi(world);
      expect(result3).not.toBe(result1);
      expect(result3).toHaveLength(2);
    });
  });

  describe("getEligibleOpponents", () => {
    it("should exclude self, injured, and same-heya rikishi", () => {
      const me = createRikishiFixture("me", { heyaId: "h1" });
      const oppEligible = createRikishiFixture("opp1", { heyaId: "h2", injured: false });
      const oppSameHeya = createRikishiFixture("opp2", { heyaId: "h1", injured: false });
      const oppInjured = createRikishiFixture("opp3", { heyaId: "h2", injured: true });

      const world = createWorldFixture({
        rikishi: new Map([
          ["me", me],
          ["opp1", oppEligible],
          ["opp2", oppSameHeya],
          ["opp3", oppInjured],
        ]),
      });

      const result = getEligibleOpponents(world, "me");
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("opp1");
    });

    it("should return empty if target rikishi not found", () => {
      const world = createWorldFixture();
      expect(getEligibleOpponents(world, "ghost")).toEqual([]);
    });
  });

  describe("getAvailableStables", () => {
    it("should return all stables and memoize", () => {
      const h1 = createHeyaFixture("h1");
      const h2 = createHeyaFixture("h2");
      const world = createWorldFixture({
        heyas: new Map([
          ["h1", h1],
          ["h2", h2],
        ]),
        dayIndexGlobal: 0,
      });

      const result1 = getAvailableStables(world);
      expect(result1).toHaveLength(2);

      world.heyas.set("h3", createHeyaFixture("h3"));

      // Still returns 2 due to memoization
      const result2 = getAvailableStables(world);
      expect(result2).toBe(result1);

      // Change tick
      world.dayIndexGlobal = 1;
      expect(getAvailableStables(world)).toHaveLength(3);
    });
  });

  describe("getStableFinances", () => {
    it("should return stable funds", () => {
      const world = createWorldFixture({
        heyas: new Map([["h1", createHeyaFixture("h1", { funds: 12345 })]]),
      });
      expect(getStableFinances(world, "h1")).toBe(12345);
    });

    it("should return 0 if stable not found", () => {
      expect(getStableFinances(createWorldFixture(), "nope")).toBe(0);
    });
  });

  describe("selectInjuredRikishi", () => {
    it("should return an empty array if there are no rikishi", () => {
      const world = createWorldFixture({ rikishi: new Map() });
      expect(selectInjuredRikishi(world)).toEqual([]);
    });

    it("should return an empty array if world.rikishi is missing", () => {
      const world = createWorldFixture({ rikishi: undefined });
      expect(selectInjuredRikishi(world)).toEqual([]);
    });

    it("should include rikishi flagged via the flat injured field and exclude healthy ones", () => {
      const r1 = createRikishiFixture("r1", { injured: true });
      const r2 = createRikishiFixture("r2", { injured: false });

      const world = createWorldFixture({
        rikishi: new Map([
          ["r1", r1],
          ["r2", r2],
        ]),
      });

      const result = selectInjuredRikishi(world);
      expect(result).toEqual([r1]);
    });

    it("should include rikishi flagged via injury.isInjured even when injured is false", () => {
      const r1 = createRikishiFixture("r1", {
        injured: false,
        injury: {
          type: "sprain",
          severity: "minor",
          isInjured: true,
          weeksRemaining: 2,
        },
      });
      const r2 = createRikishiFixture("r2", {
        injured: false,
        injury: {
          type: "sprain",
          severity: "minor",
          isInjured: false,
          weeksRemaining: 0,
        },
      });

      const world = createWorldFixture({
        rikishi: new Map([
          ["r1", r1],
          ["r2", r2],
        ]),
      });

      const result = selectInjuredRikishi(world);
      expect(result).toEqual([r1]);
    });

    it("should memoize the result if the world object is the same", () => {
      const r1 = createRikishiFixture("r1", { injured: true });
      const world = createWorldFixture({ rikishi: new Map([["r1", r1]]) });

      const result1 = selectInjuredRikishi(world);
      const result2 = selectInjuredRikishi(world);

      expect(result1).toBe(result2);
    });
  });
});
