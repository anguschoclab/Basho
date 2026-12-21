/**
 * boutResolver.gyoji.test.ts — tests boutResolver sets result.gyojiId when gyojiPool is populated.
 * Plan Feature 6 Test-First Protocol item 3.
 */
import { describe, it, expect } from "vitest";
import { resolveBout } from "@/engine/bout/boutResolver";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BoutContext } from "@/engine/bout/boutUtils";
import { assertDefined } from "@tests/helpers/assertions";

function makeRikishi(id: string, shikona: string): Rikishi {
  return mockRikishi(id, {
    shikona,
    heyaId: "h1",
    nationality: "Japan",
    birthYear: 1990,
    momentum: 50,
    fatigue: 0,
    injured: false,
    rank: "maegashira",
    rankNumber: 10,
    stats: { technique: 60, speed: 60, stamina: 60, mental: 60, aggression: 50 },
  });
}

function makeBout(east: Rikishi, west: Rikishi): BoutContext {
  return {
    id: "b1",
    day: 1,
    rikishiEastId: east.id,
    rikishiWestId: west.id,
  };
}

describe("boutResolver gyoji assignment", () => {
  it("sets result.gyojiId when gyojiPool is populated", () => {
    const world = generateInitialWorld("bout-gyoji-test");
    expect(assertDefined(world.gyojiPool).length).toBeGreaterThan(0);

    const east = makeRikishi("e1", "East");
    const west = makeRikishi("w1", "West");
    const bout = makeBout(east, west);
    const basho = makeMockBasho({ year: 2026, bashoNumber: 1, day: 1 });

    const { result } = resolveBout(bout, east, west, basho, undefined, world);
    expect(typeof result.gyojiId).toBe("string");
  });
});
