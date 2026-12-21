import { describe, expect, it } from "vitest";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { resolveBout } from "@/engine/bout/boutResolver";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";

describe("bout cultural execution", () => {
  it("applies only bounded bout-clone efficiency without mutating permanent stats", () => {
    const world = MockFactory.createWorld({ seed: "bout-culture", year: 2026 });
    const east = mockRikishi("east", { heyaId: "h", personId: "pe" });
    const west = mockRikishi("west", { heyaId: "x", personId: "pw" });
    world.personIdentities = new Map([
      ["pe", createPersonIdentity({ id: "pe", seed: "s", birthYear: 1995 })],
      ["pw", createPersonIdentity({ id: "pw", seed: "s", birthYear: 1996 })],
    ]);
    world.rikishi.set("east", east);
    world.rikishi.set("west", west);
    const basho = makeMockBasho({
      id: "b",
      year: 2026,
      bashoName: "hatsu",
      day: 1,
    });
    const before = east.stats.technique;
    const { result } = resolveBout(
      { id: "bout", day: 1, rikishiEastId: "east", rikishiWestId: "west" },
      east,
      west,
      basho,
      undefined,
      world
    );
    expect(result.boutId).toBe("bout");
    expect(east.stats.technique).toBe(before);
  });

  it("standalone preview bouts are explicitly culturally neutral", () => {
    const east = mockRikishi("east");
    const west = mockRikishi("west");
    const basho = makeMockBasho({
      id: "b",
      year: 2026,
      bashoName: "hatsu",
      day: 1,
    });
    const { result } = resolveBout(
      { id: "preview", day: 1, rikishiEastId: "east", rikishiWestId: "west" },
      east,
      west,
      basho
    );
    expect(result.debug?.culturalNeutral).toBe(true);
  });
});
