/**
 * noiseBudget.ts — C13.4 feed noise discipline (L7).
 *
 * The contract (exact): routine decisions aggregate — at most 3 feed items
 * per heya per week outside material events; duplicated plan reasoning
 * collapses into the decision record reference, not repeated strings.
 *
 * Material rows — crisis, succession, rescue, foreign signings, vendetta —
 * are never budgeted away: they are the rare, high-stakes signals the
 * player must not miss. Everything else is routine volume and lives under
 * the cap.
 *
 * Plan-d4440296c7a233a4 §C13.4 binding.
 */

import type { NPCDecisionDTO } from "@/presenters/projections/npcAgentProjections";

/** Exactly 3 per the contract. */
export const ROUTINE_ITEMS_PER_HEYA_WEEK_CAP = 3;

/**
 * Material categories — exempt from the routine cap. A crisis response, a
 * succession, a financial rescue, a foreign signing, or a vendetta
 * escalation is exactly the class of event the feed exists to surface.
 */
export const MATERIAL_CATEGORIES: ReadonlySet<string> = new Set([
  "crisis",
  "succession",
  "rescue",
  "foreign_signing",
  "vendetta",
]);

export interface BudgetedRow extends NPCDecisionDTO {
  /** true when this row is the aggregate marker for budgeted-away volume. */
  aggregated?: boolean;
  /** how many routine rows the marker stands in for. */
  aggregatedCount?: number;
}

/**
 * Apply the per-heya-per-week routine cap. Rows arrive newest-first (the
 * projection backward-scans the event log); within each (heya, week) group
 * the first — most recent — routine rows survive up to the cap, and the
 * overflow collapses into a single aggregate marker row so the activity
 * stays visible without itemizing it.
 */
export function applyNoiseBudget(rows: NPCDecisionDTO[]): BudgetedRow[] {
  // Pass 1 — walk the input once, surviving material rows and in-cap routine
  // rows directly, counting overflow per (heya, week) group and remembering
  // where each group's aggregate marker belongs: the position of its first
  // overflow row, immediately after the group's survivors in the output.
  const out: BudgetedRow[] = [];
  const groupCounts = new Map<string, number>();
  const groupOverflow = new Map<string, { count: number; markerIndex: number; heyaId: string; week: number }>();

  for (const row of rows) {
    if (MATERIAL_CATEGORIES.has(row.category)) {
      out.push(row);
      continue;
    }
    const key = `${row.heyaId}::${row.week}`;
    const seen = groupCounts.get(key) ?? 0;
    if (seen < ROUTINE_ITEMS_PER_HEYA_WEEK_CAP) {
      groupCounts.set(key, seen + 1);
      out.push(row);
      continue;
    }
    const entry = groupOverflow.get(key);
    if (entry) {
      entry.count++;
    } else {
      groupOverflow.set(key, {
        count: 1,
        markerIndex: out.length,
        heyaId: row.heyaId,
        week: row.week,
      });
    }
  }

  // Pass 2 — splice each aggregate marker in at its group's first-overflow
  // position (immediately after the group's survivors). Descending index
  // order so earlier splices never shift later positions.
  const entries = [...groupOverflow.values()].sort((a, b) => b.markerIndex - a.markerIndex);
  for (const entry of entries) {
    const sample = rows.find((r) => r.heyaId === entry.heyaId && r.week === entry.week);
    out.splice(entry.markerIndex, 0, {
      heyaId: entry.heyaId,
      heyaName: sample?.heyaName ?? entry.heyaId,
      category: "routine_aggregate",
      decision: `Further routine adjustments ticked over (${entry.count})`,
      reasoning: "",
      week: entry.week,
      aggregated: true,
      aggregatedCount: entry.count,
    });
  }

  return out;
}

/**
 * Collapse consecutive duplicated reasoning strings within each heya's row
 * sequence. The first occurrence of a run keeps its text; later occurrences
 * of the identical string empty out — the decision record reference (the
 * row itself) remains, the repeated string does not. Runs are per-heya and
 * consecutive-only: an identical string after a different one starts a new
 * run, and one heya's reasoning never collapses another's.
 */
export function collapseDuplicateReasoning(rows: NPCDecisionDTO[]): NPCDecisionDTO[] {
  const lastReasoningByHeya = new Map<string, string>();
  return rows.map((row) => {
    if (!row.reasoning) return row;
    const last = lastReasoningByHeya.get(row.heyaId);
    if (last === row.reasoning) {
      return { ...row, reasoning: "" };
    }
    lastReasoningByHeya.set(row.heyaId, row.reasoning);
    return row;
  });
}
