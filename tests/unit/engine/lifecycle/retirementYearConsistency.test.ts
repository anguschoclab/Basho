import { describe, it, expect } from "vitest";
import { processAllRetirements } from "@/engine/lifecycle/processRetirements";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { createDefaultRecords } from "@/engine/history/records";
import type { Rikishi } from "@/engine/types/rikishi";

describe("retirementYearConsistency — all paths stamp world.year", () => {
  it("processAllRetirements stamps retirementYear = world.year (2050) — unified path", () => {
    const r = createRikishiFixture("r45a", { birthYear: 2005, rank: "maegashira", stats: { power: 60 } });
    const heya = createHeyaFixture("heya-1", { rikishiIds: ["r45a"] });
    const world = createWorldFixture({
      year: 2050,
      calendar: { currentWeek: 1 },
      seed: "test-career-year",
    });
    world.rikishi.set("r45a", r);
    world.heyas.set("heya-1", heya);

    const { impact } = processAllRetirements(world);
    const resolved = resolveImpacts(world, [impact]);
    const retired = resolved.historicalRikishi.get("r45a") as Rikishi | undefined;

    expect(retired?.isRetired).toBe(true);
    expect(retired?.retirementYear).toBe(2050);
  });

  it("runRetirements stamps retirementYear = world.year (2050)", () => {
    const r = createRikishiFixture("r45b", { birthYear: 2005, rank: "maegashira", stats: { power: 60 } });
    const heya = createHeyaFixture("heya-2", { rikishiIds: ["r45b"] });
    const world = createWorldFixture({
      year: 2050,
      calendar: { currentWeek: 1 },
      seed: "test-gov-year",
    });
    world.rikishi.set("r45b", r);
    world.heyas.set("heya-2", heya);

    const { impact: impact2 } = processAllRetirements(world);
    const resolved2 = resolveImpacts(world, [impact2]);
    const retired = resolved2.historicalRikishi.get("r45b") as Rikishi | undefined;

    expect(retired?.isRetired).toBe(true);
    expect(retired?.retirementYear).toBe(2050);
  });

  it("honors pendingIntaiReason unconditionally — no re-roll (P1 mid-basho intai)", () => {
    // Age-20 rikishi: the probabilistic check can NEVER retire him, so any
    // retirement here must come from the announced intai flag.
    const r = createRikishiFixture("intai1", {
      birthYear: 2030,
      rank: "juryo",
      stats: { power: 60 },
      pendingIntaiReason: "Career-ending injury",
    });
    const heya = createHeyaFixture("heya-3", { rikishiIds: ["intai1"] });
    const world = createWorldFixture({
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

  it("emits the full unified bookkeeping (events + records cleanup)", () => {
    // Migrated from npcRetirementStrategy.test.ts in W5.1 — the NPC monthly
    // natural-retirement duplicate is extinct, so this bookkeeping now has
    // exactly one path: the unified basho-end batch.
    const r = createRikishiFixture("r45c", { birthYear: 2005, rank: "maegashira", stats: { power: 60 } });
    const heya = createHeyaFixture("heya-3", { rikishiIds: ["r45c"] });
    const world = createWorldFixture({
      year: 2050,
      calendar: { currentWeek: 1 },
      seed: "test-bookkeeping",
    });
    world.rikishi.set("r45c", r);
    world.heyas.set("heya-3", heya);
    world.history.records = {
      ...createDefaultRecords(),
      active: {
        ...createDefaultRecords().active,
        careerWins: [
          { rikishiId: "r45c", shikona: "R45c", value: 100, achievedDate: { year: 2040, month: 1 } },
        ],
      },
    };

    const { impact } = processAllRetirements(world);

    const eventTypes = (impact.events ?? []).map((e) => e.type);
    expect(eventTypes).toContain("LIFECYCLE_EVENT");
    expect(eventTypes).toContain("RETIREMENT_ANNOUNCED");

    const resolved = resolveImpacts(world, [impact]);
    expect(
      resolved.history.records?.active?.careerWins?.some((e) => e.rikishiId === "r45c")
    ).toBeFalsy();
  });
});
