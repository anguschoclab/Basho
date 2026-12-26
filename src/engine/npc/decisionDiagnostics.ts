/**
 * decisionDiagnostics.ts
 * ======================
 * Probe telemetry for the NPC Manager Cognition baseline (L0). Module-level
 * counters incremented at internal decision points that leave no trace in
 * world state or the event log — cooldown/reserve suppressions, rotation
 * skips, stall penalties, rescue-path selections, channel collisions.
 *
 * NON-BEHAVIORAL CONTRACT: increments never consume RNG, never feed control
 * flow, and nothing in the production game reads them. Determinism is
 * unaffected. The probe (scripts/sim/probe-npc-ai-behavior.ts) resets and
 * snapshots the counter map per seed.
 *
 * Key conventions:
 *   cooldown_block:<domain>   decision-positive evaluation suppressed by an
 *                             active cooldown. In composite conditions the
 *                             count is an upper bound (a few call sites
 *                             evaluate the predicate without certain intent).
 *   reserve_block:<domain>    execution aborted specifically because the
 *                             spend would breach the operating reserve.
 *   rescue:<path>             crisis rescue path applied (bridge_grant,
 *                             faction_appeal, sponsor_drive, bailout_loan).
 *   rotation_skip             heya-week skipped by positional rotation.
 *   stall_penalty             weeks the plan stall penalty scored > 0.
 *   focus_rival_target        raw heya id pushed into the matchmaking-target
 *                             channel (type confusion — pair keys are the
 *                             channel's other inhabitants).
 *   myoseki_monthly_buy       monthly finance-stack myoseki purchase.
 *   myoseki_collision         monthly purchase within 5 weeks of a weekly-
 *                             channel purchase by the same heya.
 */

export const NPC_DECISION_DIAG: Record<string, number> = {};

export function npcDiag(key: string, n = 1): void {
  NPC_DECISION_DIAG[key] = (NPC_DECISION_DIAG[key] ?? 0) + n;
}

/** Reset all counters — the probe calls this before each seed run. Zeroed
 *  rather than deleted: keys stay enumerable and lint-clean. */
export function resetNpcDecisionDiag(): void {
  for (const key of Object.keys(NPC_DECISION_DIAG)) NPC_DECISION_DIAG[key] = 0;
}
