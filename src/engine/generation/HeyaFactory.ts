/**
 * src/engine/generation/HeyaFactory.ts
 * =============================================
 * Heya and oyakata creation logic.
 * Extracted from WorldFactory.ts for SRP separation.
 */

import { SeededRNG, rngFromSeed } from "@/engine/core/rng";
import { Heya } from "@/engine/types/heya";
import { Oyakata, OyakataArchetype } from "@/engine/types/oyakata";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";
import { generateOyakataName } from "@/engine/shikona/oyakataNames";
import { seededPick } from "@/engine/utils/random";
import { generateOyakata } from "@/engine/npc/personas/oyakataPersonalities";
import { generateAvatarIdentity } from "@/engine/generation/avatarGenerator";
import { HEYA_SIGNATURE_PREFIXES, extractPrefixFromShikona } from "@/engine/shikona/heyaPrefixes";
import { WorldState } from "@/engine/types/world";
import { civilDaysInMonth, type CivilDate } from "@/engine/calendar/civilDate";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import { FOUNDING_SEED_FUNDS, HEYA_COUNT_CAP } from "@/constants/engine/economic";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import {
  OYAKATA_BASE_AGE,
  OYAKATA_AGE_RANGE,
  HEYA_REPUTATION_BASE,
  HEYA_REPUTATION_TIER_MULTIPLIER,
  HEYA_PRESTIGE_BASE,
  HEYA_PRESTIGE_TIER_MULTIPLIER,
  HEYA_FUNDS_ELITE,
  HEYA_FUNDS_STANDARD,
  HEYA_WELFARE_RISK_DEFAULT,
  HEYA_FACILITIES_DEFAULT,
  HEYA_POLITICAL_CAPITAL_DEFAULT,
  HEYA_STATURE_TIER_LEGENDARY,
  HEYA_STATURE_TIER_POWERFUL,
  HEYA_STATURE_TIER_ESTABLISHED,
  HEYA_STATURE_TIER_REBUILDING,
  HEYA_STATURE_TIER_FRAGILE,
  HEYA_ELITE_TIER_THRESHOLD,
  HEYA_ICHIMON,
  HEYA_ROSTER_TARGETS,
  ROSTER_TARGET_BY_STATURE,
} from "@/constants/engine/generation";

/**
 * Plausible founding-year ranges by stature band. Non-overlapping so band
 * seniority ordering is structural, not statistical. The genesis stables
 * predate the 2026 start; mid-game foundings stamp the real world.year
 * instead (foundStable / retiree conversion paths).
 */
const FOUNDING_YEAR_RANGE_BY_STATURE: Record<NonNullable<Heya["statureBand"]>, [number, number]> = {
  legendary: [1810, 1900],
  powerful: [1901, 1935],
  established: [1936, 1965],
  rebuilding: [1966, 1985],
  fragile: [1986, 2005],
  new: [2006, 2024],
};

/**
 * Genesis facility level scaled to roster footprint: small stables occupy
 * modest buildings, big stables run full halls. Floor keeps every stable
 * minimally functional; cap preserves the elite stables' investment edge.
 */
function genesisFacilityLevel(rosterTarget: number): number {
  return Math.min(HEYA_FACILITIES_DEFAULT, Math.max(25, 18 + rosterTarget));
}

/** Pure name hash — must NOT touch the rng stream or worldgen determinism shifts. */
function stableNameHash(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Deterministic founding year for a genesis stable — a pure function of the
 * stable's name and stature band, so every seed founds the same stable in
 * the same year and no rng draw is consumed.
 */
export function foundingYearForGenesisStable(
  name: string,
  band: NonNullable<Heya["statureBand"]>
): number {
  const [lo, hi] = FOUNDING_YEAR_RANGE_BY_STATURE[band];
  return lo + (stableNameHash(name) % (hi - lo + 1));
}

/** Deterministic genesis founding anniversary. Pre-1873 dates are fictional
 * proleptic-Gregorian observance dates, explicitly not historical claims. */
export function foundingDateForGenesisStable(
  name: string,
  band: NonNullable<Heya["statureBand"]>
): CivilDate {
  const year = foundingYearForGenesisStable(name, band);
  const hash = stableNameHash(`${name}:anniversary`);
  const month = 1 + (hash % 12);
  const day = 1 + (Math.floor(hash / 12) % civilDaysInMonth(month, year));
  return { year, month, day };
}

export function createHeyaWithOyakata(args: {
  id: string;
  name: string;
  rng: SeededRNG;
  tier: number;
}): { heya: Heya; oyakata: Oyakata } {
  const { id, name, rng, tier } = args;
  const oyakataId = rng.uuid("OY");
  const oyakataName = generateOyakataName(`${rng.seed}::oyakata::${oyakataId}`, rng);
  const archetype = seededPick(rng, [
    "traditionalist",
    "scientist",
    "gambler",
    "nurturer",
    "tyrant",
    "strategist",
  ]) as OyakataArchetype;
  const age = OYAKATA_BASE_AGE + rng.int(0, OYAKATA_AGE_RANGE);

  const oyakata = generateOyakata(
    oyakataId,
    id,
    oyakataName,
    age,
    archetype,
    undefined,
    undefined,
    undefined,
    tier
  );

  oyakata.avatarConfig = generateAvatarIdentity({
    seed: oyakataId,
    nationality: "Japan",
    role: "oyakata",
  });

  const shikonaPrefix =
    HEYA_SIGNATURE_PREFIXES[name] ??
    (oyakata.formerShikona ? extractPrefixFromShikona(oyakata.formerShikona) : undefined);

  const statureBand: Heya["statureBand"] =
    tier < HEYA_STATURE_TIER_LEGENDARY
      ? "legendary"
      : tier < HEYA_STATURE_TIER_POWERFUL
        ? "powerful"
        : tier < HEYA_STATURE_TIER_ESTABLISHED
          ? "established"
          : tier < HEYA_STATURE_TIER_REBUILDING
            ? "rebuilding"
            : tier < HEYA_STATURE_TIER_FRAGILE
              ? "fragile"
              : "new";

  const heya: Heya = {
    id,
    name,
    oyakataId,
    shikonaPrefix,
    statureBand,
    // Real per-stable roster size (JSA 2026) — a founded stable falls back
    // to its stature band's target.
    rosterTarget: HEYA_ROSTER_TARGETS[name] ?? ROSTER_TARGET_BY_STATURE[statureBand],
    foundedYear: foundingYearForGenesisStable(name, statureBand),
    foundedDate: foundingDateForGenesisStable(name, statureBand),
    foundingProvenance: "genesis_fictional",
    prestigeBand: tier < HEYA_ELITE_TIER_THRESHOLD ? "elite" : "respected",
    facilitiesBand: "adequate",
    koenkaiBand: "moderate",
    runwayBand: "secure",
    reputation: HEYA_REPUTATION_BASE - tier * HEYA_REPUTATION_TIER_MULTIPLIER,
    prestige: HEYA_PRESTIGE_BASE - tier * HEYA_PRESTIGE_TIER_MULTIPLIER,
    funds: tier < HEYA_ELITE_TIER_THRESHOLD ? HEYA_FUNDS_ELITE : HEYA_FUNDS_STANDARD,
    scandalScore: 0,
    governanceStatus: "good_standing",
    welfareState: {
      welfareRisk: HEYA_WELFARE_RISK_DEFAULT,
      activeDiet: "maintenance",
      complianceState: "compliant",
      weeksInState: 0,
      lastReviewedWeek: 0,
    },
    facilities: {
      // Scaled to roster footprint: a 7-man stable occupies one modest
      // building, not a 30-man hall — the uniform default charged every
      // genesis stable big-stable upkeep regardless of size (25-yr
      // diagnostic: development stables structurally insolvent in year 1).
      training: genesisFacilityLevel(
        HEYA_ROSTER_TARGETS[name] ?? ROSTER_TARGET_BY_STATURE[statureBand]
      ),
      recovery: genesisFacilityLevel(
        HEYA_ROSTER_TARGETS[name] ?? ROSTER_TARGET_BY_STATURE[statureBand]
      ),
      nutrition: genesisFacilityLevel(
        HEYA_ROSTER_TARGETS[name] ?? ROSTER_TARGET_BY_STATURE[statureBand]
      ),
    },
    riskIndicators: { financial: false, governance: false, rivalry: false },
    // W6.5: every stable is founded with a training culture derived from the
    // founder's archetype. The deviation texture draws from a NAMESPACED
    // stream — never the shared genesis sequence — so culture assignment
    // cannot permute downstream placement draws (determinism-surface hygiene).
    trainingPhilosophy: TrainingPhilosophyService.foundingPhilosophyForArchetype(
      archetype,
      rngFromSeed(rng.seed, "training-culture", id)
    ),
    // Real 2026 clan membership is fixed per stable (17/14/5/5/4), not a
    // coin flip — unknown names (founded stables) draw a random clan.
    ichimon:
      HEYA_ICHIMON[name] ??
      seededPick(rng, ["Dewanoumi", "Nishonoseki", "Takasago", "Tokitsukaze", "Isegahama"]),
    politicalCapital: HEYA_POLITICAL_CAPITAL_DEFAULT,
    location: "Tokyo",
    // The genesis master opens tenure 1 — the legacy tree tracks every
    // holder of the chair from world creation forward.
    lineage: [
      {
        oyakataId,
        name: oyakata.name,
        generation: 1,
        startYear: DEFAULT_START_YEAR,
        achievements: {
          titlesWon: 0,
          rekishiProducedCount: 0,
          sekitoriCount: 0,
          specialAwards: [],
        },
        notes: "Founding master",
      },
    ],
    historicalYusho: 0,
  };

  return { heya, oyakata };
}

export function foundStable(
  world: WorldState,
  oyakataId: string,
  name: string,
  rng: SeededRNG,
  opts?: { parentHeyaId?: string }
): { heya: Heya } | null {
  if (world.heyas.size >= HEYA_COUNT_CAP) return null;
  const id = rng.uuid("HY");
  const { heya } = createHeyaWithOyakata({ id, name, rng, tier: 0.9 });
  heya.oyakataId = oyakataId;
  heya.funds = FOUNDING_SEED_FUNDS;
  heya.statureBand = "new";
  heya.foundedYear = world.year;
  heya.foundedDate = getWorldCivilDate(world);
  heya.foundingProvenance = opts?.parentHeyaId ? "in_game_branch" : "in_game_founding";
  heya.prestigeBand = "modest";
  heya.rikishiIds = [];
  // JSA branch model: a new stable is a dokuritsu branch of the founder's
  // parent stable — it inherits the parent's ichimon (mutual-aid + voting
  // bloc membership follows lineage) and records the branch link.
  const parent = opts?.parentHeyaId ? world.heyas.get(opts.parentHeyaId) : undefined;
  if (parent?.ichimon) heya.ichimon = parent.ichimon;
  if (opts?.parentHeyaId) heya.branchedFromHeyaId = opts.parentHeyaId;
  // A branch inherits the parent's foreign-pipeline flag — the founding
  // master brings the relationships that made the parent a pipeline stable.
  if (parent?.hadForeigner) heya.hadForeigner = true;
  // The founder opens tenure 1 on the new stable's ledger.
  heya.lineage = [
    {
      oyakataId,
      name: world.oyakata.get(oyakataId)?.name ?? oyakataId,
      generation: 1,
      startYear: world.year,
      achievements: {
        titlesWon: 0,
        rekishiProducedCount: 0,
        sekitoriCount: 0,
        specialAwards: [],
      },
      notes: "Founding master",
    },
  ];
  return { heya };
}

export function createStables(worldRng: SeededRNG): {
  heyaMap: Map<string, Heya>;
  oyakataMap: Map<string, Oyakata>;
} {
  const heyaMap = new Map<string, Heya>();
  const oyakataMap = new Map<string, Oyakata>();

  // The real 45 active stables (JSA, 2026 season), ordered by stature so
  // the index-derived tier bands land on the right rooms — list position
  // drives statureBand, which in turn weights the prestige roster pull
  // (band^2+4) and prestige/reputation/funds in createHeyaWithOyakata.
  const HEYA_NAMES = [
    // legendary (tier < 0.1) — the powerhouse rooms
    "Isegahama",
    "Takasago",
    "Sakaigawa",
    "Tamanoi",
    "Nishonoseki",
    // powerful (tier < 0.25)
    "Oitekaze",
    "Kokonoe",
    "Takadagawa",
    "Kise",
    "Futagoyama",
    "Dewanoumi",
    // established (tier < 0.5) — incl. Hakkaku: small roster but the
    // chairman's stable carries real institutional weight
    "Kasugano",
    "Musashigawa",
    "Sadogatake",
    "Tatsunami",
    "Shibatayama",
    "Asakayama",
    "Tagonoura",
    "Naruto",
    "Hakkaku",
    "Ajigawa",
    "Fujishima",
    // rebuilding (tier < 0.7)
    "Tokitsukaze",
    "Onoe",
    "Kataonami",
    "Shikihide",
    "Yamahibiki",
    "Otowayama",
    "Ikazuchi",
    "Hanaregoma",
    "Hidenoyama",
    // fragile (tier < 0.85)
    "Minato",
    "Minatogawa",
    "Nishiiwa",
    "Onomatsu",
    "Oshiogawa",
    "Arashio",
    "Isenoumi",
    // new (rest) — recent foundings and the smallest rooms
    "Nakamura",
    "Takekuma",
    "Tokiwayama",
    "Oshima",
    "Asahiyama",
    "Nishikido",
    "Shikoroyama",
  ];

  HEYA_NAMES.forEach((name, i) => {
    const id = worldRng.uuid("HY");
    const tier = i / HEYA_NAMES.length;
    const { heya, oyakata } = createHeyaWithOyakata({ id, name, rng: worldRng, tier });
    heyaMap.set(id, heya);
    oyakataMap.set(oyakata.id, oyakata);
    heya.rikishiIds = [];
  });

  return { heyaMap, oyakataMap };
}
