/**
 * rankHierarchy.ts — canonical rank hierarchy metadata.
 *
 * Relocated from engine/types/banzuke.ts (Wave 7): types modules are
 * type-only; data constants live in canonical domain modules.
 */
import type { Rank, RankInfo } from "@/engine/types/banzuke";

/** Canonical rank hierarchy metadata used for ordering and display. */
export const RANK_HIERARCHY: Record<Rank, RankInfo> = {
  yokozuna: {
    rank: "yokozuna",
    division: "makuuchi",
    nameJa: "横綱",
    tier: 1,
    salary: 3_000_000,
    isSanyaku: true,
    isSekitori: true,
    fightsPerBasho: 15,
  },
  ozeki: {
    rank: "ozeki",
    division: "makuuchi",
    nameJa: "大関",
    tier: 2,
    salary: 2_500_000,
    isSanyaku: true,
    isSekitori: true,
    fightsPerBasho: 15,
  },
  sekiwake: {
    rank: "sekiwake",
    division: "makuuchi",
    nameJa: "関脇",
    tier: 3,
    salary: 1_800_000,
    isSanyaku: true,
    isSekitori: true,
    fightsPerBasho: 15,
  },
  komusubi: {
    rank: "komusubi",
    division: "makuuchi",
    nameJa: "小結",
    tier: 4,
    // 三役 salary (komusubi is sanyaku, not hiramaku). This is the 2026
    // schedule — jsaSekitoriSalary() applies the 2027+ revision by year.
    salary: 1_800_000,
    isSanyaku: true,
    isSekitori: true,
    fightsPerBasho: 15,
  },
  maegashira: {
    rank: "maegashira",
    division: "makuuchi",
    nameJa: "前頭",
    tier: 5,
    salary: 1_400_000,
    isSanyaku: false,
    isSekitori: true,
    fightsPerBasho: 15,
  },
  juryo: {
    rank: "juryo",
    division: "juryo",
    nameJa: "十両",
    tier: 6,
    salary: 1_100_000,
    isSanyaku: false,
    isSekitori: true,
    fightsPerBasho: 15,
  },
  makushita: {
    rank: "makushita",
    division: "makushita",
    nameJa: "幕下",
    tier: 7,
    salary: 0,
    isSanyaku: false,
    isSekitori: false,
    fightsPerBasho: 7,
  },
  sandanme: {
    rank: "sandanme",
    division: "sandanme",
    nameJa: "三段目",
    tier: 8,
    salary: 0,
    isSanyaku: false,
    isSekitori: false,
    fightsPerBasho: 7,
  },
  jonidan: {
    rank: "jonidan",
    division: "jonidan",
    nameJa: "序二段",
    tier: 9,
    salary: 0,
    isSanyaku: false,
    isSekitori: false,
    fightsPerBasho: 7,
  },
  jonokuchi: {
    rank: "jonokuchi",
    division: "jonokuchi",
    nameJa: "序ノ口",
    tier: 10,
    salary: 0,
    isSanyaku: false,
    isSekitori: false,
    fightsPerBasho: 7,
  },
};

/**
 * Canonical division ordering, highest to lowest.
 *
 * The single source for division iteration order — before Wave 8, five
 * consumers hand-rolled this array and one component re-defined the label
 * map. Division order is domain truth: it derives from the hierarchy
 * above and must never drift between engine, presenters, and UI.
 */
export const DIVISION_ORDER = [
  "makuuchi",
  "juryo",
  "makushita",
  "sandanme",
  "jonidan",
  "jonokuchi",
] as const satisfies readonly import("@/engine/types/banzuke").Division[];

/**
 * The division a bout counts against for metagame measurement: the higher of
 * the two participants' divisions. A juryo call-up fighting in makuuchi
 * shapes the makuuchi metagame, not juryo's. Undefined when neither
 * participant has a division (e.g. unranked maezumo recruits).
 */
export function higherDivision(
  a: import("@/engine/types/banzuke").Division | undefined,
  b: import("@/engine/types/banzuke").Division | undefined
): import("@/engine/types/banzuke").Division | undefined {
  if (!a) return b;
  if (!b) return a;
  return DIVISION_ORDER.indexOf(a) <= DIVISION_ORDER.indexOf(b) ? a : b;
}

/** Canonical English display labels for divisions. */
export const DIVISION_LABELS: Record<import("@/engine/types/banzuke").Division, string> = {
  makuuchi: "Makuuchi",
  juryo: "Juryo",
  makushita: "Makushita",
  sandanme: "Sandanme",
  jonidan: "Jonidan",
  jonokuchi: "Jonokuchi",
};
