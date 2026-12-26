// oyakataPersonalities.ts
// Defines the archetypes and traits for NPC Managers.
// Used to generate diverse and believing opponents.

import { rngFromSeed, SeededRNG } from "@/engine/core/rng";
import type { Oyakata, OyakataArchetype, OyakataMood } from "@/engine/types/oyakata";
import {
  LEGENDARY_YOKOZUNA_THRESHOLD,
  LEGENDARY_OZEKI_THRESHOLD,
  LEGENDARY_SANYAKU_THRESHOLD,
  POWERFUL_YOKOZUNA_THRESHOLD,
  POWERFUL_OZEKI_THRESHOLD,
  POWERFUL_SANYAKU_THRESHOLD,
  ESTABLISHED_YOKOZUNA_THRESHOLD,
  ESTABLISHED_OZEKI_THRESHOLD,
  ESTABLISHED_SANYAKU_THRESHOLD,
  ESTABLISHED_MAEGASHIRA_THRESHOLD,
  SAN_YAKU_BOOL_CHANCE,
  MAX_YEARS_IN_CHARGE,
  DEFAULT_HEYA_TIER,
} from "@/constants/engine/npcStrategy";
import {
  generateAnchoredTraits,
  applyCareerInheritance,
  selectSuccessionArchetype,
  rollManagerQuirks,
  generateRivalrySensitivity,
  type InheritanceEvidence,
} from "@/engine/npc/cognition/managerGeneration";

const ARCHETYPE_DESCRIPTIONS: Record<OyakataArchetype, string> = {
  traditionalist:
    "Believes in spirit, endless repetition, and yotsu-sumo. Dislikes modern sports science.",
  scientist: "Analytic approach. Values rest, nutrition, and data over blind tradition.",
  gambler: "High risk, high reward. Pushes rikishi to the breaking point for glory.",
  nurturer: "Protects their wrestlers like family. Produces long careers but few superstars.",
  tyrant: "Rules through fear. Demands victory at any cost. High turnover rate.",
  strategist: "Balanced and cunning. Adapts training to the current meta.",
  strict: "Demands absolute discipline and adherence to strict protocols. No excuses.",
  indulgent: "Very lenient with rikishi. Prioritizes happiness over results.",
};

const FORMER_SHIKONA_SUFFIXES = ["yama", "gawa", "fuji", "umi", "kuni", "hime", "maru", "ryu"];
const FORMER_SHIKONA_PREFIXES = ["Taka", "Waka", "Koto", "Tochi", "Chiyo", "Hoku", "Asa", "Tera"];

/**
 * Pick unique items from a pool using RNG.
 * Randomly selects the specified number of unique items from the pool.
 *
 * @param {{ next: () => number }} rng - The RNG instance.
 * @param {readonly T[]} items - The pool of items to select from.
 * @param {number} count - The number of unique items to select.
 * @returns {T[]} Array of unique selected items.
 */
export function pickUnique<T>(
  rng: { next: () => number },
  items: readonly T[],
  count: number
): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (pool.length && out.length < count) {
    const idx = Math.floor(rng.next() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

/**
 * Generates a deterministic former-rikishi shikona from a seed string.
 */
function generateRandomShikona(seed: string): string {
  // Simple deterministic generation based on seed length/chars
  const preIdx = seed.charCodeAt(0) % FORMER_SHIKONA_PREFIXES.length;
  const sufIdx = seed.charCodeAt(seed.length - 1) % FORMER_SHIKONA_SUFFIXES.length;
  return FORMER_SHIKONA_PREFIXES[preIdx] + FORMER_SHIKONA_SUFFIXES[sufIdx];
}

/**
 * Generate realistic rank based on heya tier.
 */
function generateRankByTier(rng: SeededRNG, tier: number): string {
  const roll = rng.next();

  // Legendary heya (tier < 0.2): 40% yokozuna, 35% ozeki, 20% sekiwake/komusubi, 5% maegashira
  if (tier < 0.2) {
    if (roll < LEGENDARY_YOKOZUNA_THRESHOLD) return "Yokozuna";
    if (roll < LEGENDARY_OZEKI_THRESHOLD) return "Ozeki";
    if (roll < LEGENDARY_SANYAKU_THRESHOLD)
      return rng.bool(SAN_YAKU_BOOL_CHANCE) ? "Sekiwake" : "Komusubi";
    return "Maegashira";
  }

  // Powerful heya (tier < 0.5): 20% yokozuna, 35% ozeki, 30% sekiwake/komusubi, 15% maegashira
  if (tier < 0.5) {
    if (roll < POWERFUL_YOKOZUNA_THRESHOLD) return "Yokozuna";
    if (roll < POWERFUL_OZEKI_THRESHOLD) return "Ozeki";
    if (roll < POWERFUL_SANYAKU_THRESHOLD)
      return rng.bool(SAN_YAKU_BOOL_CHANCE) ? "Sekiwake" : "Komusubi";
    return "Maegashira";
  }

  // Established heya (tier >= 0.5): 5% yokozuna, 15% ozeki, 40% sekiwake/komusubi, 30% maegashira, 10% juryo
  if (roll < ESTABLISHED_YOKOZUNA_THRESHOLD) return "Yokozuna";
  if (roll < ESTABLISHED_OZEKI_THRESHOLD) return "Ozeki";
  if (roll < ESTABLISHED_SANYAKU_THRESHOLD)
    return rng.bool(SAN_YAKU_BOOL_CHANCE) ? "Sekiwake" : "Komusubi";
  if (roll < ESTABLISHED_MAEGASHIRA_THRESHOLD) return "Maegashira";
  return "Juryo";
}

/**
 * Generates an oyakata persona on the canonical 16-trait schema (C1/C1a).
 * Career evidence — when supplied by conversion paths — shapes traits through
 * the same inheritance deltas succession uses (C1b), so careers shape every
 * manager canonically rather than only promoted insiders.
 *
 * @param inheritance - Optional career/predecessor evidence (C1b.2 deltas).
 * @param formerRank - Optional former rank (from retiring rikishi).
 * @param formerShikona - Optional former shikona (from retiring rikishi).
 * @param heyaTier - Optional heya tier for realistic rank distribution.
 */
export function generateOyakata(
  id: string,
  heyaId: string,
  name: string,
  age: number,
  archetype?: OyakataArchetype,
  inheritance?: InheritanceEvidence,
  formerRank?: string,
  formerShikona?: string,
  heyaTier?: number
): Oyakata {
  const rng = rngFromSeed(id, "oyakata", "personality");

  const type =
    archetype ??
    selectSuccessionArchetype(rng, undefined, {
      injuryProne:
        inheritance !== undefined &&
        (inheritance.careerInjuries >= 3 ||
          inheritance.retiringWithActiveInjury ||
          inheritance.consecutiveKyujo >= 1),
      peakIsYokozunaOrOzeki: inheritance?.peakIsYokozunaOrOzeki ?? false,
      predecessorMajorScandals: inheritance?.predecessorTenure?.majorScandals ?? 0,
    });

  const anchored = generateAnchoredTraits(rng, type);
  const traits = inheritance ? applyCareerInheritance(anchored, inheritance) : anchored;

  const rivalrySensitivity = generateRivalrySensitivity(rng, false);
  const quirkIds = rollManagerQuirks(rng, type);

  // Initialize mood
  const mood: OyakataMood = "content";

  // Initialize memory
  const memory = {
    observations: [],
    coreDirectives: [`Maintain the excellence of stable`, `Prioritize ${type} values`],
    lastConsolidationTick: 0,
    planHistory: [],
    decisionHistory: [],
    opponentModels: {},
  };

  // Determine highest rank: use provided formerRank, or generate based on tier
  const highestRank = formerRank || generateRankByTier(rng, heyaTier ?? DEFAULT_HEYA_TIER);

  // Determine former shikona: use provided formerShikona, or generate randomly
  const finalFormerShikona = formerShikona || generateRandomShikona(id);

  return {
    id,
    heyaId,
    name,
    shikona: name,
    age,
    archetype: type,
    traits,
    rivalrySensitivity,
    quirks: quirkIds,
    mood,
    memory,
    formerShikona: finalFormerShikona,
    highestRank,
    yearsInCharge: rng.int(1, MAX_YEARS_IN_CHARGE),
  };
}

/**
 * Returns the human-readable description for an oyakata archetype.
 */
export function getArchetypeDescription(type: OyakataArchetype): string {
  return ARCHETYPE_DESCRIPTIONS[type];
}
