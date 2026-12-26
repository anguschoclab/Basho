/**
 * npcCognition.ts — scenario fixtures for the NPC Manager Cognition lanes.
 *
 * Nine deterministic small-world scenarios (3–6 heyas) named by the pressure
 * they isolate. Each builder returns the world plus the ids of the focal
 * heya/oyakata so lane tests can assert exact intents, deferrals, and vetoes
 * against a fully controlled context. Built on the canonical factoryCore
 * merge algebra — never hand-rolled object literals.
 *
 * Scenario builders are schema-tolerant: they construct oyakata through
 * `createOyakataFixture`, which follows whatever the canonical schema is at
 * the time (the L1 migration updates the factory once, scenarios inherit).
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Id } from "@/engine/types/common";
import {
  createWorldFixture,
  createHeyaFixture,
  createOyakataFixture,
  createRikishiFixture,
} from "@tests/helpers/utils/factoryCore";

export interface NpcScenario {
  world: WorldState;
  /** The heya whose cognition is under test. */
  focalHeyaId: Id;
  focalOyakataId: Id;
  /** Other heyas in the world, for cross-heya assertions. */
  otherHeyaIds: Id[];
  label: string;
}

interface ScenarioSpec {
  label: string;
  focal: Parameters<typeof createHeyaFixture>[1];
  focalOyakata?: Parameters<typeof createOyakataFixture>[1];
  /** roster builder — returns rikishi fixtures already assigned to the focal heya. */
  rikishi?: (focalHeyaId: Id) => ReturnType<typeof createRikishiFixture>[];
  others?: Array<{ heya: Parameters<typeof createHeyaFixture>[1]; oyakata?: Parameters<typeof createOyakataFixture>[1] }>;
  world?: Parameters<typeof createWorldFixture>[0];
}

function defaultRoster(focalHeyaId: Id, count: number): ReturnType<typeof createRikishiFixture>[] {
  return Array.from({ length: count }, (_, i) =>
    createRikishiFixture(`${focalHeyaId}-r${i}`, { heyaId: focalHeyaId })
  );
}

function buildScenario(spec: ScenarioSpec): NpcScenario {
  const focalHeyaId = "heya-focal";
  const focalOyakataId = "oya-focal";
  const roster = spec.rikishi?.(focalHeyaId) ?? defaultRoster(focalHeyaId, 10);

  const focalHeya: Heya = createHeyaFixture(focalHeyaId, {
    oyakataId: focalOyakataId,
    rikishiIds: roster.map((r) => r.id),
    ...spec.focal,
  });
  const focalOyakata = createOyakataFixture(focalOyakataId, {
    heyaId: focalHeyaId,
    ...spec.focalOyakata,
  });

  const otherHeyaIds: Id[] = [];
  const heyas = new Map<Id, Heya>([[focalHeyaId, focalHeya]]);
  const oyakata = new Map([[focalOyakataId, focalOyakata]]);
  const rikishi = new Map(roster.map((r) => [r.id, r]));

  for (const [i, other] of (spec.others ?? []).entries()) {
    const hid = `heya-other-${i}`;
    const oid = `oya-other-${i}`;
    otherHeyaIds.push(hid);
    const otherRoster = defaultRoster(hid, 8);
    heyas.set(
      hid,
      createHeyaFixture(hid, { oyakataId: oid, rikishiIds: otherRoster.map((r) => r.id), ...other.heya })
    );
    oyakata.set(oid, createOyakataFixture(oid, { heyaId: hid, ...other.oyakata }));
    for (const r of otherRoster) rikishi.set(r.id, r);
  }

  const world = createWorldFixture({
    heyas,
    oyakata,
    rikishi,
    playerHeyaId: undefined,
    ...spec.world,
  } as Parameters<typeof createWorldFixture>[0]);

  return { world, focalHeyaId, focalOyakataId, otherHeyaIds, label: spec.label };
}

// === The nine canonical scenarios =============================================

/** Runway critical, funds near zero — rescue arbitration pressure. */
export function scenarioInsolvencyRescue(): NpcScenario {
  return buildScenario({
    label: "insolvency-rescue",
    focal: { funds: 1_500_000, runwayBand: "critical", scandalScore: 10 },
    focalOyakata: { archetype: "strict" },
    others: [{ heya: { funds: 50_000_000 } }, { heya: { funds: 30_000_000 } }],
  });
}

/** Deep funds, no sekitori — investment vs roster-quality tension. */
export function scenarioRichButWeak(): NpcScenario {
  return buildScenario({
    label: "rich-but-weak",
    focal: { funds: 120_000_000, runwayBand: "secure" },
    focalOyakata: { archetype: "nurturer" },
    rikishi: (hid) =>
      defaultRoster(hid, 12).map((r) => ({ ...r, division: "sandanme" as never })),
    others: [{ heya: { funds: 20_000_000 } }],
  });
}

/** Top-heavy roster dependent on aging sekitori — succession-of-income pressure. */
export function scenarioAgingSekitoriDependent(): NpcScenario {
  return buildScenario({
    label: "aging-sekitori-dependent",
    focal: { funds: 25_000_000, runwayBand: "tight" },
    focalOyakata: { archetype: "strategist" },
    rikishi: (hid) => [
      createRikishiFixture(`${hid}-star`, { heyaId: hid, division: "makuuchi" as never, birthYear: 1990 }),
      createRikishiFixture(`${hid}-star2`, { heyaId: hid, division: "makuuchi" as never, birthYear: 1991 }),
      ...defaultRoster(hid, 6).slice(0, 6),
    ],
    others: [{ heya: {} }],
  });
}

/** Foreign slot open, established pipeline — pursuit pressure. */
export function scenarioForeignSlotStrongPipeline(): NpcScenario {
  return buildScenario({
    label: "foreign-slot-open-strong-pipeline",
    focal: { funds: 40_000_000, hadForeigner: true },
    focalOyakata: { archetype: "gambler" },
    others: [{ heya: {} }],
  });
}

/** Foreign slot open, no pipeline, traditionalist — aversion pressure. */
export function scenarioForeignSlotWeakPipeline(): NpcScenario {
  return buildScenario({
    label: "foreign-slot-open-weak-pipeline",
    focal: { funds: 40_000_000, hadForeigner: false },
    focalOyakata: { archetype: "traditionalist" },
    others: [{ heya: {} }],
  });
}

/** Heated rivalry plus oyakata grudge — distortion-of-weighting pressure. */
export function scenarioHeatedRivalryGrudge(): NpcScenario {
  const base = buildScenario({
    label: "heated-rivalry-grudge",
    focal: { funds: 35_000_000 },
    focalOyakata: { archetype: "tyrant" },
    others: [{ heya: { funds: 35_000_000 } }, { heya: {} }],
  });
  // Rivalry state is narrative-layer; lane tests seed the exact pair tables
  // they need — this builder guarantees the structural counterparties exist.
  return base;
}

/** Ozeki kadoban window — protect/push arbitration pressure. */
export function scenarioKadobanWindow(): NpcScenario {
  return buildScenario({
    label: "kadoban-window",
    focal: { funds: 30_000_000 },
    focalOyakata: { archetype: "strict" },
    rikishi: (hid) => [
      createRikishiFixture(`${hid}-ozeki`, {
        heyaId: hid,
        division: "makuuchi" as never,
        rank: "ozeki" as never,
      }),
      ...defaultRoster(hid, 7),
    ],
    others: [{ heya: {} }],
  });
}

/** Scandal pressure at the sanction boundary — governance-hard-constraint pressure. */
export function scenarioScandalPressure(): NpcScenario {
  return buildScenario({
    label: "scandal-pressure",
    focal: { funds: 30_000_000, scandalScore: 55, governanceStatus: "probation" as never },
    focalOyakata: { archetype: "traditionalist" },
    others: [{ heya: {} }],
  });
}

/** Oyakata age 64 with no heir — succession-imminent pressure. */
export function scenarioSuccessionImminent(): NpcScenario {
  return buildScenario({
    label: "succession-imminent",
    focal: { funds: 45_000_000 },
    focalOyakata: { age: 64, successionReadiness: "mandatory" as never },
    others: [{ heya: {} }],
  });
}

/** Academy operating, strong pipeline — investment-vs-intake tension. */
export function scenarioAcademyPipeline(): NpcScenario {
  return buildScenario({
    label: "academy-pipeline",
    focal: { funds: 55_000_000, runwayBand: "comfortable" },
    focalOyakata: { archetype: "nurturer" },
    rikishi: (hid) => defaultRoster(hid, 16),
    others: [{ heya: {} }],
  });
}

/** Registry keyed by label for parameterized lane tests. */
export const NPC_SCENARIO_BUILDERS = {
  "insolvency-rescue": scenarioInsolvencyRescue,
  "rich-but-weak": scenarioRichButWeak,
  "aging-sekitori-dependent": scenarioAgingSekitoriDependent,
  "foreign-slot-open-strong-pipeline": scenarioForeignSlotStrongPipeline,
  "foreign-slot-open-weak-pipeline": scenarioForeignSlotWeakPipeline,
  "heated-rivalry-grudge": scenarioHeatedRivalryGrudge,
  "kadoban-window": scenarioKadobanWindow,
  "scandal-pressure": scenarioScandalPressure,
  "succession-imminent": scenarioSuccessionImminent,
  "academy-pipeline": scenarioAcademyPipeline,
} as const;
