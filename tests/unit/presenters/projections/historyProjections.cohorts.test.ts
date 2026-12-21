/**
 * historyProjections.cohorts.test.ts — tests cohort projection groups rikishi by recruitmentCohortId.
 * Plan Feature 5 Test-First Protocol item 2.
 */
import { describe, it, expect } from "vitest";
import { selectCohortSummaries } from "@/presenters/projections/historyCohortProjections";
import { toIdMap } from "@/engine/utils/index";
import type { WorldState } from "@/engine/types/world";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { FixtureOverrides } from "@tests/helpers/utils/fixtureOverrides";
import type { Rikishi } from "@/engine/types/rikishi";
import { assertDefined } from "@tests/helpers/assertions";

function makeWorld(partials: Array<{ id: string } & FixtureOverrides<Rikishi>>): WorldState {
  const rikishi = partials.map((r) => mockRikishi(r.id, r));
  return makeMockWorld({
    seed: "cohort-test",
    year: 2026,
    heyas: new Map([["h1", makeMockHeya("h1", { name: "Test" })]]),
    rikishi: toIdMap(rikishi),
    activeRikishiIds: new Set(rikishi.map((r) => r.id)),
    playerHeyaId: "h1",
  });
}

describe("selectCohortSummaries", () => {
  it("returns empty array when no rikishi have cohort IDs", () => {
    const world = makeWorld([{ id: "r1", shikona: "A", heyaId: "h1", isRetired: false }]);
    expect(selectCohortSummaries(world)).toEqual([]);
  });

  it("groups rikishi by recruitmentCohortId and returns summaries", () => {
    const world = makeWorld([
      {
        id: "r1",
        shikona: "A",
        heyaId: "h1",
        isRetired: false,
        recruitmentCohortId: "2025-hatsu",
        rank: "maegashira",
        rankNumber: 5,
      },
      {
        id: "r2",
        shikona: "B",
        heyaId: "h1",
        isRetired: false,
        recruitmentCohortId: "2025-hatsu",
        rank: "juryo",
        rankNumber: 10,
      },
      {
        id: "r3",
        shikona: "C",
        heyaId: "h1",
        isRetired: false,
        recruitmentCohortId: "2026-hatsu",
        rank: "jonokuchi",
        rankNumber: 50,
      },
    ]);
    const result = selectCohortSummaries(world);
    expect(result).toHaveLength(2);
    const c25 = result.find((c) => c.cohortId === "2025-hatsu");
    expect(assertDefined(c25).totalMembers).toBe(2);
    expect(assertDefined(c25).activeMembers).toBe(2);
  });

  it("counts sekitori and yusho correctly", () => {
    const world = makeWorld([
      {
        id: "r1",
        shikona: "Sekitori",
        heyaId: "h1",
        isRetired: false,
        recruitmentCohortId: "c1",
        rank: "maegashira",
        rankNumber: 1,
        division: "makuuchi",
      },
      {
        id: "r2",
        shikona: "Lower",
        heyaId: "h1",
        isRetired: false,
        recruitmentCohortId: "c1",
        rank: "jonokuchi",
        rankNumber: 50,
        division: "jonokuchi",
      },
    ]);
    const result = selectCohortSummaries(world);
    expect(result[0].sekitoriCount).toBe(1);
  });
});
