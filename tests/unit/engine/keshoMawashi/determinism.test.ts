/**
 * Determinism tests for kesho-mawashi system
 *
 * Verifies that the same seed produces identical results.
 */

import { describe, it, expect } from "vitest";
import { generateHeyaBrandIdentities } from "@/engine/keshoMawashi/HeyaBrandGenerator";
import { generateKeshoMawashi } from "@/engine/keshoMawashi/KeshoMawashiGenerator";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import { assertDefined } from "@tests/helpers/assertions";

describe("Kesho-Mawashi Determinism", () => {
  describe("HeyaBrandIdentity generation", () => {
    it("produces identical brand identities for same seed", () => {
      const world1 = createWorldFixture({ seed: "deterministic-test-123", rng: new SeededRNG("deterministic-test-123") });
      const world2 = createWorldFixture({ seed: "deterministic-test-123", rng: new SeededRNG("deterministic-test-123") });

      const heya1 = createHeyaFixture("heya-1");
      const heya2 = createHeyaFixture("heya-2");

      world1.heyas.set(heya1.id, heya1);
      world1.heyas.set(heya2.id, heya2);
      world2.heyas.set(heya1.id, heya1);
      world2.heyas.set(heya2.id, heya2);

      const brands1 = generateHeyaBrandIdentities(world1.rng!, world1.heyas);
      const brands2 = generateHeyaBrandIdentities(world2.rng!, world2.heyas);

      expect(brands1.size).toBe(brands2.size);

      for (const [id, brand1] of brands1) {
        const brand2 = brands2.get(id);
        expect(brand1.primaryColor).toBe(assertDefined(brand2).primaryColor);
        expect(brand1.secondaryColor).toBe(assertDefined(brand2).secondaryColor);
        expect(brand1.accentColor).toBe(assertDefined(brand2).accentColor);
        expect(brand1.crestMotif).toBe(assertDefined(brand2).crestMotif);
        expect(brand1.crestStyle).toBe(assertDefined(brand2).crestStyle);
        expect(brand1.traditionLevel).toBe(assertDefined(brand2).traditionLevel);
      }
    });

    it("produces different brand identities for different seeds", () => {
      const world1 = createWorldFixture({ seed: "seed-a", rng: new SeededRNG("seed-a") });
      const world2 = createWorldFixture({ seed: "seed-b", rng: new SeededRNG("seed-b") });

      const heya = createHeyaFixture("heya-1");

      world1.heyas.set(heya.id, heya);
      world2.heyas.set(heya.id, heya);

      const brands1 = generateHeyaBrandIdentities(world1.rng!, world1.heyas);
      const brands2 = generateHeyaBrandIdentities(world2.rng!, world2.heyas);

      const brand1 = Array.from(brands1.values())[0];
      const brand2 = Array.from(brands2.values())[0];

      // At least one property should differ (extremely unlikely to be identical)
      const identical =
        brand1.primaryColor === brand2.primaryColor &&
        brand1.secondaryColor === brand2.secondaryColor &&
        brand1.accentColor === brand2.accentColor &&
        brand1.crestMotif === brand2.crestMotif &&
        brand1.crestStyle === brand2.crestStyle;

      expect(identical).toBe(false);
    });
  });

  describe("KeshoMawashi generation", () => {
    it("produces identical kesho for same seed and rikishi ID", () => {
      const seed = "kesho-determinism-test";
      const world1 = createWorldFixture({ seed, rng: new SeededRNG(seed) });
      const world2 = createWorldFixture({ seed, rng: new SeededRNG(seed) });

      const heya = createHeyaFixture("heya-1");
      const rikishi = createRikishiFixture("rikishi-1", {
        heyaId: heya.id,
        nationality: "Japan",
      });

      world1.heyas.set(heya.id, heya);
      world1.rikishi.set(rikishi.id, rikishi);
      world2.heyas.set(heya.id, heya);
      world2.rikishi.set(rikishi.id, rikishi);

      // Generate brands first
      const brands1 = generateHeyaBrandIdentities(world1.rng!, world1.heyas);
      const brands2 = generateHeyaBrandIdentities(world2.rng!, world2.heyas);

      // Attach brands to worlds
      world1.heyaBrandIdentities = brands1;
      world2.heyaBrandIdentities = brands2;

      // Set brand identity ID on heya
      heya.brandIdentityId = Array.from(brands1.values())[0].id;

      const kesho1 = generateKeshoMawashi(world1, rikishi, "juryo");
      const kesho2 = generateKeshoMawashi(world2, rikishi, "juryo");

      expect(kesho1.primaryColor).toBe(kesho2.primaryColor);
      expect(kesho1.secondaryColor).toBe(kesho2.secondaryColor);
      expect(kesho1.accentColor).toBe(kesho2.accentColor);
      expect(kesho1.basePattern).toBe(kesho2.basePattern);
      expect(kesho1.origin).toBe(kesho2.origin);
      expect(kesho1.mainSymbol.type).toBe(kesho2.mainSymbol.type);
      expect(kesho1.mainSymbol.value).toBe(kesho2.mainSymbol.value);
      expect(kesho1.goldThreadDensity).toBe(kesho2.goldThreadDensity);
    });

    it("produces different kesho for different rikishi IDs with same seed", () => {
      const seed = "kesho-determinism-test";
      const world = createWorldFixture({ seed, rng: new SeededRNG(seed) });

      const heya = createHeyaFixture("heya-1");
      const rikishi1 = createRikishiFixture("rikishi-1", {
        heyaId: heya.id,
        nationality: "Japan",
      });
      const rikishi2 = createRikishiFixture("rikishi-2", {
        heyaId: heya.id,
        nationality: "Japan",
      });

      world.heyas.set(heya.id, heya);

      // Generate brands
      const brands = generateHeyaBrandIdentities(world.rng!, world.heyas);
      world.heyaBrandIdentities = brands;
      heya.brandIdentityId = Array.from(brands.values())[0].id;

      const kesho1 = generateKeshoMawashi(world, rikishi1, "juryo");
      const kesho2 = generateKeshoMawashi(world, rikishi2, "juryo");

      // Should be different because rikishi ID is part of the seed
      const identical =
        kesho1.mainSymbol.value === kesho2.mainSymbol.value &&
        kesho1.basePattern === kesho2.basePattern &&
        kesho1.origin === kesho2.origin;

      // Extremely unlikely to be identical with different rikishi IDs
      expect(identical).toBe(false);
    });

    it("produces identical kesho when regenerated with same parameters", () => {
      const seed = "regenerate-test";
      const world1 = createWorldFixture({ seed, rng: new SeededRNG(seed) });

      const heya = createHeyaFixture("heya-1");
      const rikishi = createRikishiFixture("rikishi-1", {
        heyaId: heya.id,
        nationality: "Japan",
      });

      world1.heyas.set(heya.id, heya);

      // First generation
      const brands = generateHeyaBrandIdentities(world1.rng!, world1.heyas);
      world1.heyaBrandIdentities = brands;
      heya.brandIdentityId = Array.from(brands.values())[0].id;

      const kesho1a = generateKeshoMawashi(world1, rikishi, "makuuchi");

      // Create new world with same seed and regenerate
      const world2 = createWorldFixture({ seed, rng: new SeededRNG(seed) });
      world2.heyas.set(heya.id, heya);
      const brands2 = generateHeyaBrandIdentities(world2.rng!, world2.heyas);
      world2.heyaBrandIdentities = brands2;

      const kesho1b = generateKeshoMawashi(world2, rikishi, "makuuchi");

      // Should be identical
      expect(kesho1a.primaryColor).toBe(kesho1b.primaryColor);
      expect(kesho1a.basePattern).toBe(kesho1b.basePattern);
      expect(kesho1a.mainSymbol.value).toBe(kesho1b.mainSymbol.value);
      expect(kesho1a.goldThreadDensity).toBe(kesho1b.goldThreadDensity);
    });
  });
});
