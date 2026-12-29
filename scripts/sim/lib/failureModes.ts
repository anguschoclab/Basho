/**
 * failureModes.ts — L8 canon §15 failure-mode episode analysis.
 *
 * Pure module: per-heya-year measurement records in, episode classification
 * out. See tests/unit/sim/failureModeEpisodes.test.ts for the binding
 * operational definitions. Canon §15 texture is acceptable when BOUNDED —
 * the probe asserts zero unbounded episodes per mode.
 */

/** Consecutive-year run length at which texture becomes a defect (spec: < 4 years bounded). */
export const EPISODE_UNBOUNDED_YEARS = 4;
/** Plan-start count in one year that constitutes noise-driven churn. */
export const OVERREACTION_PLAN_STARTS_PER_YEAR = 3;
/** foreignSlotAggression trait at or above which the oyakata wants the slot filled. */
export const FOREIGN_DEADLOCK_TRAIT_FLOOR = 0.5;
/** Share of the year's censuses in runway distress that counts as a distressed year. */
export const DISTRESS_SHARE_THRESHOLD = 0.5;

export interface HeyaYearRecord {
  heyaId: string;
  year: number;
  /** STRATEGY_SHIFT (ai_plan_change) events for this heya in this year. */
  planStarts: number;
  /** Distinct plan families started in the year — direction-flip evidence. */
  distinctPlanFamilies: number;
  /** NPC_MANAGER_DECISION executions outside the routine-only texture. */
  materialExecutions: number;
  /** Share of the year's basho censuses with runway band critical/desperate. */
  distressShare: number;
  /** The oyakata's foreignSlotAggression trait at census (probe reads truth — measurement is not fog-bound). */
  foreignSlotAggression: number;
  /** Foreign slot empty at every census of the year. */
  foreignSlotEmptyAtAllCensuses: boolean;
  /** Roster size below the archetype target floor at year end. */
  rosterBelowTargetFloor: boolean;
  /** Consolidation-plan starts + rescue/prepayment/release-for-cost executions in the year. */
  austerityActions: number;
}

export interface HeyaYearFlags {
  overreaction: boolean;
  stagnation: boolean;
  foreignDeadlock: boolean;
  delayedAusterity: boolean;
}

export type FailureMode = keyof HeyaYearFlags;

export interface ModeReport {
  episodeCount: number;
  unboundedCount: number;
  maxRunYears: number;
  /** Per-heya worst run for triage — heyaId → longest consecutive flagged years. */
  worstRunByHeya: Record<string, number>;
}

export type FailureModeAnalysis = Record<FailureMode, ModeReport>;

export function classifyHeyaYear(r: HeyaYearRecord): HeyaYearFlags {
  return {
    // L8 measurement correction: raw start-count churn conflated coherent
    // short-horizon cycling (an 8-week template completing and re-picking is
    // commitment, not noise) with direction instability. Overreaction is
    // noise-driven DIRECTION-flipping: frequent starts across frequently
    // DIFFERENT families. Three starts spanning three distinct families in
    // one year means at least two young deaths plus two direction changes.
    overreaction:
      r.planStarts >= OVERREACTION_PLAN_STARTS_PER_YEAR &&
      r.distinctPlanFamilies >= OVERREACTION_PLAN_STARTS_PER_YEAR,
    stagnation:
      r.planStarts === 0 && r.materialExecutions === 0 && r.distressShare < DISTRESS_SHARE_THRESHOLD,
    foreignDeadlock:
      r.foreignSlotAggression >= FOREIGN_DEADLOCK_TRAIT_FLOOR &&
      r.foreignSlotEmptyAtAllCensuses &&
      r.rosterBelowTargetFloor,
    delayedAusterity: r.distressShare >= DISTRESS_SHARE_THRESHOLD && r.austerityActions === 0,
  };
}

const MODES: FailureMode[] = ["overreaction", "stagnation", "foreignDeadlock", "delayedAusterity"];

/**
 * Compute episode runs per mode. `survivingHeyaIds` is the set of heyas
 * present at the final census — used for triage annotation only; run lengths
 * are counted the same whether or not the heya survives (a heya that closes
 * after a 4-year stagnant run was still a 4-year defect while it lived).
 */
export function analyzeFailureModes(
  records: HeyaYearRecord[],
  survivingHeyaIds: Set<string>
): FailureModeAnalysis {
  void survivingHeyaIds; // reserved for triage annotation — runs count identically either way
  // Group flagged years per heya per mode.
  const yearsByModeHeya = new Map<FailureMode, Map<string, Set<number>>>();
  for (const mode of MODES) yearsByModeHeya.set(mode, new Map());
  for (const r of records) {
    const flags = classifyHeyaYear(r);
    for (const mode of MODES) {
      if (!flags[mode]) continue;
      const perHeya = yearsByModeHeya.get(mode) as Map<string, Set<number>>;
      const years = perHeya.get(r.heyaId) ?? new Set<number>();
      years.add(r.year);
      perHeya.set(r.heyaId, years);
    }
  }

  const out = {} as FailureModeAnalysis;
  for (const mode of MODES) {
    const perHeya = yearsByModeHeya.get(mode) as Map<string, Set<number>>;
    let episodeCount = 0;
    let unboundedCount = 0;
    let maxRunYears = 0;
    const worstRunByHeya: Record<string, number> = {};
    for (const [heyaId, yearsSet] of perHeya) {
      const years = [...yearsSet].sort((a, b) => a - b);
      let runStart = years[0];
      let prev = years[0];
      const closeRun = (start: number, end: number) => {
        const len = end - start + 1;
        episodeCount += 1;
        if (len >= EPISODE_UNBOUNDED_YEARS) unboundedCount += 1;
        if (len > maxRunYears) maxRunYears = len;
        worstRunByHeya[heyaId] = Math.max(worstRunByHeya[heyaId] ?? 0, len);
      };
      for (let i = 1; i < years.length; i++) {
        if (years[i] === prev + 1) {
          prev = years[i];
        } else {
          closeRun(runStart, prev);
          runStart = years[i];
          prev = years[i];
        }
      }
      closeRun(runStart, prev);
    }
    out[mode] = { episodeCount, unboundedCount, maxRunYears, worstRunByHeya };
  }
  return out;
}
