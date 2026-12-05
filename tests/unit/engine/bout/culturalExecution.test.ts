import { describe, expect, it } from "vitest";
import { resolveBout } from "@/engine/bout/boutResolver";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";

describe("bout cultural execution", () => {
  it("applies only bounded bout-clone efficiency without mutating permanent stats", () => {
    const world = MockFactory.createWorld({ seed: "bout-culture", year: 2026 });
    const east = MockFactory.createRikishi("east", { heyaId: "h", personId: "pe" } as never);
    const west = MockFactory.createRikishi("west", { heyaId: "x", personId: "pw" } as never);
    world.personIdentities = new Map([
      ["pe", createPersonIdentity({ id: "pe", seed: "s", birthYear: 1995 })],
      ["pw", createPersonIdentity({ id: "pw", seed: "s", birthYear: 1996 })],
    ]);
    world.rikishi.set("east", east);
    world.rikishi.set("west", west);
    const basho = {
      id: "b",
      year: 2026,
      bashoName: "hatsu",
      day: 1,
      matches: [],
      standings: new Map(),
      startDate: { year: 2026, month: 1, day: 11 },
    } as never;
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
    const east = MockFactory.createRikishi("east");
    const west = MockFactory.createRikishi("west");
    const basho = {
      id: "b",
      year: 2026,
      bashoName: "hatsu",
      day: 1,
      matches: [],
      standings: new Map(),
    } as never;
    const { result } = resolveBout(
      { id: "preview", day: 1, rikishiEastId: "east", rikishiWestId: "west" },
      east,
      west,
      basho
    );
    expect(result.debug?.culturalNeutral).toBe(true);
  });
});
