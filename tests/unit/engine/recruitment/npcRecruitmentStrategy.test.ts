import { describe, it, expect } from "vitest";
import { getRecruitmentStrategy } from "@/engine/npc/strategy/npcRecruitmentStrategy";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import { toKeyedMap } from "@/engine/utils/index";
import type { TalentCandidate } from "@/engine/types/talent";
import type { Oyakata } from "@/engine/types/oyakata";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

const HEYA_IDS = ["h1", "h2", "h3", "h4", "h5", "h6"];

function buildWorld() {
  const heyas = toKeyedMap(
    HEYA_IDS,
    (id) => id,
    (id) => makeMockHeya(id, { funds: 50_000_000, rikishiIds: [] })
  );
  const candidate = MockFactory.createCandidate("c1", { talentSeed: 80 });
  const world = makeMockWorld({
    heyas,
    rikishi: new Map(),
    recruitment: {
      talentPool: {
        version: "1.0.0",
        lastYearlyRefreshYear: 2025,
        candidates: { c1: candidate },
        pools: MockFactory.createTalentPool().pools,
      },
    },
    economy: {},
  });
  return world;
}

function makeOyakata(heyaId: string): Oyakata {
  return {
    id: `oyakata-${heyaId}`,
    heyaId,
    name: `Oyakata-${heyaId}`,
    shikona: `Oyakata-${heyaId}`,
    age: 55,
    archetype: "traditionalist",
    traits: { ambition: 50, patience: 50, risk: 50, tradition: 50, compassion: 50 },
    yearsInCharge: 5,
  } as Oyakata;
}

describe("npcRecruitmentStrategy — calculateMaxBid uses perceived talent", () => {
  it("identical stables produce different bids for the same candidate", () => {
    const world = buildWorld();
    const strategy = getRecruitmentStrategy("traditionalist");

    const bids = HEYA_IDS.map((heyaId) => {
      const heya = world.heyas.get(heyaId)!;
      const oyakata = makeOyakata(heyaId);
      return strategy.calculateMaxBid(world, heya, oyakata, "c1", undefined);
    });

    expect(new Set(bids).size).toBeGreaterThan(1);
  });

  it("is deterministic: the same stable bids the same amount every time", () => {
    const world = buildWorld();
    const strategy = getRecruitmentStrategy("traditionalist");
    const heya = world.heyas.get("h1")!;
    const oyakata = makeOyakata("h1");

    const bid1 = strategy.calculateMaxBid(world, heya, oyakata, "c1", undefined);
    const bid2 = strategy.calculateMaxBid(world, heya, oyakata, "c1", undefined);

    expect(bid1).toBe(bid2);
  });

  it("returns minimum bid when candidate is not in talent pool", () => {
    const world = buildWorld();
    const strategy = getRecruitmentStrategy("traditionalist");
    const heya = world.heyas.get("h1")!;
    const oyakata = makeOyakata("h1");

    const bid = strategy.calculateMaxBid(world, heya, oyakata, "nonexistent", undefined);
    expect(bid).toBeGreaterThanOrEqual(5_000_000);
  });
});
