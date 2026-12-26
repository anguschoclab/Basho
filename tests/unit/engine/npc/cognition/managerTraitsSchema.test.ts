/**
 * managerTraitsSchema.test.ts — L1 red-test gate for the canonical 16-trait
 * immutable ManagerTraits schema (plan-d4440296c7a233a4 §3 C1/C1a/C1b, §4 L1).
 *
 * Binding contracts pinned here:
 *  1. Generation produces all 16 traits in [0.02, 0.98], quantized to 3
 *     decimals, for every archetype; rivalrySensitivity in [0.20, 0.90];
 *     quirks exactly 1–2 unique typed ids.
 *  2. Anchor conformance: mean of 200 seeded samples per archetype within
 *     ±0.06 of each anchor-matrix value.
 *  3. Succession inheritance: exact delta intervals per C1b — star/journeyman/
 *     foreign-career fixtures isolate single deltas; archetype is never the
 *     hardcoded traditionalist of the legacy path.
 *  4. Quirk reachability: every typed quirk appears in ≥1 of 500 generated
 *     personas AND has a registered entry in the quirk-effects table.
 */
import { describe, it, expect } from "vitest";
import { generateOyakata } from "@/engine/npc/personas/oyakataPersonalities";
import { buildSuccessorOyakata } from "@/engine/legacy/successionExecution";
import {
  ARCHETYPE_TRAIT_ANCHORS,
  MANAGER_QUIRK_IDS,
  QUIRK_EFFECT_REGISTRY,
} from "@/constants/engine/cognition";
import {
  createRikishiFixture,
  createOyakataFixture,
  createWorldFixture,
  mockCareerSnapshot,
} from "@tests/helpers/utils/factoryCore";
import type { OyakataArchetype } from "@/engine/types/oyakata";
import type { Rank } from "@/engine/types/banzuke";
import type { CareerSnapshot } from "@/engine/types/history";
import type { FixtureOverrides } from "@tests/helpers/utils/fixtureOverrides";

const ALL_ARCHETYPES: OyakataArchetype[] = [
  "traditionalist",
  "scientist",
  "gambler",
  "nurturer",
  "tyrant",
  "strategist",
  "strict",
  "indulgent",
];

const CANONICAL_TRAIT_KEYS = [
  "riskTolerance",
  "patience",
  "pipelineBias",
  "starBias",
  "recoveryBias",
  "identityRigidity",
  "financeDiscipline",
  "facilityAmbition",
  "scoutingConfidence",
  "upsideChasing",
  "varianceAversion",
  "loyalty",
  "foreignSlotAggression",
  "dualCitizenPreference",
  "governanceDeference",
  "welfareSensitivity",
] as const;

function careerEntry(rank: Rank, year: number): CareerSnapshot {
  // Division is irrelevant to peak-rank computation (computeHighestRank reads
  // snap.rank only) but must remain type-valid.
  const division =
    rank === "juryo"
      ? "juryo"
      : rank === "makushita" || rank === "sandanme" || rank === "jonidan" || rank === "jonokuchi"
        ? rank
        : "makuuchi";
  return mockCareerSnapshot({
    id: `snap-${rank}-${year}`,
    bashoId: `basho-${year}`,
    year,
    rank,
    division,
  } as FixtureOverrides<CareerSnapshot>);
}

/**
 * Builds a successor rikishi whose career record isolates exactly one
 * inheritance delta: never long-career (2 snapshots < 24), never injury-prone,
 * Japanese nationality unless overridden, predecessor tenure neutral.
 */
function buildSuccessorFixture(
  id: string,
  ranks: Rank[],
  extra: Record<string, unknown> = {}
) {
  const careerHistory = ranks.map((rank, i) => careerEntry(rank, 2020 + i));
  return createRikishiFixture(id, {
    rank: ranks[ranks.length - 1],
    careerHistory,
    birthYear: 1990,
    consecutiveKyujo: 0,
    injuryWeeksRemaining: 0,
    nationality: "Japan",
    ...extra,
  } as Parameters<typeof createRikishiFixture>[1]);
}

function neutralPredecessor() {
  return createOyakataFixture("predecessor", {
    tenure: {
      startedYear: 2015,
      bashoServed: 30,
      championships: 0,
      sekitoriProduced: 2,
      sanyakuProduced: 0,
      ozekiProduced: 0,
      yokozunaProduced: 0,
      insolvencyEvents: 0,
      majorScandals: 0,
      forcedMergers: 0,
    },
  } as Parameters<typeof createOyakataFixture>[1]);
}

function successionWorld() {
  return createWorldFixture({ year: 2026, week: 10 } as Parameters<typeof createWorldFixture>[0]);
}

describe("canonical ManagerTraits generation (C1/C1a)", () => {
  it("produces all 16 traits in [0.02, 0.98] quantized to 3 decimals for every archetype", () => {
    for (const archetype of ALL_ARCHETYPES) {
      for (let seedIdx = 0; seedIdx < 20; seedIdx++) {
        const o = generateOyakata(
          `gen-${archetype}-${seedIdx}`,
          "heya-1",
          `Name ${seedIdx}`,
          55,
          archetype
        );
        for (const key of CANONICAL_TRAIT_KEYS) {
          const v = o.traits[key];
          expect(typeof v, `${archetype}/${key} missing`).toBe("number");
          expect(v, `${archetype}/${key} below floor`).toBeGreaterThanOrEqual(0.02);
          expect(v, `${archetype}/${key} above ceiling`).toBeLessThanOrEqual(0.98);
          expect(
            Math.abs(v * 1000 - Math.round(v * 1000)),
            `${archetype}/${key} not quantized to 3 decimals`
          ).toBeLessThan(1e-9);
        }
      }
    }
  });

  it("produces rivalrySensitivity in [0.20, 0.90] and 1–2 unique typed quirks", () => {
    for (const archetype of ALL_ARCHETYPES) {
      for (let seedIdx = 0; seedIdx < 20; seedIdx++) {
        const o = generateOyakata(
          `rs-${archetype}-${seedIdx}`,
          "heya-1",
          `Name ${seedIdx}`,
          55,
          archetype
        );
        expect(o.rivalrySensitivity).toBeGreaterThanOrEqual(0.2);
        expect(o.rivalrySensitivity).toBeLessThanOrEqual(0.9);
        expect(Array.isArray(o.quirks)).toBe(true);
        expect(o.quirks!.length).toBeGreaterThanOrEqual(1);
        expect(o.quirks!.length).toBeLessThanOrEqual(2);
        expect(new Set(o.quirks).size).toBe(o.quirks!.length);
        for (const q of o.quirks!) {
          expect(
            (MANAGER_QUIRK_IDS as readonly string[]).includes(q),
            `quirk ${q} is not a typed ManagerQuirkId`
          ).toBe(true);
        }
      }
    }
  });

  it("anchor conformance: mean of 200 samples per archetype within ±0.06 of each anchor", () => {
    for (const archetype of ALL_ARCHETYPES) {
      const sums: Record<string, number> = {};
      const N = 200;
      for (let i = 0; i < N; i++) {
        const o = generateOyakata(`anchor-${archetype}-${i}`, "heya-1", `N${i}`, 55, archetype);
        for (const key of CANONICAL_TRAIT_KEYS) {
          sums[key] = (sums[key] ?? 0) + o.traits[key];
        }
      }
      const anchors = ARCHETYPE_TRAIT_ANCHORS[archetype];
      for (const key of CANONICAL_TRAIT_KEYS) {
        const mean = sums[key] / N;
        expect(
          Math.abs(mean - anchors[key]),
          `${archetype}/${key} mean ${mean.toFixed(4)} drifted from anchor ${anchors[key]}`
        ).toBeLessThanOrEqual(0.06);
      }
    }
  });

  it("generation is deterministic per id (seeded reproducibility)", () => {
    const a = generateOyakata("det-seed", "heya-1", "X", 55, "strategist");
    const b = generateOyakata("det-seed", "heya-1", "X", 55, "strategist");
    expect(JSON.stringify(a.traits)).toBe(JSON.stringify(b.traits));
    expect(a.rivalrySensitivity).toBe(b.rivalrySensitivity);
    expect(JSON.stringify(a.quirks)).toBe(JSON.stringify(b.quirks));
  });
});

describe("succession inheritance (C1b)", () => {
  function runSuccession(rikishiId: string, rikishi: ReturnType<typeof buildSuccessorFixture>) {
    const world = successionWorld();
    return buildSuccessorOyakata(
      world,
      "heya-1",
      rikishiId,
      rikishi,
      neutralPredecessor(),
      `new-${rikishiId}`
    );
  }

  it("star fixture (peak ozeki): starBias = clamp(anchor + 0.15 ± 0.08 variance)", () => {
    for (let i = 0; i < 12; i++) {
      const id = `star-${i}`;
      const rikishi = buildSuccessorFixture(id, ["maegashira", "ozeki"]);
      const result = runSuccession(id, rikishi);
      const anchor = ARCHETYPE_TRAIT_ANCHORS[result.archetype].starBias;
      expect(
        result.traits.starBias,
        `starBias ${result.traits.starBias} below interval for ${result.archetype}`
      ).toBeGreaterThanOrEqual(anchor + 0.07 - 1e-9);
      expect(result.traits.starBias).toBeLessThanOrEqual(Math.min(0.98, anchor + 0.23) + 1e-9);
    }
  });

  it("journeyman fixture (never sekitori): pipelineBias elevated by +0.10 ± 0.08", () => {
    for (let i = 0; i < 12; i++) {
      const id = `journeyman-${i}`;
      const rikishi = buildSuccessorFixture(id, ["sandanme", "makushita"]);
      const result = runSuccession(id, rikishi);
      const anchor = ARCHETYPE_TRAIT_ANCHORS[result.archetype].pipelineBias;
      expect(result.traits.pipelineBias).toBeGreaterThanOrEqual(anchor + 0.02 - 1e-9);
      expect(result.traits.pipelineBias).toBeLessThanOrEqual(Math.min(0.98, anchor + 0.18) + 1e-9);
    }
  });

  it("foreign-career fixture: dualCitizenPreference +0.20 and foreignSlotAggression +0.10", () => {
    for (let i = 0; i < 12; i++) {
      const id = `foreign-${i}`;
      const rikishi = buildSuccessorFixture(id, ["maegashira", "maegashira"], {
        nationality: "Mongolia",
      });
      const result = runSuccession(id, rikishi);
      const anchors = ARCHETYPE_TRAIT_ANCHORS[result.archetype];
      expect(result.traits.dualCitizenPreference).toBeGreaterThanOrEqual(
        anchors.dualCitizenPreference + 0.12 - 1e-9
      );
      expect(result.traits.dualCitizenPreference).toBeLessThanOrEqual(
        Math.min(0.98, anchors.dualCitizenPreference + 0.28) + 1e-9
      );
      expect(result.traits.foreignSlotAggression).toBeGreaterThanOrEqual(
        anchors.foreignSlotAggression + 0.02 - 1e-9
      );
      expect(result.traits.foreignSlotAggression).toBeLessThanOrEqual(
        Math.min(0.98, anchors.foreignSlotAggression + 0.18) + 1e-9
      );
    }
  });

  it("archetype is never hardcoded: 200 successions yield ≥ 4 distinct archetypes", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const id = `dist-${i}`;
      const rikishi = buildSuccessorFixture(id, ["maegashira"]);
      const result = runSuccession(id, rikishi);
      seen.add(result.archetype);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });

  it("successor schema is the canonical shape: 16 traits, typed quirks, rivalrySensitivity", () => {
    const id = "schema-check";
    const rikishi = buildSuccessorFixture(id, ["maegashira"]);
    const result = runSuccession(id, rikishi);
    for (const key of CANONICAL_TRAIT_KEYS) {
      expect(typeof result.traits[key]).toBe("number");
    }
    expect(typeof result.rivalrySensitivity).toBe("number");
    expect(result.quirks!.length).toBeGreaterThanOrEqual(1);
    expect(result.tenure?.startedWeek).toBe(10);
  });
});

describe("quirk reachability (C1)", () => {
  it("every ManagerQuirkId appears in at least 1 of 500 generated personas", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const archetype = ALL_ARCHETYPES[i % ALL_ARCHETYPES.length];
      const o = generateOyakata(`quirk-census-${i}`, "heya-1", `Q${i}`, 55, archetype);
      for (const q of o.quirks ?? []) seen.add(q);
    }
    for (const quirkId of MANAGER_QUIRK_IDS) {
      expect(seen.has(quirkId), `quirk ${quirkId} unreachable in 500 samples`).toBe(true);
    }
  });

  it("every ManagerQuirkId has a registered consumer entry in the quirk-effects table", () => {
    for (const quirkId of MANAGER_QUIRK_IDS) {
      expect(
        QUIRK_EFFECT_REGISTRY[quirkId],
        `quirk ${quirkId} has no registered effect entry`
      ).toBeTruthy();
    }
    expect(Object.keys(QUIRK_EFFECT_REGISTRY).length).toBe(MANAGER_QUIRK_IDS.length);
  });
});
