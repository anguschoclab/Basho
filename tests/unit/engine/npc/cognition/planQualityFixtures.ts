/**
 * L6 anti-convergence fixtures — 10 differently-situated heyas spanning the
 * situational space the PLAN_CATALOG templates discriminate on. Each fixture
 * is designed against the exact scoring inputs (documented inline) so the
 * argmax family varies: desperate finances, kadoban crisis, yusho contention,
 * weak-roster rebuild, rivalry heat, recruit market, championship defense,
 * faction contest, pipeline build, and true rest.
 */
import type { AIContext } from "@/engine/npc/types";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import type { LeaguePerception } from "@/engine/npc/types";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Rikishi } from "@/engine/types/rikishi";
import type { OyakataArchetype } from "@/engine/types/oyakata";
import { createWorldFixture, createHeyaFixture, createRikishiFixture } from "@tests/helpers/utils/factoryCore";

function basePerception(heyaId: string, overrides: Partial<PerceptionSnapshot>): PerceptionSnapshot {
  return {
    heyaId,
    heyaName: `${heyaId}-beya`,
    generatedAtWeek: 10,
    generatedAtYear: 1,
    statureBand: "established",
    prestigeBand: "respected",
    runwayBand: "comfortable",
    koenkaiBand: "stable",
    welfareRiskBand: "safe",
    complianceState: "compliant",
    governancePressureBand: "quiet",
    stableMediaHeatBand: "quiet",
    rivalryPressureBand: "calm",
    rosterStrengthBand: "competitive",
    rosterSize: 20,
    moraleBand: "steady",
    rikishiPerceptions: [],
    alignmentScore: 50,
    styleBias: "neutral",
    ...overrides,
  } as PerceptionSnapshot;
}

function baseLeague(overrides: Partial<LeaguePerception> = {}): LeaguePerception {
  return {
    generatedAtWeek: 10,
    generatedAtYear: 1,
    divisionPressures: {},
    yushoRace: { leaders: [], isClinched: true, daysRemaining: 0 },
    financiallyFragileHeyas: [],
    rivalryClusters: [],
    topRecruitAvailable: false,
    ...overrides,
  } as LeaguePerception;
}

interface FixtureSpec {
  heyaId: string;
  archetype: OyakataArchetype;
  traits?: { starBias?: number; riskTolerance?: number; patience?: number; welfareSensitivity?: number };
  perception: Partial<PerceptionSnapshot>;
  league?: Partial<LeaguePerception>;
  heyaOverrides?: Record<string, unknown>;
  setupWorld?: (world: WorldState, heya: Heya) => void;
}

/**
 * The ten situations — each keyed to one template's discriminating inputs:
 *
 * 1. desperate_finance   — runwayBand desperate (financial_consolidation +60)
 * 2. kadoban_crisis      — ozeki kadoban in roster (kadoban_survival +70)
 * 3. yusho_contender     — strong roster + in-heya yusho leader + open race + tyrant
 * 4. weak_rebuild        — weak roster band, small roster, nurturer, patient — no recruit
 * 5. rivalry_heated      — rivalry cluster involvement + fierce band + tyrant
 * 6. recruit_market      — topRecruitAvailable + small-but-competitive roster + starBias
 * 7. crown_defense       — reigning champion in heya (ledger yusho)
 * 8. faction_contest     — ichimon with modest leader + capital 50 + strategist
 * 9. pipeline_build      — weak roster, comfortable runway, no academy, scientist,
 *                          low patience — rebuilding loses its archetype/trait legs
 * 10. true_rest          — comfortable everything, no pressure — nothing reaches 25
 */
const SPECS: FixtureSpec[] = [
  {
    heyaId: "desperate_finance",
    archetype: "traditionalist",
    perception: { runwayBand: "desperate" },
    heyaOverrides: { runwayBand: "desperate" },
  },
  {
    heyaId: "kadoban_crisis",
    archetype: "traditionalist",
    perception: {},
    setupWorld: (world, heya) => {
      const ozeki = createRikishiFixture("kadoban_star", { heyaId: heya.id, rank: "ozeki", division: "makuuchi" });
      world.rikishi.set(ozeki.id, ozeki);
      heya.rikishiIds = [...(heya.rikishiIds ?? []), ozeki.id];
      world.competition.ozekiKadoban = { kadoban_star: { isKadoban: true, consecutiveMakeKoshi: 1 } } as never;
    },
  },
  {
    heyaId: "yusho_contender",
    archetype: "tyrant",
    traits: { starBias: 0.8, riskTolerance: 0.7 },
    perception: { runwayBand: "secure", rosterStrengthBand: "dominant" },
    league: {
      yushoRace: {
        leaders: [{ rikishiId: "contender_star", wins: 12 }],
        isClinched: false,
        daysRemaining: 4,
      } as never,
    },
    setupWorld: (world, heya) => {
      const star = createRikishiFixture("contender_star", { heyaId: heya.id, rank: "ozeki", division: "makuuchi" });
      world.rikishi.set(star.id, star);
      heya.rikishiIds = [...(heya.rikishiIds ?? []), star.id];
    },
  },
  {
    heyaId: "weak_rebuild",
    archetype: "nurturer",
    traits: { patience: 0.8 },
    perception: { rosterStrengthBand: "weak", rosterSize: 8 },
  },
  {
    heyaId: "rivalry_heated",
    archetype: "tyrant",
    perception: { rivalryPressureBand: "fierce" },
    league: {
      rivalryClusters: [{ keyRikishiId: "heated_star", heat: 80 } as never],
    },
    setupWorld: (world, heya) => {
      const star = createRikishiFixture("heated_star", { heyaId: heya.id, rank: "maegashira", division: "makuuchi" });
      world.rikishi.set(star.id, star);
      heya.rikishiIds = [...(heya.rikishiIds ?? []), star.id];
    },
  },
  {
    heyaId: "recruit_market",
    archetype: "strategist",
    traits: { starBias: 0.7 },
    perception: { rosterStrengthBand: "competitive", rosterSize: 10, runwayBand: "secure" },
    league: { topRecruitAvailable: true },
  },
  {
    heyaId: "crown_defense",
    archetype: "traditionalist",
    traits: { starBias: 0.7 },
    perception: { rosterStrengthBand: "strong" },
    setupWorld: (world, heya) => {
      const champ = createRikishiFixture("reigning_champ", { heyaId: heya.id, rank: "yokozuna", division: "makuuchi" });
      world.rikishi.set(champ.id, champ);
      heya.rikishiIds = [...(heya.rikishiIds ?? []), champ.id];
      world.history.ledger = [{ yusho: "reigning_champ" } as never];
    },
  },
  {
    heyaId: "faction_contest",
    archetype: "strategist",
    traits: { starBias: 0.8 },
    perception: { runwayBand: "secure" },
    heyaOverrides: { ichimon: "dewanoumi", politicalCapital: 50 },
    league: {
      ichimonLeaders: { dewanoumi: { heyaId: "other_heya", capitalBand: "modest" } },
    },
  },
  {
    heyaId: "pipeline_build",
    archetype: "scientist",
    traits: { patience: 0.3 },
    // no recruit on the market — the blitz loses its +25 leg (45) while the
    // pipeline keeps weak+small+no-academy+comfortable (60); rebuilding is
    // capped at 50 by the scientist archetype and low patience.
    perception: { rosterStrengthBand: "weak", rosterSize: 9, runwayBand: "comfortable" },
  },
  {
    heyaId: "true_rest",
    archetype: "traditionalist",
    perception: { runwayBand: "secure", rosterStrengthBand: "competitive", rosterSize: 24 },
  },
];

function defaultTraits(overrides: FixtureSpec["traits"] = {}) {
  return {
    aggression: 0.5,
    patience: 0.5,
    starBias: 0.5,
    riskTolerance: 0.5,
    welfareSensitivity: 0.5,
    mediaSavvy: 0.5,
    rivalrySensitivity: 0.5,
    youthFocus: 0.5,
    economicPrudence: 0.5,
    traditionAdherence: 0.5,
    volatility: 0.5,
    ...overrides,
  } as never;
}

export function buildDiversePlanningFixtures(): Array<{ ctx: AIContext; heyaId: string }> {
  // One shared world — fixtures are independent situations by construction
  // (each spec's discriminating inputs live in its own heya/perception/league
  // channels; the world-level reads — kadoban table, ledger — are written
  // per-fixture keys that only that fixture's roster references).
  const world = createWorldFixture({ week: 10, year: 1 });
  const fixtures: Array<{ ctx: AIContext; heyaId: string }> = [];

  for (const spec of SPECS) {
    const heya = createHeyaFixture(spec.heyaId, {
      funds: 100_000_000,
      rikishiIds: [],
      ...(spec.heyaOverrides ?? {}),
    } as never) as Heya;
    world.heyas.set(heya.id, heya);
    spec.setupWorld?.(world, heya);

    const ctx: AIContext = {
      world,
      heyaId: heya.id,
      oyakata: {
        id: `${spec.heyaId}_oya`,
        archetype: spec.archetype,
        traits: defaultTraits(spec.traits),
      },
      perception: basePerception(heya.id, spec.perception),
      leaguePerception: baseLeague(spec.league),
      memory: {
        observations: [],
        coreDirectives: [],
        lastConsolidationTick: 0,
        planHistory: [],
        decisionHistory: [],
        opponentModels: {},
      } as never,
    };
    fixtures.push({ ctx, heyaId: heya.id });
  }
  return fixtures;
}

// type usage anchor — keeps the Rikishi import live for fixture evolution
export type { Rikishi };
