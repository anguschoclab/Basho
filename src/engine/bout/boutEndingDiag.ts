/**
 * boutEndingDiag.ts
 * =================
 * Measurement-only counters for the bout ending-channel distribution.
 *
 * The kimarite inversion investigation (engagement Phase 4) established that
 * the terminal classification layer is frequency-correct by design — the
 * upstream driver is which ending CHANNEL physics produces: belt-edge exits
 * (yorikiri's only home) vs push collapses (hatakikomi's). These counters
 * measure that channel mix directly at the classification call sites.
 *
 * Keys:
 *   push_exit / belt_exit   boundary-exit classifications (edge forced-out)
 *   push_fall / belt_fall   collapse classifications (balance-loss endings)
 *   crisis_entered          edge crises begun
 *   crisis_escaped          crises the defender recovered from (bout continues)
 *   crisis_forced_out       crises ending the bout at the rope
 *
 * Observational only — no rng consumption, no behavioral effect, determinism
 * unaffected (same precedent as WELFARE_DIAG / HEIRLOAN_DIAG).
 */
export const BOUT_ENDING_DIAG: Record<string, number> = {};

export function bumpEndingDiag(key: string, n = 1): void {
  BOUT_ENDING_DIAG[key] = (BOUT_ENDING_DIAG[key] ?? 0) + n;
}

export function resetEndingDiag(): void {
  for (const k of Object.keys(BOUT_ENDING_DIAG)) {
    BOUT_ENDING_DIAG[k] = 0;
  }
}
