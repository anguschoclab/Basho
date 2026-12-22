/**
 * Tests for HeyaBrandGenerator
 */

import { describe, it, expect } from "vitest";
import { generateHeyaBrandIdentities } from "@/engine/keshoMawashi/HeyaBrandGenerator";
import { createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import { assertDefined } from "@tests/helpers/assertions";

describe("HeyaBrandGenerator", () => {
  describe("generateHeyaBrandIdentities", () => {
    it("generates brand identity for each heya", () => {
      const world = createWorldFixture({ rng: new SeededRNG("test-seed") });
      const heya1 = createHeyaFixture("heya-1");
      const heya2 = createHeyaFixture("heya-2");
      const heya3 = createHeyaFixture("heya-3");

      world.heyas.set(heya1.id, heya1);
      world.heyas.set(heya2.id, heya2);
      world.heyas.set(heya3.id, heya3);

      const brands = generateHeyaBrandIdentities(world.rng!, world.heyas);

      expect(brands.size).toBe(3);
      // Check that each heya got a brandIdentityId assigned
      // Check that the brands exist in the map
      expect(brands.has(assertDefined(heya1.brandIdentityId))).toBe(true);
      expect(brands.has(assertDefined(heya2.brandIdentityId))).toBe(true);
      expect(brands.has(assertDefined(heya3.brandIdentityId))).toBe(true);
    });

    it("assigns valid colors to each brand", () => {
      const world = createWorldFixture({ rng: new SeededRNG("test-seed") });
      const heya = createHeyaFixture("heya-1");
      world.heyas.set(heya.id, heya);

      const brands = generateHeyaBrandIdentities(world.rng!, world.heyas);
      const brand = brands.get(assertDefined(heya.brandIdentityId))!;

      expect(brand.primaryColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(brand.secondaryColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(brand.accentColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    });

    it("assigns valid crest motifs to each brand", () => {
      const world = createWorldFixture({ rng: new SeededRNG("test-seed") });
      const heya = createHeyaFixture("heya-1");
      world.heyas.set(heya.id, heya);

      const brands = generateHeyaBrandIdentities(world.rng!, world.heyas);
      const brand = brands.get(assertDefined(heya.brandIdentityId))!;

      const validMotifs = [
        "dragon",
        "phoenix",
        "tiger",
        "mt_fuji",
        "waves",
        "sakura",
        "pine",
        "bamboo",
        "crane",
        "rising_sun",
        "lightning",
        "waterfall",
        "temple",
        "treasure_ship",
        "carp",
        "lotus",
        "thunder",
        "wind",
        "mountain",
        "ship",
        "whirlpool",
        "storm",
        "sunrise",
        "river",
      ];

      expect(validMotifs).toContain(brand.crestMotif);
    });

    it("assigns valid crest styles to each brand", () => {
      const world = createWorldFixture({ rng: new SeededRNG("test-seed") });
      const heya = createHeyaFixture("heya-1");
      world.heyas.set(heya.id, heya);

      const brands = generateHeyaBrandIdentities(world.rng!, world.heyas);
      const brand = brands.get(assertDefined(heya.brandIdentityId))!;

      expect(["circular", "shield", "diamond", "oval", "square"]).toContain(brand.crestStyle);
    });

    it("assigns tradition level between 0 and 1", () => {
      const world = createWorldFixture({ rng: new SeededRNG("test-seed") });
      const heya = createHeyaFixture("heya-1");
      world.heyas.set(heya.id, heya);

      const brands = generateHeyaBrandIdentities(world.rng!, world.heyas);
      const brand = brands.get(assertDefined(heya.brandIdentityId))!;

      expect(brand.traditionLevel).toBeGreaterThanOrEqual(0);
      expect(brand.traditionLevel).toBeLessThanOrEqual(1);
    });

    it("links brand to heya via heyaId", () => {
      const world = createWorldFixture({ rng: new SeededRNG("test-seed") });
      const heya = createHeyaFixture("heya-1");
      world.heyas.set(heya.id, heya);

      const brands = generateHeyaBrandIdentities(world.rng!, world.heyas);
      const brand = brands.get(assertDefined(heya.brandIdentityId))!;

      expect(brand.heyaId).toBe(heya.id);
    });

    it("sets correct creation metadata", () => {
      const world = createWorldFixture({ rng: new SeededRNG("test-seed") });
      const heya = createHeyaFixture("heya-1");
      world.heyas.set(heya.id, heya);

      const brands = generateHeyaBrandIdentities(world.rng!, world.heyas);
      const brand = brands.get(assertDefined(heya.brandIdentityId))!;

      expect(brand.createdAt.year).toBe(world.year);
      expect(typeof brand.createdAt.basho).toBe("string");
    });

    it("generates deterministic brands for same seed", () => {
      const world1 = createWorldFixture({ seed: "test-seed-123", rng: new SeededRNG("test-seed-123") });
      const world2 = createWorldFixture({ seed: "test-seed-123", rng: new SeededRNG("test-seed-123") });
      const heya = createHeyaFixture("heya-1");

      world1.heyas.set(heya.id, heya);
      world2.heyas.set(heya.id, heya);

      const brands1 = generateHeyaBrandIdentities(world1.rng!, world1.heyas);
      const brands2 = generateHeyaBrandIdentities(world2.rng!, world2.heyas);

      const brand1 = brands1.get(assertDefined(heya.brandIdentityId))!;
      const brand2 = brands2.get(assertDefined(heya.brandIdentityId))!;

      expect(brand1.primaryColor).toBe(brand2.primaryColor);
      expect(brand1.secondaryColor).toBe(brand2.secondaryColor);
      expect(brand1.crestMotif).toBe(brand2.crestMotif);
    });
  });
});
