/**
 * Banzuke (Ranking) System — Modularized Version
 * This file serves as the main entry point for banzuke updates and ranking logic.
 */

import {
  RANK_HIERARCHY,
  type Division,
  type RankPosition,
  type BanzukeEntry,
  type BashoPerformance,
  type MovementEvent,
  type BanzukeSnapshot,
} from "@/engine/types/banzuke";
export type { BanzukeEntry, BashoPerformance };
import {
  isSanyakuRank,
  isYokozunaOrOzekiRank,
  isLowerSanyakuRank,
  isSekitoriDivision,
} from "@/constants/engine/rankDisplay";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";

interface BanzukeChange {
  rikishiId: string;
  oldPosition: RankPosition | null;
  newPosition: RankPosition;
  change: "up" | "down" | "none" | "new";
}

// Re-export helpers and local logic

import {
  formatRank,
} from "@/engine/banzuke/banzukeHelpers";
import type { WorldState } from "@/engine/types/world";
import { getOzekiStatus, type OzekiKadobanMap } from "@/engine/banzuke/ozekiLogic";
import type { CommitteeDecision } from "@/engine/committee/committee";
import { toKeyedMap } from "@/engine/utils/index";
import {
  scoreBanzukeCandidates,
  assignBanzukeSlots,
} from "./banzukeScoring";
import {
  computeDivisionTemplate,
  extendJonokuchiTail,
  trimJonokuchiOverCap,
  markOverflowBanzukeGai,
  assertDivisionQuota,
  computeVariableSanyakuCounts,
} from "./banzukeQuota";

/** Options for banzuke compilation (e.g. optional Jonokuchi slot cap for banzuke-gai overflow). */
export interface BanzukeUpdateOptions {
  maxJonokuchiSlots?: number;
}

/** Defines the structure for banzuke update result. */
export interface BanzukeUpdateResult {
  newBanzuke: BanzukeEntry[];
  events: MovementEvent[];
  updatedOzekiKadoban: OzekiKadobanMap;
  /** Committee deliberation records per rikishi (votes + rationale). */
  deliberations: Map<string, CommitteeDecision>;
  sanyakuCounts: {
    yokozuna: number;
    ozeki: number;
    sekiwake: number;
    komusubi: number;
    maegashira: number;
  };
  /** §3 banzuke-gai — rikishi dropped off the printed banzuke (full jonokuchi kyujo or slot overflow). */
  banzukeGai?: string[];
  banzukeGaiReasons?: Record<string, "kyujo" | "overflow">;
  /** WS-13 — pre-publication announcements: Y/Ō and Ms→Juryo only. */
  earlyAnnouncements: Array<{ rikishiId: string; kind: string }>;
  /** WS-13 — Juryo→Makuuchi moves stay embargoed until the banzuke reveal. */
  embargoedMovements: Array<{ rikishiId: string }>;
}


/**
 * Compares the current banzuke snapshot with a previous one to detect rank changes (up/down/new).
 * Returns a list of changes sorted by significance (Sanyaku changes first).
 *
 * @param {BanzukeSnapshot} currentSnapshot - The current banzuke state.
 * @param {BanzukeSnapshot | null} previousSnapshot - The previous banzuke state.
 * @param {Map<string, Rikishi>} rikishiMap - Map of rikishi details for retirement checks.
 * @returns {BanzukeChange[]} Array of detected rank changes.
 */
export function compareBanzuke(
  currentSnapshot: BanzukeSnapshot,
  previousSnapshot: BanzukeSnapshot | null,
  rikishiMap: Map<string, Rikishi>
): BanzukeChange[] {
  const changes: BanzukeChange[] = [];

  // Build a map of rikishiId -> previous position
  const previousPositions = new Map<string, RankPosition>();
  const previousDivisions = new Map<string, Division>();

  if (previousSnapshot) {
    for (const [divKey, divSnapshot] of Object.entries(previousSnapshot.divisions)) {
      for (const assignment of divSnapshot.assignments) {
        previousPositions.set(assignment.rikishiId, assignment.position);
        previousDivisions.set(assignment.rikishiId, divKey as Division);
      }
    }
  }

  for (const [divKey, divSnapshot] of Object.entries(currentSnapshot.divisions)) {
    for (const assignment of divSnapshot.assignments) {
      const rikishi = rikishiMap.get(assignment.rikishiId);
      if (!rikishi || rikishi.isRetired) continue;

      const previousPosition = previousPositions.get(assignment.rikishiId);
      const previousDivision = previousDivisions.get(assignment.rikishiId);

      let change: "up" | "down" | "none" | "new" = "none";

      if (!previousPosition) {
        change = "new";
      } else {
        // Compare using RANK_HIERARCHY tier
        const currentTier = RANK_HIERARCHY[assignment.position.rank].tier;
        const previousTier = RANK_HIERARCHY[previousPosition.rank].tier;

        if (currentTier < previousTier) {
          change = "up";
        } else if (currentTier > previousTier) {
          change = "down";
        } else if (previousDivision && previousDivision !== (divKey as Division)) {
          // Same tier but different division - treat as division_change
          change = "none"; // Will be handled as division_change in transformation
        }
      }

      changes.push({
        rikishiId: assignment.rikishiId,
        oldPosition: previousPosition || null,
        newPosition: assignment.position,
        change,
      });
    }
  }

  // Sort by significance: sanyaku changes > major promotions > demotions > no change > new
  changes.sort((a, b) => {
    const aSanyaku =
      isSanyakuRank(a.newPosition?.rank ?? "") || isSanyakuRank(a.oldPosition?.rank ?? "");
    const bSanyaku =
      isSanyakuRank(b.newPosition?.rank ?? "") || isSanyakuRank(b.oldPosition?.rank ?? "");

    if (aSanyaku && !bSanyaku) return -1;
    if (!aSanyaku && bSanyaku) return 1;

    const changeOrder = { up: 0, new: 1, down: 2, none: 3 };
    return changeOrder[a.change] - changeOrder[b.change];
  });

  return changes;
}

/** Helper to determine division tier (lower is better). */
const DIVISION_TIER_MAP: Record<Division, number> = {
  makuuchi: 1,
  juryo: 2,
  makushita: 3,
  sandanme: 4,
  jonidan: 5,
  jonokuchi: 6,
};

function divisionTier(d: Division): number {
  return DIVISION_TIER_MAP[d];
}

/**
 * Main entry point for updating the entire banzuke hierarchy after a tournament.
 * Calculates promotions, demotions, Ozeki status, and assigns rikishi to available slots.
 *
 * @param {BanzukeEntry[]} currentBanzuke - The banzuke as it stood during the tournament.
 * @param {Map<string, BashoPerformance>} perfById - Map of rikishi performances in the last basho.
 * @param {WorldState} world - The current global world state.
 * @param {OzekiKadobanMap} [previousOzekiKadoban={}] - Map of Ozeki kadoban statuses from the previous cycle.
 * @param {Map<string, Heya>} [heyaMap] - Optional map of heya for political weight calculations.
 * @returns {BanzukeUpdateResult} The results of the banzuke update including the new roster and events.
 */
export function updateBanzuke(
  currentBanzuke: BanzukeEntry[],
  perfById: Map<string, BashoPerformance>,
  world: WorldState,
  previousOzekiKadoban: OzekiKadobanMap = {},
  heyaMap?: Map<string, Heya>,
  options?: BanzukeUpdateOptions
): BanzukeUpdateResult {
  const { updatedOzekiKadoban, demotedOzeki, reclaimableOzeki } = resolveOzekiStatuses(
    currentBanzuke,
    perfById,
    previousOzekiKadoban,
    world
  );

  // §3 banzuke-gai — Jonokuchi rikishi with a full 0-0-7 absence drop off the printed banzuke.
  const banzukeGai: string[] = [];
  const banzukeGaiReasons: Record<string, "kyujo" | "overflow"> = {};
  const banzukeGaiEvents: MovementEvent[] = [];
  const eligibleBanzuke: BanzukeEntry[] = [];
  for (const e of currentBanzuke) {
    const p = perfById.get(e.rikishiId);
    const isFullJonokuchiKyujo =
      e.division === "jonokuchi" &&
      (p?.wins ?? 0) === 0 &&
      (p?.losses ?? 0) === 0 &&
      (p?.absences ?? 0) >= 7 &&
      (p?.draws ?? 0) === 0;
    if (isFullJonokuchiKyujo) {
      banzukeGai.push(e.rikishiId);
      banzukeGaiReasons[e.rikishiId] = "kyujo";
      const from = `${e.division}:${formatRank(e.position)}`;
      banzukeGaiEvents.push({
        rikishiId: e.rikishiId,
        from,
        to: "banzuke-gai",
        kind: "demotion",
        description: `Demoted: ${from} → Banzuke-gai (full Jonokuchi absence)`,
      });
    } else {
      eligibleBanzuke.push(e);
    }
  }

  const sanyakuCounts = computeVariableSanyakuCounts(
    eligibleBanzuke,
    perfById,
    demotedOzeki,
    reclaimableOzeki
  );
  const fullTemplate = computeDivisionTemplate(
    eligibleBanzuke,
    sanyakuCounts,
    options?.maxJonokuchiSlots
  );

  const scoredAll = scoreBanzukeCandidates(
    eligibleBanzuke,
    perfById,
    world,
    updatedOzekiKadoban,
    demotedOzeki,
    reclaimableOzeki,
    heyaMap
  );

  let scored = scoredAll;
  if (options?.maxJonokuchiSlots !== undefined) {
    scored = trimJonokuchiOverCap(
      scoredAll,
      options.maxJonokuchiSlots,
      banzukeGai,
      banzukeGaiReasons,
      banzukeGaiEvents
    );
  }

  let assigned = assignBanzukeSlots(scored, fullTemplate, demotedOzeki, perfById);

  // Demand-driven tail: the sheet never drops an active rikishi for lack
  // of a slot. Entries left unassigned — whether from boundary gates or
  // template overflow — extend the unprinted jonokuchi tail; they must
  // NOT be absorbed by vacuum-promoting anyone across the sekitori
  // boundaries (WS-11 fallback gates).
  if (assigned.length < scored.length) {
    const template = extendJonokuchiTail(fullTemplate, scored.length - assigned.length);
    assigned = assignBanzukeSlots(scored, template, demotedOzeki, perfById);
  }

  assertDivisionQuota(assigned, scored, perfById);

  markOverflowBanzukeGai(assigned, scored, banzukeGai, banzukeGaiReasons, banzukeGaiEvents);

  const events: MovementEvent[] = [
    ...banzukeMovementEvents(
      eligibleBanzuke,
      assigned,
      updatedOzekiKadoban,
      previousOzekiKadoban,
      demotedOzeki
    ),
    ...banzukeGaiEvents,
  ];

  // WS-13 — early-announcement classes: only Y/Ō promotions and Ms→Juryo
  // promotions are announced before the banzuke reveal; Juryo→Makuuchi
  // stays embargoed until publication.
  const prevById = new Map(eligibleBanzuke.map((e) => [e.rikishiId, e]));
  const earlyAnnouncements: Array<{ rikishiId: string; kind: string }> = [];
  const embargoedMovements: Array<{ rikishiId: string }> = [];
  for (const a of assigned) {
    const prev = prevById.get(a.rikishiId);
    if (!prev) continue;
    const newRank = a.position.rank;
    const oldRank = prev.position.rank;
    if (
      (newRank === "yokozuna" && oldRank !== "yokozuna") ||
      (newRank === "ozeki" && oldRank !== "ozeki")
    ) {
      earlyAnnouncements.push({ rikishiId: a.rikishiId, kind: "sanyaku_promotion" });
    } else if (prev.division === "makushita" && a.division === "juryo") {
      earlyAnnouncements.push({ rikishiId: a.rikishiId, kind: "juryo_promotion" });
    } else if (prev.division === "juryo" && a.division === "makuuchi") {
      embargoedMovements.push({ rikishiId: a.rikishiId });
    }
  }

  return {
    newBanzuke: assigned,
    events,
    updatedOzekiKadoban,
    sanyakuCounts,
    deliberations: new Map(scored.map((s) => [s.entry.rikishiId, s.decision])),
    earlyAnnouncements,
    embargoedMovements,
    ...(banzukeGai.length > 0 ? { banzukeGai, banzukeGaiReasons } : {}),
  };
}

/**
 * Resolves each incumbent ozeki's kadoban status, collecting the demoted set
 * (2+ consecutive make-koshi) and the reclaimable set (wasDemotedFromOzeki).
 */
function resolveOzekiStatuses(
  currentBanzuke: BanzukeEntry[],
  perfById: Map<string, BashoPerformance>,
  previousOzekiKadoban: OzekiKadobanMap,
  world: WorldState
): {
  updatedOzekiKadoban: OzekiKadobanMap;
  demotedOzeki: Set<string>;
  reclaimableOzeki: Set<string>;
} {
  const updatedOzekiKadoban: OzekiKadobanMap = { ...previousOzekiKadoban };
  const demotedOzeki = new Set<string>();

  for (const e of currentBanzuke) {
    if (e.position.rank !== "ozeki") continue;
    const p = perfById.get(e.rikishiId);
    // A completed demotion (consecutiveMakeKoshi >= 2) ends the ozeki
    // tenure — whether finalized last basho or persisted stale from before
    // the cleanup fix. A re-promoted ozeki restarts the make-koshi count
    // so their first make-koshi is kadoban grace, not instant re-demotion.
    const prev = previousOzekiKadoban[e.rikishiId];
    const base = prev && prev.consecutiveMakeKoshi >= 2 ? undefined : prev;
    const next = getOzekiStatus(p?.wins ?? 0, p?.losses ?? 0, p?.absences ?? 0, base);
    if (next.consecutiveMakeKoshi >= 2) {
      // Tenure ends — write a clean entry instead of leaving demotion
      // residue for a future re-promotion to accumulate on.
      updatedOzekiKadoban[e.rikishiId] = {
        isKadoban: false,
        consecutiveMakeKoshi: 0,
      };
      demotedOzeki.add(e.rikishiId);
    } else {
      updatedOzekiKadoban[e.rikishiId] = next;
    }
  }

  // Build set of rikishi who have wasDemotedFromOzeki flag (for Ozeki reclaim logic)
  const reclaimableOzeki = new Set<string>();
  for (const e of currentBanzuke) {
    const r = world.rikishi.get(e.rikishiId);
    if (r?.wasDemotedFromOzeki) reclaimableOzeki.add(e.rikishiId);
  }

  // Prune entries for anyone not currently ranked ozeki — the map tracks
  // consecutive make-koshi *while holding the rank*, so demoted/retired
  // rikishi must not carry stale state forward. Otherwise the map grows
  // forever, and a re-promoted ozeki inherits a phantom make-koshi that
  // skips his kadoban grace (and every stale entry falsely narrates him
  // as kadoban in bout commentary).
  const currentOzekiIds = new Set(
    currentBanzuke.filter((e) => e.position.rank === "ozeki").map((e) => e.rikishiId)
  );
  const prunedOzekiKadoban: OzekiKadobanMap = {};
  for (const [id, state] of Object.entries(updatedOzekiKadoban)) {
    if (currentOzekiIds.has(id)) prunedOzekiKadoban[id] = state;
  }

  return { updatedOzekiKadoban: prunedOzekiKadoban, demotedOzeki, reclaimableOzeki };
}


/**
 * WS-13 — kyūjō landing semantics live in scoreBanzukeCandidates'
 * placement pass (lands at a fixed depth in the next band down) and in
 * bestTierAllowed's floor-tier branch (the absentee is ineligible for
 * his own division's slots).
 */




/**
 * HARD INVARIANT — the fixed tiers always meet quota
 * (M42 / J28 / Ms120 / Sd160) while a LEGAL fill remains unseated: an
 * active body (convention-promotable anywhere) or a kyūjō absentee
 * whose landing floor reaches the division. A short sheet with a
 * fillable body left over is the measured 38-man makuuchi bug —
 * throw before it reaches the published banzuke. Kyūjō men whose
 * floor sits BELOW the vacant tier can't legally take it (an
 * absentee never promotes), so they don't count. Jonidan/jonokuchi
 * are unfixed and exempt by design.
 */





/**
 * Generates movement events (promotion, demotion, lateral, status) by comparing old and new banzuke assignments.
 *
 * @param {BanzukeEntry[]} old - The previous banzuke roster.
 * @param {BanzukeEntry[]} assigned - The new banzuke roster.
 * @param {OzekiKadobanMap} nextOzeki - The new Ozeki kadoban statuses.
 * @param {OzekiKadobanMap} prevOzeki - The previous Ozeki kadoban statuses.
 * @returns {MovementEvent[]} List of movement events to be logged.
 */
function banzukeMovementEvents(
  old: BanzukeEntry[],
  assigned: BanzukeEntry[],
  nextOzeki: OzekiKadobanMap,
  prevOzeki: OzekiKadobanMap,
  demotedOzeki: Set<string>
): MovementEvent[] {
  const events: MovementEvent[] = [];
  const oldById = toKeyedMap(old, (e) => e.rikishiId);

  for (const e of assigned) {
    const o = oldById.get(e.rikishiId);
    if (!o) continue;
    const from = `${o.division}:${formatRank(o.position)}`;
    const to = `${e.division}:${formatRank(e.position)}`;
    if (from === to) continue;

    const fromTier = RANK_HIERARCHY[o.position.rank].tier;
    const toTier = RANK_HIERARCHY[e.position.rank].tier;
    let kind: MovementEvent["kind"] = "lateral";
    if (toTier < fromTier || divisionTier(e.division) < divisionTier(o.division))
      kind = "promotion";
    else if (toTier > fromTier || divisionTier(e.division) > divisionTier(o.division))
      kind = "demotion";

    // Enriched movement narrative (4.1)
    const moveDistance = Math.abs(fromTier - toTier);
    const isJumpPromotion = kind === "promotion" && moveDistance >= 2;
    const fromIsSekitori = isSekitoriDivision(o.division);
    const toIsSekitori = isSekitoriDivision(e.division);
    const isSekitoriPromotion = !fromIsSekitori && toIsSekitori;
    const fromIsSanyaku =
      isYokozunaOrOzekiRank(o.position.rank) || isLowerSanyakuRank(o.position.rank);
    const toIsSanyaku =
      isYokozunaOrOzekiRank(e.position.rank) || isLowerSanyakuRank(e.position.rank);
    const isSanyakuPromotion = !fromIsSanyaku && toIsSanyaku;

    events.push({
      rikishiId: e.rikishiId,
      from,
      to,
      kind,
      description: `${kind === "promotion" ? "Promoted" : kind === "demotion" ? "Demoted" : "Moved"}: ${from} → ${to}`,
      moveDistance,
      isJumpPromotion,
      isSekitoriPromotion,
      isSanyakuPromotion,
    });
  }

  for (const [id, state] of Object.entries(nextOzeki)) {
    const oldState = prevOzeki[id];
    if (
      !oldState ||
      (oldState.isKadoban === state.isKadoban &&
        oldState.consecutiveMakeKoshi === state.consecutiveMakeKoshi)
    )
      continue;
    events.push({
      rikishiId: id,
      from: `kadoban:${oldState.isKadoban}`,
      to: `kadoban:${state.isKadoban}`,
      kind: "status",
      description: demotedOzeki.has(id)
        ? "Ozeki demoted."
        : state.isKadoban
          ? "Kadoban status set."
          : "Kadoban status cleared.",
    });
  }
  return events;
}

