import { describe, expect, it } from "vitest";
import { emitDebutMilestones } from "@/engine/banzuke/publish/debutMilestones";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { BanzukeEntry } from "@/engine/types/banzuke";
import type { WorldState } from "@/engine/types/world";

function entry(rikishiId: string, division: BanzukeEntry["division"]): BanzukeEntry {
  return {
    rikishiId,
    division,
    position: { rank: "maegashira", rankNumber: 15, side: "east" },
  };
}

function run(
  world: WorldState,
  newBanzukeByRikishiId: Map<string, BanzukeEntry>,
  seed?: (builder: ReturnType<typeof createImpactBuilder>) => void
) {
  const builder = createImpactBuilder("test");
  seed?.(builder);
  emitDebutMilestones(world, newBanzukeByRikishiId, builder);
  return builder.build();
}

describe("emitDebutMilestones — W AB2 debut write-once counters", () => {
  it("writes makuuchiDebutBashoCount for a first-time makuuchi entrant", () => {
    const r = createRikishiFixture("r1", {
      division: "juryo",
      careerBashoCount: 7,
      makuuchiBashoCount: 0,
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const impact = run(world, new Map([["r1", entry("r1", "makuuchi")]]));
    expect(impact.entities?.rikishiUpdates?.get("r1")?.makuuchiDebutBashoCount).toBe(8);
  });

  it("writes sekitoriDebutBashoCount for a first-time juryo entrant", () => {
    const r = createRikishiFixture("r1", {
      division: "makushita",
      careerBashoCount: 4,
      sekitoriBashoCount: 0,
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const impact = run(world, new Map([["r1", entry("r1", "juryo")]]));
    expect(impact.entities?.rikishiUpdates?.get("r1")?.sekitoriDebutBashoCount).toBe(5);
  });

  it("writes both counters when a tsukedashi-level riser enters makuuchi with no prior sekitori basho", () => {
    const r = createRikishiFixture("r1", {
      division: "makushita",
      careerBashoCount: 3,
      makuuchiBashoCount: 0,
      sekitoriBashoCount: 0,
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const impact = run(world, new Map([["r1", entry("r1", "makuuchi")]]));
    const patch = impact.entities?.rikishiUpdates?.get("r1");
    expect(patch?.makuuchiDebutBashoCount).toBe(4);
    expect(patch?.sekitoriDebutBashoCount).toBe(4);
  });

  it("never overwrites an already-set debut counter (write-once)", () => {
    const r = createRikishiFixture("r1", {
      division: "juryo",
      careerBashoCount: 20,
      makuuchiBashoCount: 0,
      makuuchiDebutBashoCount: 9,
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const impact = run(world, new Map([["r1", entry("r1", "makuuchi")]]));
    expect(impact.entities?.rikishiUpdates?.get("r1")?.makuuchiDebutBashoCount).toBeUndefined();
  });

  it("writes nothing for a continuing makuuchi rikishi", () => {
    const r = createRikishiFixture("r1", {
      division: "makuuchi",
      careerBashoCount: 12,
      makuuchiBashoCount: 3,
      sekitoriBashoCount: 5,
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const impact = run(world, new Map([["r1", entry("r1", "makuuchi")]]));
    expect(impact.entities?.rikishiUpdates?.get("r1")).toBeUndefined();
  });

  it("writes nothing for non-sekitori divisions", () => {
    const r = createRikishiFixture("r1", {
      division: "jonidan",
      careerBashoCount: 2,
      makuuchiBashoCount: 0,
      sekitoriBashoCount: 0,
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const impact = run(world, new Map([["r1", entry("r1", "makushita")]]));
    expect(impact.entities?.rikishiUpdates?.get("r1")).toBeUndefined();
  });

  it("reads the effective (post-increment) count through the builder — not the frozen base", () => {
    // In the real publish batch the performance loop has already queued
    // careerBashoCount 6→7 for the just-completed basho. Detection must see 7.
    const r = createRikishiFixture("r1", {
      division: "juryo",
      careerBashoCount: 6,
      makuuchiBashoCount: 0,
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const impact = run(world, new Map([["r1", entry("r1", "makuuchi")]]), (builder) => {
      builder.updateRikishi("r1", { careerBashoCount: 7 });
    });
    expect(impact.entities?.rikishiUpdates?.get("r1")?.makuuchiDebutBashoCount).toBe(8);
  });
});
