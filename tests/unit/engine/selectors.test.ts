import { describe, it, expect } from "vitest";
import {
  getActiveRikishi,
  getEligibleOpponents,
  getAvailableStables,
  getStableFinances,
} from "@/engine/core/selectors";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";

describe("Selectors", () => {
  describe("getActiveRikishi", () => {
    it("should return only active rikishi and memoize result", () => {
      const world = createWorldFixture();

      const r1 = createRikishiFixture("r1");
      const r2 = createRikishiFixture("r2", { isRetired: true });
      const r3 = createRikishiFixture("r3");

      world.rikishi.set("r1", r1);
      world.rikishi.set("r2", r2 as Rikishi); // Retired, not active
      world.rikishi.set("r3", r3);

      const active1 = getActiveRikishi(world);
      expect(active1.length).toBe(2);
      expect(typeof active1.find((r) => r.id === "r1")).toBe("object");
      expect(active1.find((r) => r.id === "r2")).toBeUndefined();

      const active2 = getActiveRikishi(world);
      expect(active1).toBe(active2); // Should return cached reference

      world.dayIndexGlobal = 1; // Invalidate cache
      const active3 = getActiveRikishi(world);
      expect(active3).not.toBe(active1); // Should return new reference
    });
  });

  describe("getEligibleOpponents", () => {
    it("should exclude injured, retired, and same-stable rikishi", () => {
      const world = createWorldFixture();

      const me = createRikishiFixture("me", { heyaId: "heya1" });
      const sameHeya = createRikishiFixture("sameHeya", { heyaId: "heya1" });
      const injured = createRikishiFixture("injured", { heyaId: "heya2", injured: true });
      const eligible = createRikishiFixture("eligible", { heyaId: "heya2" });

      world.rikishi.set("me", me);
      world.rikishi.set("sameHeya", sameHeya);
      world.rikishi.set("injured", injured);
      world.rikishi.set("eligible", eligible);

      const opponents = getEligibleOpponents(world, "me");

      expect(opponents.length).toBe(1);
      expect(opponents[0].id).toBe("eligible");
    });
  });
});
