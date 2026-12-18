import { describe, it, expect, vi } from "vitest";
import { LegacyService } from "@/engine/legacy/LegacyService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { SeededRNG } from "@/engine/core/rng";
import { makeMockWorld, mockRikishi } from "@tests/unit/engine/utils";
import type { WorldState } from "@/engine/types/world";

describe("LegacyService", () => {
  it("registers a legacy trait on retirement for high-ranking rikishi", () => {
    const world = makeMockWorld({ year: 2025, bloodlineRegistry: { traits: {} } });
    // Peak stat must be mental so the bloodline grants the mental floor bonus.
    const rikishi = mockRikishi("rikishi1", {
      shikona: "Taiho II",
      rank: "yokozuna",
      stats: { mental: 95, stamina: 40 },
    });
    const impact = LegacyService.registerLegacyTrait(world, rikishi);
    const updatedWorld = resolveImpacts(world, [impact]);

    expect(updatedWorld.bloodlineRegistry!.traits["bl_rikishi1"]).toBeDefined();
    expect(updatedWorld.bloodlineRegistry!.traits["bl_rikishi1"].label).toBe("Iron Wrists");
    expect(updatedWorld.bloodlineRegistry!.traits["bl_rikishi1"].statFloorBonus.mental).toBe(6);
  });

  it("does not register a trait for low-ranking rikishi", () => {
    const world = makeMockWorld({ year: 2025, bloodlineRegistry: { traits: {} } });
    const lowRankRikishi = mockRikishi("rikishi1", {
      shikona: "Taiho II",
      rank: "maegashira",
      stats: { mental: 95 },
    });
    const impact = LegacyService.registerLegacyTrait(world, lowRankRikishi);
    expect(impact.worldFields).toBeUndefined();
  });

  it("rolls for an emergent bloodline", () => {
    const world = makeMockWorld({ year: 2025, bloodlineRegistry: { traits: {} } });
    world.bloodlineRegistry = {
      traits: {
        bl_rikishi1: {
          traitId: "bl_rikishi1",
          label: "Iron Wrists",
          description: "test",
          statFloorBonus: { power: 6 },
          ceilingBonus: 6,
          ancestorShikona: "Taiho II",
          registeredYear: 2025,
        },
      },
    };
    // Deterministic RNG control: force next() below the 5% emergent roll
    // threshold rather than depending on seed-hunting.
    const rng = new SeededRNG("test");
    vi.spyOn(rng, "next").mockReturnValue(0.01);
    vi.spyOn(rng, "int").mockImplementation((min: number) => min);

    const trait = LegacyService.rollEmergentBloodline(world, rng);
    expect(trait).toBeDefined();
    expect(trait?.traitId).toBe("bl_rikishi1");
  });

  it("rolls for an ancestral legend", () => {
    const world = makeMockWorld({
      year: 2025,
      bloodlineRegistry: { traits: {} },
    });
    world.history.records = {
      allTime: {
        yusho: [{ rikishiId: "legend1", shikona: "Legend", value: 30 }],
        careerWins: [],
        makuuchiWins: [],
        consecutiveYusho: [],
        kinboshi: [],
        careerBouts: [],
        makuuchiBouts: [],
        consecutiveAppearances: [],
        kinboshiConceded: [],
        oldestMakuuchiKachiKoshi: [],
        mostWinsInYear: [],
      },
      active: {
        careerWins: [],
        makuuchiWins: [],
        yusho: [],
        consecutiveYusho: [],
        kinboshi: [],
        careerBouts: [],
        makuuchiBouts: [],
        consecutiveAppearances: [],
        kinboshiConceded: [],
        oldestMakuuchiKachiKoshi: [],
        mostWinsInYear: [],
      },
    };
    const rng = new SeededRNG("test");
    vi.spyOn(rng, "next").mockReturnValue(0.01);
    vi.spyOn(rng, "int").mockReturnValue(0);

    const trait = LegacyService.rollAncestralLegend(
      world,
      { name: "Prospect" },
      rng
    );
    expect(trait).toBeDefined();
    expect(trait?.ancestorShikona).toBe("Legend");
  });
});
