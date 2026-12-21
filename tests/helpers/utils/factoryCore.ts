import type { Rikishi, RikishiStats } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import { mergeFixture, type FixtureOverrides } from "@tests/helpers/utils/fixtureOverrides";

/**
 * Canonical unified factory core — the migration TARGET for test fixtures.
 *
 * The unified default profile is the deliberate per-field choice documented
 * in docs/audit/test-factory-architecture-decision.md: production-shaped
 * neutral values (hybrid archetype 25/25/25/25, stamina 100 un-fatigued,
 * condition 100 unimpaired, motivation 50 neutral, zeroed career record,
 * no basho state). Neither legacy facade (MockFactory.createRikishi,
 * tests/unit/engine/utils.ts mockRikishi) matches it exactly — they remain
 * behavior-preserved during the consumer-migration program with their own
 * characterization pins, and are deleted when migration completes.
 *
 * Consumer-migration rule: tests that depended on a legacy default write
 * that value explicitly as an override when moving to this core — the
 * test's actual requirement becomes visible, which is the honesty upgrade.
 */

function baseStats(): RikishiStats {
  return {
    power: 50,
    speed: 50,
    technique: 50,
    balance: 50,
    weight: 140,
    stamina: 100,
    mental: 50,
    adaptability: 50,
    experience: 50,
    aggression: 50,
    achievements: {
      kinboshiEarned: 0,
      ginboshiEarned: 0,
      kinboshiConceded: 0,
      ginboshiConceded: 0,
      mochikyukinPoints: 0,
      specialPrizes: { shukunSho: 0, kantoSho: 0, ginoSho: 0 },
    },
  } as RikishiStats;
}

/**
 * Construct a type-complete Rikishi on the unified default profile, with
 * `mergeFixture` deep-merge override algebra throughout: nested partial
 * overrides compose with sibling defaults, arrays/class instances replace,
 * explicit `undefined` clears.
 */
export function createRikishiFixture(
  id: string,
  overrides: FixtureOverrides<Rikishi> = {}
): Rikishi {
  const stats = baseStats();

  const base = {
    id,
    shikona: `Rikishi ${id}`,
    heyaId: `heya_${id}`,
    nationality: "Japan",
    birthYear: 2000,
    height: 180,
    weight: 140,
    momentum: 0,
    fatigue: 0,
    injured: false,
    injuryWeeksRemaining: 0,
    isKyujo: false,
    style: "oshi",
    combatProfile: {
      archetype: "hybrid",
      familyPreferences: { push: 25, belt: 25, trick: 25, speed: 25 },
      preferredGrip: "none",
      preferredGripDepth: "standard",
      statModifiers: {},
      counterFamily: "push",
      archetypeBehavior: {
        tachiaiSpeedBonus: 0,
        lateralMovementBonus: 0,
        edgeEscapeBonus: 0,
        beltTorqueBonus: 0,
        pushVelocityBonus: 0,
      },
    },
    archetypeEvidence: {
      push: { success: 0, fail: 0 },
      grapple: { success: 0, fail: 0 },
      evade: { success: 0, fail: 0 },
    },
    division: "makuuchi",
    rank: "maegashira",
    rankNumber: 1,
    side: "east",
    careerWins: 0,
    careerLosses: 0,
    careerAbsences: 0,
    makuuchiWins: 0,
    divisionRecords: {
      makuuchi: { wins: 0, losses: 0 },
      juryo: { wins: 0, losses: 0 },
      makushita: { wins: 0, losses: 0 },
      sandanme: { wins: 0, losses: 0 },
      jonidan: { wins: 0, losses: 0 },
      jonokuchi: { wins: 0, losses: 0 },
    },
    consecutiveYusho: 0,
    careerHistory: [],
    milestones: [],
    heyaHistory: [],
    lineage: {},
    h2h: {},
    history: [],
    favoredKimarite: [],
    weakAgainstStyles: [],
    stats,
    personalityTraits: [],
    condition: 100,
    motivation: 50,
    behavior: { discipline: 50, mediaSavvy: 50, stress: 0 },
  } as Rikishi;

  // Potential ceiling embeds the PRE-OVERRIDE base stats — user stat
  // overrides never reach it (current behavior in both legacy facades,
  // preserved deliberately: the ceiling is a property of the body, not
  // of the test's current-stat scenario).
  type RikishiPotentialShape = NonNullable<Rikishi["potential"]>;
  const basePotential: RikishiPotentialShape = {
    stats,
    heightCm: 180,
    weightKg: 140,
    developmentSpeed: 1,
    peakAgeOffset: 0,
    ceilingFraction: 1,
    profile: "standard",
  };
  const withPotential =
    overrides.potential === undefined
      ? overrides
      : {
          ...overrides,
          potential: mergeFixture<RikishiPotentialShape>(basePotential, overrides.potential),
        };

  type RikishiEconomicsShape = NonNullable<Rikishi["economics"]>;
  const baseEconomics: RikishiEconomicsShape = {
    cash: 0,
    retirementFund: 0,
    careerKenshoWon: 0,
    kinboshiCount: 0,
    totalEarnings: 0,
    currentBashoEarnings: 0,
    popularity: 50,
  };
  const mergedOverrides =
    withPotential.economics === undefined
      ? withPotential
      : {
          ...withPotential,
          economics: mergeFixture<RikishiEconomicsShape>(baseEconomics, withPotential.economics),
        };

  return mergeFixture<Rikishi>(base, mergedOverrides);
}

/**
 * Construct a type-complete Heya on the unified neutral profile.
 *
 * Unified-default choices, evidence-grounded:
 * - facilities 50/50/50: production genesis stables land in the 25-50 range
 *   (genesisFacilityLevel scales 18+rosterTarget capped at HEYA_FACILITIES_DEFAULT),
 *   so mid-scale is the representative neutral. MockFactory's 10/10/10 is a
 *   low-end outlier; utils happened to match but for no principled reason.
 * - riskIndicators omits the optional welfare key, matching production
 *   (HeyaFactory writes exactly financial/governance/rivalry).
 * - All five band fields + oyakataId + prestige present — the type-incomplete
 *   dishonesty of utils.makeMockHeya (hidden by `as Heya`) is extinguished.
 *
 * mergeFixture deep-merge algebra throughout: nested partial overrides compose
 * with sibling defaults — the shallow-spread destruction behavior of
 * utils.makeMockHeya does NOT exist here.
 */
export function createHeyaFixture(
  id: string,
  overrides: FixtureOverrides<Heya> = {}
): Heya {
  const base = {
    id,
    name: `Heya ${id}`,
    oyakataId: `oyakata_${id}`,
    rikishiIds: [],
    staffIds: [],
    statureBand: "established",
    prestigeBand: "respected",
    facilitiesBand: "adequate",
    koenkaiBand: "moderate",
    runwayBand: "comfortable",
    reputation: 50,
    prestige: 50,
    funds: 5_000_000,
    scandalScore: 0,
    governanceStatus: "good_standing",
    politicalCapital: 50,
    facilities: { training: 50, recovery: 50, nutrition: 50 },
    riskIndicators: { financial: false, governance: false, rivalry: false },
    lineage: [],
    historicalYusho: 0,
  } as Heya;
  return mergeFixture<Heya>(base, overrides);
}

