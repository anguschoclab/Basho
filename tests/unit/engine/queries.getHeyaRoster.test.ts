import { describe, it, expect, beforeEach } from "vitest";
import { getHeyaRoster, getHeyaRosterIds, clearQueryCaches } from "@/engine/core/queries";
import { EntityCollection } from "@/engine/core/EntityCollection";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { Heya } from "@/engine/types/heya";

function makeWorld(heyas: Map<string, Heya>, rikishi: Map<string, Rikishi>): WorldState {
  return createWorldFixture({ heyas, rikishi, year: 2020, week: 1 });
}

describe("getHeyaRoster", () => {
  beforeEach(() => clearQueryCaches());

  it("returns rikishi for that heya", () => {
    const heyas = new Map([["h1", createHeyaFixture("h1", { rikishiIds: ["r1", "r2"] })]]);
    const rikishi = new Map([
      ["r1", createRikishiFixture("r1", { heyaId: "h1", isRetired: false })],
      ["r2", createRikishiFixture("r2", { heyaId: "h1", isRetired: false })],
    ]);
    const world = makeWorld(heyas, rikishi);
    const roster = getHeyaRoster(world, "h1");
    expect(roster).toHaveLength(2);
    expect(roster.map((r) => r.id)).toContain("r1");
    expect(roster.map((r) => r.id)).toContain("r2");
  });

  it("excludes retired rikishi when using EntityCollection", () => {
    const heyas = new Map([["h1", createHeyaFixture("h1", { rikishiIds: ["r1", "r2"] })]]);
    const rikishi = new Map([
      ["r1", createRikishiFixture("r1", { heyaId: "h1", isRetired: false })],
      ["r2", createRikishiFixture("r2", { heyaId: "h1", isRetired: true })],
    ]);
    const world = makeWorld(heyas, rikishi);
    const roster = EntityCollection.getHeyaRoster(world, "h1");
    expect(roster).toHaveLength(1);
    expect(roster[0].id).toBe("r1");
  });

  it("returns empty array for missing heya", () => {
    const world = makeWorld(new Map(), new Map());
    expect(getHeyaRoster(world, "nonexistent")).toEqual([]);
  });

  it("returns empty array for heya with no rikishi", () => {
    const heyas = new Map([["h1", createHeyaFixture("h1", { rikishiIds: [] })]]);
    const world = makeWorld(heyas, new Map());
    expect(getHeyaRoster(world, "h1")).toEqual([]);
  });

  it("EntityCollection.getHeyaRoster delegates to queries.getHeyaRoster (same result)", () => {
    const heyas = new Map([["h1", createHeyaFixture("h1", { rikishiIds: ["r1", "r2"] })]]);
    const rikishi = new Map([
      ["r1", createRikishiFixture("r1", { heyaId: "h1", isRetired: false })],
      ["r2", createRikishiFixture("r2", { heyaId: "h1", isRetired: false })],
    ]);
    const world = makeWorld(heyas, rikishi);
    const fromQueries = getHeyaRoster(world, "h1");
    const fromEntity = EntityCollection.getHeyaRoster(world, "h1");
    expect(fromEntity.map((r) => r.id).sort()).toEqual(fromQueries.map((r) => r.id).sort());
  });

  it("queries.getHeyaRoster includes retired (EntityCollection filters them)", () => {
    const heyas = new Map([["h1", createHeyaFixture("h1", { rikishiIds: ["r1", "r2"] })]]);
    const rikishi = new Map([
      ["r1", createRikishiFixture("r1", { heyaId: "h1", isRetired: false })],
      ["r2", createRikishiFixture("r2", { heyaId: "h1", isRetired: true })],
    ]);
    const world = makeWorld(heyas, rikishi);
    const fromQueries = getHeyaRoster(world, "h1");
    expect(fromQueries).toHaveLength(2);
    const fromEntity = EntityCollection.getHeyaRoster(world, "h1");
    expect(fromEntity).toHaveLength(1);
  });
});

describe("getHeyaRoster — duplicate rikishiIds (target behavior: deduped)", () => {
  beforeEach(() => clearQueryCaches());

  it("returns each rikishi once when heya.rikishiIds contains duplicates", () => {
    const heyas = new Map([["h1", createHeyaFixture("h1", { rikishiIds: ["r1", "r1", "r2"] })]]);
    const rikishi = new Map([
      ["r1", createRikishiFixture("r1", { heyaId: "h1", isRetired: false })],
      ["r2", createRikishiFixture("r2", { heyaId: "h1", isRetired: false })],
    ]);
    const world = makeWorld(heyas, rikishi);
    const roster = getHeyaRoster(world, "h1");
    expect(roster).toHaveLength(2);
    const ids = roster.map((r) => r.id);
    expect(ids).toContain("r1");
    expect(ids).toContain("r2");
    // No duplicate references
    expect(roster.filter((r) => r.id === "r1")).toHaveLength(1);
  });

  it("getHeyaRosterIds dedupes duplicate IDs", () => {
    const heyas = new Map([["h1", createHeyaFixture("h1", { rikishiIds: ["r1", "r1", "r2", "r2", "r2"] })]]);
    const world = makeWorld(heyas, new Map());
    const ids = getHeyaRosterIds(world, "h1");
    expect(ids).toEqual(["r1", "r2"]);
  });
});
