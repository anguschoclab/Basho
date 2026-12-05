import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { WORLDSTATE_SEGMENTS } from "@tests/helpers/worldStateSegments";
import type { WorldState } from "@/engine/types/world";

/**
 * Structural contract for the competition-segment migration — the sixth
 * incremental WorldState segmentation slice, following runtime, recruitment,
 * economy, history, and training. RED before the migration lands; must pass
 * unmodified after.
 *
 * The eleven competition-cycle fields move from flat WorldState keys into
 * the `competition` substructure. Measured surface before migration
 * (2026-12-04, rg-based): ~876 raw occurrences across 182 production files
 * (~229 direct `world.<field>` reads in src), making this the largest slice
 * so far — expect the implementation to sub-divide (basho-core fields
 * first, then auxiliary tournament state, then cup/exhibition/attendance).
 * All eleven are persisted truth: mid-tournament state, the published
 * banzuke, kadoban/vacancy tracking, bout tactics, matchmaking overrides,
 * the global cup, attendance, and the exhibition calendar must all survive
 * save/load.
 *
 * Naming decisions pinned here: the `current` prefix was meaningful at
 * world root but is noise inside a competition segment, so three fields are
 * renamed as they enter the segment — `currentBasho` → `basho`,
 * `currentBashoName` → `bashoName`, `currentBanzuke` → `banzuke` — mirroring
 * the `trainingState` → `heyaStates` precedent. The remaining eight field
 * names already carry their own domain meaning and remain unchanged.
 */
const COMPETITION_FIELDS = [
  "basho",
  "bashoName",
  "banzuke",
  "yokozunaVacancyStreak",
  "ozekiKadoban",
  "lastBoutResult",
  "boutTactics",
  "matchmakingOverride",
  "globalCup",
  "attendanceState",
  "pendingExhibitions",
] as const;

const RENAMED_INNER_KEYS = ["currentBasho", "currentBashoName", "currentBanzuke"] as const;

const LEGACY_FLAT_FIELDS = [
  "currentBasho",
  "currentBashoName",
  "currentBanzuke",
  "yokozunaVacancyStreak",
  "ozekiKadoban",
  "lastBoutResult",
  "boutTactics",
  "matchmakingOverride",
  "globalCup",
  "attendanceState",
  "pendingExhibitions",
] as const;

type CompetitionSegmentShape = Partial<Record<(typeof COMPETITION_FIELDS)[number], unknown>>;

function competitionSegment(world: WorldState): CompetitionSegmentShape | undefined {
  // Compile-safe pre-migration access: world.competition does not exist until
  // the type surgery lands, but the contract must remain typecheck-green
  // while RED so the only intended breakage is the failing assertion itself.
  return (world as unknown as { competition?: CompetitionSegmentShape }).competition;
}

describe("WorldState competition segment — structural contract", () => {
  it("world.competition exists as a substructure", () => {
    const world = MockFactory.createWorld({ seed: "competition-segment-test" });
    const segment = competitionSegment(world);
    expect(segment, "world.competition substructure missing").toBeDefined();
    expect(typeof segment).toBe("object");
  });

  it("competition fields are readable through world.competition, with current-prefixed keys renamed", () => {
    const world = MockFactory.createWorld({ seed: "competition-segment-test" });
    const segment = competitionSegment(world);
    expect(segment, "world.competition substructure missing").toBeDefined();
    if (!segment) return;

    segment.bashoName = "hatsu";
    segment.yokozunaVacancyStreak = 0;
    segment.ozekiKadoban = {};
    segment.boutTactics = {};
    segment.matchmakingOverride = undefined;
    segment.globalCup = undefined;
    segment.attendanceState = undefined;
    segment.pendingExhibitions = [];
    for (const key of [
      "bashoName",
      "yokozunaVacancyStreak",
      "ozekiKadoban",
      "boutTactics",
      "pendingExhibitions",
    ] as const) {
      expect(key in segment, `competition segment field "${key}" is not writable`).toBe(true);
    }
    for (const key of RENAMED_INNER_KEYS) {
      expect(
        key in segment,
        `inner key must be renamed — "${key}" must not appear inside world.competition`
      ).toBe(false);
    }
  });

  it("flat legacy competition fields no longer exist on the world object", () => {
    // Supply every flat field explicitly. They are all optional, so a default
    // factory world would make this test vacuously green pre-migration; after
    // migration the factory must fold these legacy convenience overrides into
    // the nested segment instead of emitting flat keys.
    const world = MockFactory.createWorld({
      seed: "competition-segment-test",
      currentBashoName: "hatsu",
      competition: { yokozunaVacancyStreak: 0 },
      ozekiKadoban: {},
      boutTactics: {},
      pendingExhibitions: [],
    });
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        key in world,
        `legacy flat field "${key}" still present on world — migration incomplete`
      ).toBe(false);
    }
  });

  it("the segmentation map classifies the competition substructure, not the flat fields", () => {
    const map = WORLDSTATE_SEGMENTS.competition as readonly string[];
    expect(map).toContain("competition");
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        map.includes(key),
        `segmentation map still classifies flat field "${key}" as top-level`
      ).toBe(false);
    }
  });
});
