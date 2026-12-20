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

// ── D13 measurement-only bucket helpers ─────────────────────────────────────
// Bucket thresholds are measurement concerns, not physics constants — they
// live here so production physics files stay free of instrumentation clutter.
// Positions are ring-axis magnitudes in meters (edge trigger at 3.8).

/** Ring-axis position bucket: where on the dohyo an ending/entry happened. */
export function diagPositionBucket(footMagnitude: number): "center" | "mid" | "nearedge" | "atedge" {
  if (footMagnitude >= 3.8) return "atedge";
  if (footMagnitude >= 2.8) return "nearedge";
  if (footMagnitude >= 1.5) return "mid";
  return "center";
}

/** Bout-fatigue bucket at a resolution. */
export function diagFatigueBucket(boutFatigue: number): "fresh" | "mid" | "tired" {
  if (boutFatigue >= 60) return "tired";
  if (boutFatigue >= 25) return "mid";
  return "fresh";
}

/** Bout-duration bucket (physics ticks) at a resolution. */
export function diagDurationBucket(tick: number): "short" | "med" | "long" {
  if (tick >= 25) return "long";
  if (tick >= 10) return "med";
  return "short";
}

/** Crisis pressure bucket (production-scale momentum/pressure units). */
export function diagPressureBucket(pressure: number): "low" | "mid" | "high" | "vhigh" {
  if (pressure >= 80) return "vhigh";
  if (pressure >= 50) return "high";
  if (pressure >= 20) return "mid";
  return "low";
}

/** Escape-margin bucket (signed; negative means pressure dominates). */
export function diagMarginBucket(margin: number): "bigneg" | "neg" | "close" | "pos" {
  if (margin > 1) return "pos";
  if (margin >= -1) return "close";
  if (margin >= -10) return "neg";
  return "bigneg";
}

/** Initial toe-position bucket at crisis entry (normalized 0-2 scale). */
export function diagToeBucket(toe: number): "zero" | "low" | "mid" | "high" {
  if (toe > 0.8) return "high";
  if (toe > 0.3) return "mid";
  if (toe > 0.05) return "low";
  return "zero";
}
