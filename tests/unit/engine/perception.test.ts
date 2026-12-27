import { describe, it, expect } from "vitest";
import { buildPerceptionSnapshot } from "@/engine/npc/perception";
import { createHeyaFixture, createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import {
  HEAT_BLAZING_THRESHOLD,
  HEAT_HOT_THRESHOLD,
  HEAT_WARM_THRESHOLD,
} from "@/constants/engine/perception";
import type { RivalriesState, RivalryPairState } from "@/constants/engine/rivalry";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

function makePair(aId: string, bId: string, heat: number): RivalryPairState {
  return {
    key: `${aId}|${bId}`,
    aId,
    bId,
    heat,
    meetings: 1,
    lastMetWeek: 1,
    aWins: 0,
    bWins: 0,
    closeness: 50,
    spite: 50,
    tone: "respect",
    triggers: {},
    sameHeya: false,
  };
}

describe("bandRivalry (via buildPerceptionSnapshot)", () => {
  it("returns dormant when no rivalriesState exists", () => {
    const heya = createHeyaFixture("heya1");
    heya.rikishiIds = ["r1"];
    const world = createWorldFixture();
    world.heyas.set("heya1", heya);
    world.narrative.rivalriesState = undefined;

    const snap = buildPerceptionSnapshot(world, "heya1");
    expect(snap.rivalryPressureBand).toBe("dormant");
  });

  it("returns dormant when heya has no rikishi", () => {
    const heya = createHeyaFixture("heya1");
    heya.rikishiIds = [];
    const world = createWorldFixture();
    world.heyas.set("heya1", heya);
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: { "rA|rB": makePair("rA", "rB", 90) },
    };

    const snap = buildPerceptionSnapshot(world, "heya1");
    expect(snap.rivalryPressureBand).toBe("dormant");
  });

  it("returns fierce when heat >= HEAT_BLAZING_THRESHOLD", () => {
    const heya = createHeyaFixture("heya1");
    heya.rikishiIds = ["r1"];
    const world = createWorldFixture();
    world.heyas.set("heya1", heya);
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: { "r1|r2": makePair("r1", "r2", HEAT_BLAZING_THRESHOLD) },
    };

    const snap = buildPerceptionSnapshot(world, "heya1");
    expect(snap.rivalryPressureBand).toBe("fierce");
  });

  it("returns heated when heat >= HEAT_HOT_THRESHOLD but < HEAT_BLAZING_THRESHOLD", () => {
    const heya = createHeyaFixture("heya1");
    heya.rikishiIds = ["r1"];
    const world = createWorldFixture();
    world.heyas.set("heya1", heya);
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: { "r1|r2": makePair("r1", "r2", HEAT_HOT_THRESHOLD) },
    };

    const snap = buildPerceptionSnapshot(world, "heya1");
    expect(snap.rivalryPressureBand).toBe("heated");
  });

  it("returns simmering when heat >= HEAT_WARM_THRESHOLD but < HEAT_HOT_THRESHOLD", () => {
    const heya = createHeyaFixture("heya1");
    heya.rikishiIds = ["r1"];
    const world = createWorldFixture();
    world.heyas.set("heya1", heya);
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: { "r1|r2": makePair("r1", "r2", HEAT_WARM_THRESHOLD) },
    };

    const snap = buildPerceptionSnapshot(world, "heya1");
    expect(snap.rivalryPressureBand).toBe("simmering");
  });

  it("returns dormant when heat below all thresholds", () => {
    const heya = createHeyaFixture("heya1");
    heya.rikishiIds = ["r1"];
    const world = createWorldFixture();
    world.heyas.set("heya1", heya);
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: { "r1|r2": makePair("r1", "r2", HEAT_WARM_THRESHOLD - 1) },
    };

    const snap = buildPerceptionSnapshot(world, "heya1");
    expect(snap.rivalryPressureBand).toBe("dormant");
  });

  it("only considers pairs involving heya's rikishi", () => {
    const heya = createHeyaFixture("heya1");
    heya.rikishiIds = ["r1"];
    const world = createWorldFixture();
    world.heyas.set("heya1", heya);
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {
        "r2|r3": makePair("r2", "r3", 90),
        "r1|r4": makePair("r1", "r4", 10),
      },
    };

    const snap = buildPerceptionSnapshot(world, "heya1");
    expect(snap.rivalryPressureBand).toBe("dormant");
  });

  it("handles missing rivalriesState.pairs", () => {
    const heya = createHeyaFixture("heya1");
    heya.rikishiIds = ["r1"];
    const world = createWorldFixture();
    world.heyas.set("heya1", heya);
    world.narrative.rivalriesState = { version: "1.0.0", pairs: malformedInput<Record<string, never>>(undefined, "corrupted save: rivalriesState present but pairs missing") };

    const snap = buildPerceptionSnapshot(world, "heya1");
    expect(snap.rivalryPressureBand).toBe("dormant");
  });
});

describe("momentum band projection on the canonical scale (D25)", () => {
  function bandFor(momentum: number): string | undefined {
    const heya = createHeyaFixture("heya1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      heyas: new Map([["heya1", heya]]),
    });
    const r = createRikishiFixture("r1", { heyaId: "heya1", momentum });
    world.rikishi.set("r1", r);
    world.activeRikishiIds = new Set(["r1"]);
    const snap = buildPerceptionSnapshot(world, "heya1");
    return snap.rikishiPerceptions.find((p) => p.rikishiId === "r1")?.momentum;
  }

  it("+2 projects rising, −2 projects declining, 0 projects steady", () => {
    expect(bandFor(2)).toBe("rising");
    expect(bandFor(-2)).toBe("declining");
    expect(bandFor(0)).toBe("steady");
  });
});
