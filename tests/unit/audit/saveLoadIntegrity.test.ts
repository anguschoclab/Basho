import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { worldCodec } from "@/engine/persistence/codec/worldCodec";
import { NON_PERSISTED_WORLD_FIELDS } from "@/engine/types/save";
import { boundHistoryArrays, HISTORY_MAX_ENTRIES } from "@/engine/tick/phases/boundHistoryArrays";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import type { BashoResult } from "@/engine/types/basho";
import { assertDefined } from "@tests/helpers/assertions";

const SRC = join(import.meta.dirname, "../../../src");

/**
 * Extracts top-level property names from an exported interface in a .ts source
 * file. Nested object-literal members are indented deeper than two spaces, so
 * anchoring on exactly two spaces yields only the interface's own fields.
 */
function interfaceFields(relPath: string, interfaceName: string): string[] {
  const source = readFileSync(join(SRC, relPath), "utf-8");
  const start = source.indexOf(`export interface ${interfaceName} {`);
  if (start === -1) throw new Error(`Interface ${interfaceName} not found in ${relPath}`);
  const end = source.indexOf("\n}", start);
  const body = source.slice(start, end);
  const fields = new Set<string>();
  for (const line of body.split("\n")) {
    const m = /^ {2}([_a-zA-Z][_a-zA-Z0-9]*)\??:/.exec(line);
    if (m) fields.add(m[1]);
  }
  return [...fields].sort();
}

function makeMockWorld() {
  const world = MockFactory.createWorld({ seed: "save-load-test" });
  for (let i = 0; i < 5; i++) {
    const id = `rik-${i}`;
    world.rikishi.set(id, mockRikishi(id, { shikona: `Rikishi ${i}` }));
  }
  world.heyas.set(
    "heya-0",
    mockHeya("heya-0", {
      name: "Test Heya",
      rikishiIds: ["rik-0", "rik-1", "rik-2", "rik-3", "rik-4"],
    })
  );
  return world;
}

function emptyRecordBoards() {
  return {
    careerWins: [],
    makuuchiWins: [],
    yusho: [],
    consecutiveYusho: [],
    kinboshi: [],
    careerBouts: [],
    makuuchiBouts: [],
    consecutiveAppearances: [],
    kinboshiConceded: [],
    oldestMakuuchiKachiKoshi: [],
    mostWinsInYear: [],
  };
}

describe("L4.9: save/load integrity — serialization round-trip", () => {
  it("serialize → deserialize preserves world state", () => {
    const world = makeMockWorld();
    const serialized = SerializationService.serializeWorld(world);
    const deserialized = SerializationService.deserializeWorld(serialized);

    expect(deserialized.seed).toBe(world.seed);
    expect(deserialized.year).toBe(world.year);
    expect(deserialized.rikishi.size).toBe(world.rikishi.size);
    expect(deserialized.heyas.size).toBe(world.heyas.size);

    for (const [id, riki] of world.rikishi) {
      const loaded = deserialized.rikishi.get(id);
      expect(loaded?.shikona).toBe(riki.shikona);
    }

    for (const [id, heya] of world.heyas) {
      const loaded = deserialized.heyas.get(id);
      expect(loaded?.name).toBe(heya.name);
    }
  });

  it("serialize → deserialize is idempotent (double round-trip)", () => {
    const world = makeMockWorld();
    const serialized1 = SerializationService.serializeWorld(world);
    const deserialized1 = SerializationService.deserializeWorld(serialized1);
    const serialized2 = SerializationService.serializeWorld(deserialized1);
    const deserialized2 = SerializationService.deserializeWorld(serialized2);

    expect(deserialized2.seed).toBe(deserialized1.seed);
    expect(deserialized2.rikishi.size).toBe(deserialized1.rikishi.size);
    expect(deserialized2.heyas.size).toBe(deserialized1.heyas.size);
  });

  it("serialized world is JSON-safe (no Map objects)", () => {
    const world = makeMockWorld();
    const serialized = SerializationService.serializeWorld(world);
    const json = JSON.stringify(serialized);
    const parsed = JSON.parse(json);
    expect(typeof parsed.rikishi).toBe("object");
    expect(parsed.rikishi instanceof Map).toBe(false);
    expect(typeof parsed.heyas).toBe("object");
    expect(parsed.heyas instanceof Map).toBe(false);
  });
});

describe("L4.9: save/load integrity — field parity", () => {
  it("every WorldState field is persisted or explicitly excluded", () => {
    const worldFields = interfaceFields("engine/types/world.ts", "WorldState");
    const serializedFields = new Set(
      interfaceFields("engine/types/save.ts", "SerializedWorldState")
    );

    const unaccounted = worldFields.filter(
      (f) => !serializedFields.has(f) && !(f in NON_PERSISTED_WORLD_FIELDS)
    );

    expect(
      unaccounted,
      `WorldState fields are neither serialized nor listed in NON_PERSISTED_WORLD_FIELDS:\n` +
        `${unaccounted.join("\n")}\n\n` +
        `Add each to SerializedWorldState (and to serializeWorld/deserializeWorld), ` +
        `or to NON_PERSISTED_WORLD_FIELDS with a reason.`
    ).toEqual([]);
  });

  it("NON_PERSISTED_WORLD_FIELDS has no stale entries", () => {
    const worldFields = new Set(interfaceFields("engine/types/world.ts", "WorldState"));
    const stale = Object.keys(NON_PERSISTED_WORLD_FIELDS).filter((f) => !worldFields.has(f));
    expect(stale, `Listed as excluded but no longer on WorldState: ${stale.join(", ")}`).toEqual(
      []
    );
  });

  it("every field declared on SerializedWorldState is covered by the world codec spec", () => {
    // Codec-era write-side parity: the compile-enforced spec keys are the
    // coverage evidence. Absent optional fields are correctly omitted from
    // output (the tolerance-era serializer wrote undefined keys instead), so
    // instance-key comparison is meaningless — the codec spec is authoritative.
    const declared = interfaceFields("engine/types/save.ts", "SerializedWorldState");
    const covered = new Set(worldCodec.specKeys);

    const missing = declared.filter((f) => !covered.has(f));
    expect(
      missing,
      `Declared on SerializedWorldState but absent from the world codec spec: ${missing.join(", ")}`
    ).toEqual([]);
  });

  it("every serialized field is read back by deserializeWorld (read-side parity)", () => {
    const world = makeMockWorld();
    const serialized = SerializationService.serializeWorld(world);
    const loaded = SerializationService.deserializeWorld(
      JSON.parse(JSON.stringify(serialized))
    );

    // Any field serializeWorld writes but deserializeWorld never reads would
    // silently drop to undefined on load — the read-side twin of the
    // write-side parity check above. Only fields that actually carried a
    // serialized value can be checked; `undefined` fields strip from JSON.
    // Reflective key-walking uses Reflect.get — the typed honest primitive.
    const dropped = Object.keys(serialized).filter(
      (k) => Reflect.get(serialized, k) !== undefined && Reflect.get(loaded, k) === undefined
    );
    expect(dropped, `Serialized fields dropped by deserializeWorld: ${dropped.join(", ")}`).toEqual(
      []
    );
  });

  it("round-trips calendar, phase counters, era drift and player knowledge", () => {
    const world = makeMockWorld();
    world.calendar = { currentWeek: 7, month: 3, currentDay: 4 };
    world.runtime.interimDaysRemaining = 5;
    world.runtime.postBashoDays = 2;
    world.runtime.daysSinceLastWeeklyTick = 3;
    world.meta = { tone: "technical", drift: { yorikiri: 0.4 } };
    world.history.globalKimariteStats = { yorikiri: 12 };
    world.history.allTimeKimariteStats = { yorikiri: 340, tsutaezori: 1 };
    world.history.allTimeKimariteByDivision = { makuuchi: { yorikiri: 120 }, jonokuchi: { hatakikomi: 30 } };
    world.recruitment.playerKnowledge = { scouting: {}, bookmarks: [] };
    world.economy.governanceLog = [];
    world.competition.yokozunaVacancyStreak = 4;
    world.runtime.populationTarget = 640;

    const loaded = SerializationService.deserializeWorld(
      JSON.parse(JSON.stringify(SerializationService.serializeWorld(world)))
    );

    expect(loaded.calendar).toEqual({ currentWeek: 7, month: 3, currentDay: 4 });
    expect(loaded.runtime.interimDaysRemaining).toBe(5);
    expect(loaded.runtime.postBashoDays).toBe(2);
    expect(loaded.runtime.daysSinceLastWeeklyTick).toBe(3);
    expect(loaded.meta).toEqual({ tone: "technical", drift: { yorikiri: 0.4 } });
    expect(loaded.history.globalKimariteStats).toEqual({ yorikiri: 12 });
    expect(loaded.history.allTimeKimariteStats).toEqual({ yorikiri: 340, tsutaezori: 1 });
    expect(loaded.history.allTimeKimariteByDivision).toEqual({
      makuuchi: { yorikiri: 120 },
      jonokuchi: { hatakikomi: 30 },
    });
    expect(loaded.recruitment.playerKnowledge).toEqual({ scouting: {}, bookmarks: [] });
    expect(loaded.economy.governanceLog).toEqual([]);
    expect(loaded.competition.yokozunaVacancyStreak).toBe(4);
    expect(loaded.runtime.populationTarget).toBe(640);
  });

  it("rehydrates Map-typed fields as Maps, not records", () => {
    const world = makeMockWorld();
    world.training.sparringPairs = new Map([
      ["heya-0", { heyaId: "heya-0", pairs: {} }],
    ]);

    const loaded = SerializationService.deserializeWorld(
      JSON.parse(JSON.stringify(SerializationService.serializeWorld(world)))
    );

    expect(loaded.training.sparringPairs).toBeInstanceOf(Map);
    expect(loaded.training.sparringPairs?.get("heya-0")).toEqual({ heyaId: "heya-0", pairs: {} });
  });

  it("serializes history as a nested v1.12.0 segment with the ledger renamed", () => {
    const world = makeMockWorld();
    // Populate every history subfield — the codec omits absent optionals, so
    // key-presence assertions require the data to actually exist.
    world.history.ledger = [];
    world.history.historyIndex = {
      version: "1.0.0",
      bashoKeys: [],
      basho: {},
      banzukeByBasho: {},
      rikishi: {},
      lastSeenBashoForRikishi: {},
    };
    world.history.hallOfFame = { version: "1.0.0", inductees: [], inducted: {}, lastProcessedYear: 0 };
    world.history.awardLog = [];
    world.history.almanacSnapshots = [];
    world.history.records = {
      allTime: emptyRecordBoards(),
      active: emptyRecordBoards(),
    };
    world.history.globalKimariteStats = {};
    world.history.allTimeKimariteStats = {};
    world.history.allTimeKimariteByDivision = {};
    world.history.objectivesState = { active: [], history: [] };
    world.history.achievements = [];
    // Wire-format audit: the JSON object is what actually hits disk — walk it as such.
    const serialized = JSON.parse(JSON.stringify(SerializationService.serializeWorld(world))) as {
      history?: Record<string, unknown>;
      historyIndex?: unknown;
      records?: unknown;
      awardLog?: unknown;
    };

    expect(Array.isArray(serialized.history?.ledger)).toBe(true);
    expect(
      serialized.history && "history" in serialized.history,
      "nested ledger must be serialized as history.ledger, not history.history"
    ).toBe(false);
    for (const key of [
      "historyIndex",
      "hallOfFame",
      "awardLog",
      "almanacSnapshots",
      "records",
      "globalKimariteStats",
      "allTimeKimariteStats",
      "allTimeKimariteByDivision",
      "objectivesState",
      "achievements",
    ]) {
      expect(key in assertDefined(serialized.history), `history.${key} missing from serialized segment`).toBe(
        true
      );
      expect(key in serialized, `legacy flat serialized field "${key}" still present`).toBe(false);
    }
  });

  it("round-trips currentBanzuke and historyIndex (banzuke snapshot persistence)", () => {
    const world = makeMockWorld();
    world.competition.banzuke = {
      year: 2025,
      bashoNumber: 2,
      divisions: {
        makuuchi: {
          division: "makuuchi",
          slots: [{ rank: "yokozuna", side: "east" }],
          assignments: [{ rikishiId: "r1", position: { rank: "yokozuna", side: "east" } }],
        },
        juryo: { division: "juryo", slots: [], assignments: [] },
        makushita: { division: "makushita", slots: [], assignments: [] },
        sandanme: { division: "sandanme", slots: [], assignments: [] },
        jonidan: { division: "jonidan", slots: [], assignments: [] },
        jonokuchi: { division: "jonokuchi", slots: [], assignments: [] },
      },
    };
    world.history.historyIndex = {
      version: "1.0.0",
      bashoKeys: ["2025-1"],
      basho: {
        "2025-1": {
          bashoKey: "2025-1",
          year: 2025,
          bashoNumber: 1,
          bashoName: "hatsu",
          yusho: "r1",
          junYusho: [],
          hasBanzukeSnapshot: true,
          sortKey: "202501",
        },
      },
      banzukeByBasho: { "2025-1": world.competition.banzuke },
      rikishi: {
        r1: [
          {
            bashoKey: "2025-1",
            year: 2025,
            bashoNumber: 1,
            bashoName: "hatsu",
            rikishiId: "r1",
            yusho: true,
            wins: 14,
            losses: 1,
          },
        ],
      },
      lastSeenBashoForRikishi: { r1: "2025-1" },
    };

    const loaded = SerializationService.deserializeWorld(
      JSON.parse(JSON.stringify(SerializationService.serializeWorld(world)))
    );

    expect(loaded.competition.banzuke).toEqual(world.competition.banzuke);
    expect(loaded.history.historyIndex).toEqual(world.history.historyIndex);
  });
});

describe("L4.9: save/load integrity — unbounded growth", () => {
  it("boundHistoryArrays caps world.history to HISTORY_MAX_ENTRIES (production code)", () => {
    const world = makeMockWorld();
    world.history.ledger = [];
    for (let i = 0; i < HISTORY_MAX_ENTRIES + 200; i++) {
      world.history.ledger.push({
        id: `b${i}`,
        year: 2020 + Math.floor(i / 6),
        bashoNumber: (i % 6) as 1 | 2 | 3 | 4 | 5 | 6,
        bashoName: "hatsu",
        yusho: "r1",
        junYusho: [],
        prizes: { yushoAmount: 0, specialPrizes: 0 },
      } as BashoResult);
    }

    const bounded = boundHistoryArrays(world);

    expect(bounded.history.ledger.length).toBeLessThanOrEqual(HISTORY_MAX_ENTRIES);
    expect(bounded.history.ledger[bounded.history.ledger.length - 1].id).toBe(
      `b${HISTORY_MAX_ENTRIES + 199}`
    );
  });

  it("boundHistoryArrays is idempotent — serializing a bounded world round-trips correctly", () => {
    const world = makeMockWorld();
    world.history.ledger = [];
    for (let i = 0; i < HISTORY_MAX_ENTRIES + 100; i++) {
      world.history.ledger.push({
        id: `b${i}`,
        year: 2020 + Math.floor(i / 6),
        bashoNumber: (i % 6) as 1 | 2 | 3 | 4 | 5 | 6,
        bashoName: "hatsu",
        yusho: "r1",
        junYusho: [],
        prizes: { yushoAmount: 0, specialPrizes: 0 },
      } as BashoResult);
    }

    const bounded = boundHistoryArrays(world);
    const serialized = SerializationService.serializeWorld(bounded);
    const deserialized = SerializationService.deserializeWorld(serialized);

    expect(deserialized.history.ledger.length).toBe(HISTORY_MAX_ENTRIES);
  });

  it("serialization handles large world without throwing", () => {
    const world = makeMockWorld();
    world.history.ledger = [];
    for (let i = 0; i < 1000; i++) {
      world.history.ledger.push({
        id: `b${i}`,
        year: 2020 + Math.floor(i / 6),
        bashoNumber: (i % 6) as 1 | 2 | 3 | 4 | 5 | 6,
        bashoName: "hatsu",
        yusho: "r1",
        junYusho: [],
        prizes: { yushoAmount: 0, specialPrizes: 0 },
      } as BashoResult);
    }

    expect(() => {
      const serialized = SerializationService.serializeWorld(world);
      const deserialized = SerializationService.deserializeWorld(serialized);
      expect(deserialized.history.ledger?.length).toBe(1000);
    }).not.toThrow();
  });
});
