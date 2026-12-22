import { describe, it, expect } from "vitest";
import { phase01_week_npc_ai } from "@/engine/tick/phases/phase01_week_npc_ai";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import { assertDefined } from "@tests/helpers/assertions";

describe("phase01_week_npc_ai mentorship", () => {
  it("assigns mentors to eligible NPC apprentices using lineage.assignMentor", () => {
    const mentor = createRikishiFixture("mentor", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "h1",
      stats: {
        technique: 80,
      },
    });
    const apprentice = createRikishiFixture("apprentice", {
      rank: "makushita",
      division: "makushita",
      heyaId: "h1",
      stats: {
        technique: 40,
      },
    });
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: ["mentor", "apprentice"],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["mentor", mentor],
        ["apprentice", apprentice],
      ]),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const impact = phase01_week_npc_ai(world);

    const updates = impact.entities?.rikishiUpdates;
    expect(updates?.get("apprentice")?.mentorId).toBe("mentor");
    expect(updates?.get("mentor")?.menteeIds).toContain("apprentice");
    expect(impact.worldFields?.lineage?.length ?? 0).toBeGreaterThan(0);
  });

  it("does not assign mentors to player heya", () => {
    const apprentice = createRikishiFixture("apprentice", {
      rank: "makushita",
      division: "makushita",
      heyaId: "h1",
      stats: {
        technique: 40,
      },
    });
    const mentor = createRikishiFixture("mentor", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "h1",
      stats: {
        technique: 80,
      },
    });
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: ["mentor", "apprentice"],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["mentor", mentor],
        ["apprentice", apprentice],
      ]),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "h1",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const impact = phase01_week_npc_ai(world);
    expect(impact.entities?.rikishiUpdates?.has("apprentice") ?? false).toBe(false);
  });

  it("excludes retired rikishi from active and apprentices", () => {
    const retired = createRikishiFixture("retired", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "h1",
      isRetired: true,
      stats: {
        technique: 80,
      },
    });
    const apprentice = createRikishiFixture("apprentice", {
      rank: "makushita",
      division: "makushita",
      heyaId: "h1",
      stats: {
        technique: 40,
      },
    });
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: ["retired", "apprentice"],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["retired", retired],
        ["apprentice", apprentice],
      ]),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const impact = phase01_week_npc_ai(world);

    // Retired rikishi should not be assigned as mentor
    expect(impact.entities?.rikishiUpdates?.get("apprentice")?.mentorId).not.toBe("retired");
    // Apprentice should not get a mentor since no eligible active mentor exists
    expect(impact.entities?.rikishiUpdates?.has("apprentice") ?? false).toBe(false);
  });

  it("excludes injured rikishi from active and apprentices", () => {
    const injured = createRikishiFixture("injured", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "h1",
      injured: true,
      stats: {
        technique: 80,
      },
    });
    const apprentice = createRikishiFixture("apprentice", {
      rank: "makushita",
      division: "makushita",
      heyaId: "h1",
      stats: {
        technique: 40,
      },
    });
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: ["injured", "apprentice"],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["injured", injured],
        ["apprentice", apprentice],
      ]),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const impact = phase01_week_npc_ai(world);

    // Injured rikishi should not be assigned as mentor
    expect(impact.entities?.rikishiUpdates?.get("apprentice")?.mentorId).not.toBe("injured");
    expect(impact.entities?.rikishiUpdates?.has("apprentice") ?? false).toBe(false);
  });

  it("sekitori without mentor is active but not apprentice", () => {
    const sekitori = createRikishiFixture("sekitori", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "h1",
      stats: {
        technique: 80,
      },
    });
    const apprentice = createRikishiFixture("apprentice", {
      rank: "makushita",
      division: "makushita",
      heyaId: "h1",
      stats: {
        technique: 40,
      },
    });
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: ["sekitori", "apprentice"],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["sekitori", sekitori],
        ["apprentice", apprentice],
      ]),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const impact = phase01_week_npc_ai(world);

    // Sekitori should be assigned as mentor to apprentice
    expect(impact.entities?.rikishiUpdates?.get("apprentice")?.mentorId).toBe("sekitori");
    // Sekitori itself should not get a mentor (it's not an apprentice)
    expect(impact.entities?.rikishiUpdates?.get("sekitori")?.mentorId).toBeUndefined();
  });

  it("non-sekitori with mentor is active but not apprentice", () => {
    const mentor = createRikishiFixture("mentor", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "h1",
      stats: {
        technique: 80,
      },
    });
    const withMentor = createRikishiFixture("withMentor", {
      rank: "makushita",
      division: "makushita",
      heyaId: "h1",
      mentorId: "mentor",
      stats: {
        technique: 40,
      },
    });
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: ["mentor", "withMentor"],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["mentor", mentor],
        ["withMentor", withMentor],
      ]),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const impact = phase01_week_npc_ai(world);

    // withMentor already has a mentor, should not get reassigned
    expect(impact.entities?.rikishiUpdates?.get("withMentor")?.mentorId).not.toBe("mentor");
  });

  it("non-sekitori without mentor is both active and apprentice", () => {
    const mentor = createRikishiFixture("mentor", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "h1",
      stats: {
        technique: 80,
      },
    });
    const apprentice = createRikishiFixture("apprentice", {
      rank: "makushita",
      division: "makushita",
      heyaId: "h1",
      stats: {
        technique: 40,
      },
    });
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: ["mentor", "apprentice"],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["mentor", mentor],
        ["apprentice", apprentice],
      ]),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const impact = phase01_week_npc_ai(world);

    // Apprentice should get mentor assigned
    expect(impact.entities?.rikishiUpdates?.get("apprentice")?.mentorId).toBe("mentor");
  });

  it("empty heya does not crash", () => {
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: [],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map(),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const impact = phase01_week_npc_ai(world);
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });
});

describe("phase01_week_npc_ai perceptionCache", () => {
  it("writes a perception snapshot for each processed NPC heya", () => {
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: [],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map(),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const impact = phase01_week_npc_ai(world);
    expect(typeof impact.recruitmentUpdates?.perceptionCache?.["h1"]).toBe("object");
  });

  it("merges new snapshots over the existing cache", () => {
    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: [],
      oyakataId: "o1",
    });
    // A pre-versioning cache entry — the merge must carry it opaquely by reference.
    const stale = malformedInput<PerceptionSnapshot>(
      { heyaId: "stale-heya", computedYear: 1 },
      "legacy perception-cache entries predate the current snapshot shape and are carried opaquely"
    );

    const world = createWorldFixture({
      rikishi: new Map(),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
      recruitment: { perceptionCache: { "stale-heya": stale } },
      economy: {},
    });

    const impact = phase01_week_npc_ai(world);
    const cache = impact.recruitmentUpdates?.perceptionCache;
    expect(cache?.["stale-heya"]).toBe(stale);
    expect(typeof cache?.["h1"]).toBe("object");
  });
});

describe("phase01_week_npc_ai sparring", () => {
  it("assigns highest scoring pairs first and respects existing pairs", () => {
    // a1 and a2 will have best score due to power gap
    const a1 = createRikishiFixture("a1", { heyaId: "h1", stats: { power: 100, technique: 50 },});
    const a2 = createRikishiFixture("a2", { heyaId: "h1", stats: { power: 40, technique: 50 },});
    // b1 is injured, should be ignored
    const b1 = createRikishiFixture("b1", { heyaId: "h1", injured: true, stats: { power: 50, technique: 50 },});
    // c1 is retired, should be ignored
    const c1 = createRikishiFixture("c1", { heyaId: "h1", isRetired: true, stats: { power: 50, technique: 50 },});
    // d1 and d2 are already paired
    const d1 = createRikishiFixture("d1", { heyaId: "h1", stats: { power: 60, technique: 50 },});
    const d2 = createRikishiFixture("d2", { heyaId: "h1", stats: { power: 65, technique: 50 },});

    const oyakata = createOyakataFixture("o1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", {
      rikishiIds: ["a1", "a2", "b1", "c1", "d1", "d2"],
      oyakataId: "o1",
    });

    const world = createWorldFixture({
      rikishi: new Map([
        ["a1", a1],
        ["a2", a2],
        ["b1", b1],
        ["c1", c1],
        ["d1", d1],
        ["d2", d2],
      ]),
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      playerHeyaId: "player",
      lineage: [],
      rivalriesState: { pairs: {}, version: "1.0.0" },
      sparringPairs: new Map([
        ["h1", { heyaId: "h1", pairs: { "d1-d2": { key: "d1|d2", aId: "d1", bId: "d2", chemistry: "neutral", weeksActive: 1, establishedWeek: 1 } } }],
      ]),
    });

    const impact = phase01_week_npc_ai(world);
    const newPairs = impact.trainingUpdates?.sparringPairs?.get("h1")?.pairs;

    const pairValues = Object.values(assertDefined(newPairs));

    // They should get paired
    expect(pairValues.some((p) => p.aId === "a1" && p.bId === "a2")).toBe(true);

    // Existing pair should remain
    expect(pairValues.some((p) => p.aId === "d1" && p.bId === "d2")).toBe(true);

    // b1 and c1 should not be paired
    expect(
      pairValues.some(
        (p) => p.aId === "b1" || p.bId === "b1" || p.aId === "c1" || p.bId === "c1"
      )
    ).toBe(false);
  });
});
