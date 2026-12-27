/**
 * tributeCoverage.test.ts — W AB10 funeral/tribute coverage.
 *
 * Real sumo: when a notable figure dies in active service, coverage is
 * more than the death notice — the stablemaster speaks, the generation
 * is remembered, the career facts are recalled. The journeyman's passing
 * is marked quietly. Every variant line is data-gated; nothing is
 * invented when the data is absent.
 */
import { describe, it, expect } from "vitest";
import { deceasedRikishi } from "@/engine/lifecycle/processRetirements";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import {
  createWorldFixture,
  createRikishiFixture,
  createHeyaFixture,
  createOyakataFixture,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";

interface FixtureOpts {
  rikishi?: Record<string, unknown>;
  withMaster?: boolean;
  chairmanChain?: boolean;
  worldExtra?: Record<string, unknown>;
}

function deathWorld(opts: FixtureOpts = {}): { world: WorldState; impact: StateImpact } {
  const r = createRikishiFixture("r-dead", {
    heyaId: "heya-1",
    division: "makuuchi",
    rank: "maegashira",
    careerWins: 250,
    careerLosses: 200,
    shikona: "Fallenfuji",
    debutYear: 2015,
    ...opts.rikishi,
  });
  const oyakata = createOyakataFixture("oy-1", {
    heyaId: "heya-1",
    name: "Mastergawa",
    ...(opts.chairmanChain ? { formerRikishiId: "r-chairman-past" } : {}),
  } as never);
  const world = createWorldFixture({
    year: 2032,
    week: 10,
    rikishi: new Map([["r-dead", r]]),
    heyas: new Map([
      ["heya-1", createHeyaFixture("heya-1", { rikishiIds: ["r-dead"], oyakataId: "oy-1" } as never)],
    ]),
    activeRikishiIds: new Set(["r-dead"]),
    oyakata: opts.withMaster ? new Map([["oy-1", oyakata]]) : new Map(),
    ...opts.worldExtra,
  } as never);
  world.calendar = { ...world.calendar, currentWeek: 10, month: 4 };
  if (opts.chairmanChain) {
    const chairmanPast = createRikishiFixture("r-chairman-past", {
      shikona: "Chairmanyama",
      debutYear: 2016, // within ±1 of the deceased's 2015
      isRetired: true,
    });
    world.historicalRikishi = new Map([["r-chairman-past", chairmanPast]]) as never;
    world.economy.jsaBoard = {
      directors: [{ oyakataId: "oy-1", heyaId: "heya-1", isChairman: true }],
      externalSeats: 0,
      clanSeats: {},
      electedYear: 2030,
    } as never;
  }
  const builder = createImpactBuilder("test");
  deceasedRikishi(world, r, "Deceased — heart failure", builder);
  return { world, impact: builder.build() };
}

interface NarrativeLine {
  text: string;
  section: string;
}

/** The retirementNarrative lines embedded in the canonical career event. */
function narrativeLines(impact: StateImpact): NarrativeLine[] {
  for (const event of impact.events ?? []) {
    const data = event.data as {
      status?: string;
      retirementNarrative?: NarrativeLine[];
    };
    if (data?.status === "deceased" && Array.isArray(data.retirementNarrative)) {
      return data.retirementNarrative;
    }
  }
  return [];
}

/** All narrative text emitted across every event in the impact. */
function allNarrativeText(impact: StateImpact): string[] {
  return narrativeLines(impact).map((l) => l.text);
}

/** W AB10 extended tribute lines — section "tribute" only. The universal
 *  AA16 memorial lines (master tribute, stable mourning) are section
 *  "memorial" and emit for every deceased regardless of notability; they
 *  are deliberately excluded from the gate assertions. */
function tributeTexts(impact: StateImpact): string[] {
  return narrativeLines(impact)
    .filter((l) => l.section === "tribute")
    .map((l) => l.text);
}

/** The full coverage picture — memorial + tribute sections. */
function coverageTexts(impact: StateImpact): string[] {
  return narrativeLines(impact)
    .filter((l) => l.section === "memorial" || l.section === "tribute")
    .map((l) => l.text);
}

describe("W AB10 — notability gate", () => {
  it("a notable deceased (200+ wins) receives tribute coverage", () => {
    const { impact } = deathWorld();
    expect(tributeTexts(impact).length).toBeGreaterThan(0);
  });

  it("a lower-tier journeyman receives NO tribute lines", () => {
    const { impact } = deathWorld({ rikishi: { careerWins: 80, careerHistory: [] } });
    expect(tributeTexts(impact)).toHaveLength(0);
  });

  it("a yusho winner is notable even below the wins threshold", () => {
    const { impact } = deathWorld({
      rikishi: {
        careerWins: 120,
        careerHistory: [],
        careerHighlights: [
          { type: "yusho", basho: "2028-hatsu", description: "Won the championship" },
        ],
      },
    });
    expect(tributeTexts(impact).length).toBeGreaterThan(0);
  });

  it("tribute coverage never contains missing-token markers", () => {
    const { impact } = deathWorld({
      withMaster: true,
      chairmanChain: true,
      rikishi: {
        careerHighlights: [
          { type: "kinboshi", basho: "2026-natsu", opponent: "r-champ", description: "Beat the yokozuna" },
        ],
      },
    });
    for (const text of allNarrativeText(impact)) {
      expect(text).not.toContain("[MISSING");
    }
  });
});

describe("W AB10 — variant gating", () => {
  it("base tribute is the floor when no variant data exists", () => {
    const { impact } = deathWorld();
    const tributes = tributeTexts(impact);
    expect(tributes.length).toBeGreaterThan(0);
    expect(tributes[0]).toContain("Fallenfuji");
  });

  it("master tribute names the stablemaster when the heya has one (AA16 universal)", () => {
    const { impact } = deathWorld({ withMaster: true });
    const coverage = coverageTexts(impact);
    expect(coverage.some((t) => t.includes("Mastergawa"))).toBe(true);
  });

  it("legacy_recall cites real career facts — kinboshi highlight surfaces", () => {
    const { impact } = deathWorld({
      rikishi: {
        careerHighlights: [
          { type: "kinboshi", basho: "2026-natsu", opponent: "r-champ", description: "Beat the yokozuna" },
        ],
      },
    });
    const tributes = tributeTexts(impact);
    expect(tributes.some((t) => t.includes("kinboshi") || t.includes("golden win"))).toBe(true);
  });

  it("no legacy line when the deceased has no highlights — no fabrication", () => {
    const { impact } = deathWorld({ rikishi: { careerHighlights: [] } });
    const tributes = tributeTexts(impact);
    expect(tributes.some((t) => t.includes("kinboshi") || t.includes("golden win"))).toBe(false);
  });

  it("chairman_cohort fires when the full generation chain resolves", () => {
    const { impact } = deathWorld({ withMaster: true, chairmanChain: true });
    const tributes = tributeTexts(impact);
    expect(tributes.some((t) => t.includes("Chairmanyama") || t.includes("generation"))).toBe(true);
  });

  it("chairman_cohort absent when no board exists — no fabrication", () => {
    const { impact } = deathWorld({ withMaster: true });
    const tributes = tributeTexts(impact);
    expect(tributes.some((t) => t.includes("generation"))).toBe(false);
  });

  it("chairman_cohort absent when the generation gap exceeds ±1 year", () => {
    const { impact } = deathWorld({
      withMaster: true,
      chairmanChain: true,
      rikishi: { debutYear: 2010 }, // 6 years from the chairman's 2016
    });
    const tributes = tributeTexts(impact);
    expect(tributes.some((t) => t.includes("generation"))).toBe(false);
  });
});
