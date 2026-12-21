import { describe, it, expect } from "vitest";
import { CareerService } from "@/engine/lifecycle/CareerService";
import { processAllRetirements } from "@/engine/lifecycle/processRetirements";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";

describe("retirementYearConsistency — all paths stamp world.year", () => {
  it("CareerService.processRetirements stamps retirementYear = world.year (2050)", () => {
    const r = mockRikishi("r45a", { birthYear: 2005, rank: "maegashira", stats: { power: 60 } });
    const heya = makeMockHeya("heya-1", { rikishiIds: ["r45a"] });
    const world = makeMockWorld({
      year: 2050,
      calendar: { currentWeek: 1 },
      seed: "test-career-year",
    });
    world.rikishi.set("r45a", r);
    world.heyas.set("heya-1", heya);

    const impact = CareerService.processRetirements(world);
    const resolved = resolveImpacts(world, [impact]);
    const retired = resolved.historicalRikishi.get("r45a") as Rikishi | undefined;

    expect(retired?.isRetired).toBe(true);
    expect(retired?.retirementYear).toBe(2050);
  });

  it("runRetirements stamps retirementYear = world.year (2050)", () => {
    const r = mockRikishi("r45b", { birthYear: 2005, rank: "maegashira", stats: { power: 60 } });
    const heya = makeMockHeya("heya-2", { rikishiIds: ["r45b"] });
    const world = makeMockWorld({
      year: 2050,
      calendar: { currentWeek: 1 },
      seed: "test-gov-year",
    });
    world.rikishi.set("r45b", r);
    world.heyas.set("heya-2", heya);

    const { impact } = processAllRetirements(world);
    const resolved = resolveImpacts(world, [impact]);
    const retired = resolved.historicalRikishi.get("r45b") as Rikishi | undefined;

    expect(retired?.isRetired).toBe(true);
    expect(retired?.retirementYear).toBe(2050);
  });

  it("honors pendingIntaiReason unconditionally — no re-roll (P1 mid-basho intai)", () => {
    // Age-20 rikishi: the probabilistic check can NEVER retire him, so any
    // retirement here must come from the announced intai flag.
    const r = mockRikishi("intai1", {
      birthYear: 2030,
      rank: "juryo",
      stats: { power: 60 },
      pendingIntaiReason: "Career-ending injury",
    });
    const heya = makeMockHeya("heya-3", { rikishiIds: ["intai1"] });
    const world = makeMockWorld({
      year: 2050,
      calendar: { currentWeek: 1 },
      seed: "test-intai",
    });
    world.rikishi.set("intai1", r);
    world.heyas.set("heya-3", heya);

    const { impact, vacanciesByHeyaId } = processAllRetirements(world);
    const resolved = resolveImpacts(world, [impact]);
    const retired = resolved.historicalRikishi.get("intai1") as Rikishi | undefined;

    expect(retired?.isRetired).toBe(true);
    expect(retired?.retirementReason).toBe("Career-ending injury");
    expect(vacanciesByHeyaId[r.heyaId]).toBe(1);
  });
});
