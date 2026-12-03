/**
 * Banzuke template and quota machinery.
 *
 * Extracted from banzukeOps.ts in the Wave 6 monolith split — the quota
 * responsibility: division slot templates, jonokuchi tail extension/capping,
 * overflow banzuke-gai marking, and the hard quota assertion. Division quotas
 * are FIXED — the sheet always publishes full. Leaf-ward by construction:
 * called BY updateBanzuke orchestration, never calling back. Guarded by
 * divisionQuota/capacity/sekitoriBoundary/banzukeGai hard-rule suites.
 */

import {
  RANK_HIERARCHY,
  type BanzukeEntry,
  type BashoPerformance,
  type MovementEvent,
} from "@/engine/types/banzuke";
import {
  formatRank,
} from "@/engine/banzuke/banzukeHelpers";
import {
  DIVISION_QUOTA,
  JONIDAN_MAX,
  JONOKUCHI_MIN,
} from "@/constants/engine/banzuke";
import { buildFullSlotTemplate } from "@/engine/banzuke/banzukeTemplate";
import type { ScoredCandidate } from "./banzukeScoring";
import type { BanzukeUpdateResult } from "./banzukeOps";

const SLOT_TIER_BY_DIVISION: Record<string, number> = {
  makuuchi: 5,
  juryo: 6,
  makushita: 7,
  sandanme: 8,
};


/**
 * Dynamic division capacity: scale lower divisions to the active field so no
 * rikishi is frozen out of the banzuke. Makuuchi (42) and juryo (28) are fixed
 * (sekitori tiers); the remaining population is distributed across makushita,
 * sandanme, jonidan, and jonokuchi (the overflow safety net).
 */
export function computeDivisionTemplate(
  currentBanzuke: BanzukeEntry[],
  sanyakuCounts: ReturnType<typeof computeVariableSanyakuCounts>,
  maxJonokuchiSlots?: number
): ReturnType<typeof buildFullSlotTemplate> {
  const fieldSize = currentBanzuke.length;
  const elite = DIVISION_QUOTA.makuuchi + DIVISION_QUOTA.juryo;
  const lowerPopulation = Math.max(0, fieldSize - elite);
  // FIXED membership per the real banzuke — these print at quota every
  // time; the promotion bar flexes to meet them, never the reverse.
  const makushita = DIVISION_QUOTA.makushita;
  const sandanme = DIVISION_QUOTA.sandanme;
  // Jonidan is UNFIXED (usually the largest division, ~200–250);
  // jonokuchi is the unprinted valve absorbing the rest (~40–90 real).
  const jonidan = Math.min(
    JONIDAN_MAX,
    Math.max(0, lowerPopulation - makushita - sandanme - JONOKUCHI_MIN)
  );
  const uncappedJonokuchi = Math.max(
    JONOKUCHI_MIN,
    lowerPopulation - (makushita + sandanme + jonidan)
  );
  const jonokuchi =
    maxJonokuchiSlots !== undefined
      ? Math.max(0, Math.min(uncappedJonokuchi, maxJonokuchiSlots))
      : uncappedJonokuchi;
  return buildFullSlotTemplate(sanyakuCounts, {
    makuuchi: DIVISION_QUOTA.makuuchi,
    juryo: DIVISION_QUOTA.juryo,
    makushita,
    sandanme,
    jonidan,
    jonokuchi,
  });
}

/**
 * Appends `count` extra jonokuchi tail slots to a slot template —
 * numbering continues from the last printed jonokuchi rank. Jonokuchi
 * is unprinted in real banzuke, so the tail is the only division that
 * can absorb demand without falsifying the sheet.
 */
export function extendJonokuchiTail(
  fullTemplate: ReturnType<typeof buildFullSlotTemplate>,
  count: number
): ReturnType<typeof buildFullSlotTemplate> {
  const template = [...fullTemplate];
  let jkNum = 0;
  for (const s of fullTemplate) {
    if (s.position.rank === "jonokuchi") {
      jkNum = Math.max(jkNum, s.position.rankNumber ?? 0);
    }
  }
  let side: "east" | "west" = "east";
  for (let i = 0; i < count; i++) {
    jkNum++;
    template.push({
      division: "jonokuchi",
      position: { rank: "jonokuchi", rankNumber: jkNum, side },
    });
    side = side === "east" ? "west" : "east";
  }
  return template;
}

/**
 * Applies the jonokuchi slot cap: scored candidates past the cap are
 * ejected to banzuke-gai as division overflow rather than occupying
 * tail slots (used by intake-controlled publishing paths).
 */
export function trimJonokuchiOverCap(
  scoredAll: ScoredCandidate[],
  maxJonokuchiSlots: number,
  banzukeGai: string[],
  banzukeGaiReasons: Record<string, "kyujo" | "overflow">,
  banzukeGaiEvents: MovementEvent[]
): ScoredCandidate[] {
  const jkTier = RANK_HIERARCHY.jonokuchi.tier;
  const scored: ScoredCandidate[] = [];
  let jkCount = 0;
  for (const s of scoredAll) {
    if (s.eligibleBestTier >= jkTier) {
      jkCount++;
      if (jkCount > maxJonokuchiSlots) {
        banzukeGai.push(s.entry.rikishiId);
        banzukeGaiReasons[s.entry.rikishiId] = "overflow";
        const from = `${s.entry.division}:${formatRank(s.entry.position)}`;
        banzukeGaiEvents.push({
          rikishiId: s.entry.rikishiId,
          from,
          to: "banzuke-gai",
          kind: "demotion",
          description: `Demoted: ${from} → Banzuke-gai (division overflow)`,
        });
        continue;
      }
    }
    scored.push(s);
  }
  return scored;
}

/** Marks scored candidates who received no slot as banzuke-gai overflow. */
export function markOverflowBanzukeGai(
  assigned: BanzukeEntry[],
  scored: ScoredCandidate[],
  banzukeGai: string[],
  banzukeGaiReasons: Record<string, "kyujo" | "overflow">,
  banzukeGaiEvents: MovementEvent[]
): void {
  if (assigned.length >= scored.length) return;
  const assignedIds = new Set(assigned.map((a) => a.rikishiId));
  for (const s of scored) {
    if (assignedIds.has(s.entry.rikishiId)) continue;
    banzukeGai.push(s.entry.rikishiId);
    banzukeGaiReasons[s.entry.rikishiId] = "overflow";
    const from = `${s.entry.division}:${formatRank(s.entry.position)}`;
    banzukeGaiEvents.push({
      rikishiId: s.entry.rikishiId,
      from,
      to: "banzuke-gai",
      kind: "demotion",
      description: `Demoted: ${from} → Banzuke-gai (division overflow)`,
    });
  }
}

export function assertDivisionQuota(
  assigned: BanzukeEntry[],
  scored: ScoredCandidate[],
  perfById: Map<string, BashoPerformance>
): void {
  const seatedIds = new Set(assigned.map((a) => a.rikishiId));
  for (const division of ["makuuchi", "juryo", "makushita", "sandanme"] as const) {
    const actual = assigned.filter((e) => e.division === division).length;
    if (actual >= DIVISION_QUOTA[division]) continue;
    const tier = SLOT_TIER_BY_DIVISION[division];
    const legalLeftover = scored.filter((c) => {
      if (seatedIds.has(c.entry.rikishiId)) return false;
      const p = perfById.get(c.entry.rikishiId);
      const kyujo = (p?.absences ?? 0) > 0 && (p?.wins ?? 0) === 0;
      return !kyujo || c.eligibleBestTier <= tier;
    }).length;
    if (legalLeftover > 0) {
      throw new Error(
        `banzuke quota violated: ${division} published ${actual}/${DIVISION_QUOTA[division]} ` +
          `with ${legalLeftover} fillable bodies still unseated`
      );
    }
  }
}

/**
 * Computes the required counts for Sanyaku slots (Yokozuna, Ozeki, Sekiwake, Komusubi) based on performance.
 * Ensures a minimum of 2 for Ozeki, Sekiwake, and Komusubi.
 *
 * @param {BanzukeEntry[]} current - The current banzuke entries.
 * @param {Map<string, BashoPerformance>} perfById - Map of performances.
 * @param {Set<string>} demoted - Set of rikishi IDs who were demoted from Ozeki.
 * @returns {BanzukeUpdateResult["sanyakuCounts"]} The counts for each Sanyaku rank.
 */
export function computeVariableSanyakuCounts(
  current: BanzukeEntry[],
  perfById: Map<string, BashoPerformance>,
  demoted: Set<string>,
  reclaimable?: Set<string>
): BanzukeUpdateResult["sanyakuCounts"] {
  let yokozunaCount = 0;
  let promoteToYokozunaCount = 0;
  let ozekiNotDemotedCount = 0;
  let sekiwakePromoteCount = 0;
  let komusubiPromoteCount = 0;
  let maegashiraPromoteCount = 0;

  for (const e of current) {
    if (e.division !== "makuuchi") continue;

    const rank = e.position.rank;
    const perf = perfById.get(e.rikishiId);

    if (rank === "yokozuna") {
      yokozunaCount++;
    } else if (rank === "ozeki") {
      if (perf?.promoteToYokozuna) promoteToYokozunaCount++;
      if (!demoted.has(e.rikishiId)) ozekiNotDemotedCount++;
    } else if (rank === "sekiwake") {
      if ((perf?.wins ?? 0) >= 11) sekiwakePromoteCount++;
    } else if (rank === "komusubi") {
      if ((perf?.wins ?? 0) >= 10) komusubiPromoteCount++;
    } else if (rank === "maegashira") {
      if (perf?.yusho || ((e.position.rankNumber ?? 99) <= 4 && (perf?.wins ?? 0) >= 10)) {
        maegashiraPromoteCount++;
      }
    }
  }

  const yCount = Math.min(6, yokozunaCount + promoteToYokozunaCount);
  // Real rule (Makuuchi): "there must always be a minimum of two ōzeki
  // on the banzuke" — fulfilled by real ōzeki where they exist, else by
  // the yokozuna-ōzeki designation (Kakuryū '20, Terunofuji '23, Ōnosato
  // '25) or an expedited promotion the JSA would force through. The
  // SLOT minimum is hard; who holds it flexes.
  let oCount = Math.max(
    2,
    Math.min(4, ozekiNotDemotedCount + sekiwakePromoteCount + (reclaimable?.size ?? 0))
  );
  let sCount = Math.max(2, Math.min(6, 2 + demoted.size + komusubiPromoteCount));
  let kCount = Math.max(2, Math.min(6, 2 + maegashiraPromoteCount));

  // Balanced trim if needed
  while (yCount + oCount + sCount + kCount > 20) {
    if (kCount > 2) kCount--;
    else if (sCount > 2) sCount--;
    else if (oCount > 2) oCount--;
    else break;
  }

  return {
    yokozuna: yCount,
    ozeki: oCount,
    sekiwake: sCount,
    komusubi: kCount,
    maegashira: Math.max(0, 42 - (yCount + oCount + sCount + kCount)),
  };
}
