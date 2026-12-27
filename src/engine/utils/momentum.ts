/**
 * momentum.ts — the canonical momentum scale primitives.
 *
 * `Rikishi.momentum` is a continuous tournament-form integrator:
 *
 *   canonical domain: [-5, +5]
 *   neutral value:    0
 *   storage:          unrounded finite number
 *   write invariant:  every writer clamps to [-5,+5]
 *
 * Corrupt legacy-scale bases (the extinct 0–100 write world, neutral 50) are
 * canonicalized BEFORE any delta applies, so a corrupt remnant can never
 * survive contact with a writer: applyMomentumDelta(50, 0) === 5.
 */

import { clamp, finiteOr } from "@/engine/utils/math";
import { MOMENTUM_MIN, MOMENTUM_MAX } from "@/constants/engine/generation";

/** Canonicalize any input into the [-5,+5] integrator band; missing/non-finite is neutral 0. */
export function canonicalMomentum(value: number | null | undefined): number {
  return clamp(finiteOr(value, 0), MOMENTUM_MIN, MOMENTUM_MAX);
}

/**
 * Apply a canonical-scale delta to any base. The base is canonicalized first
 * (corrupt legacy values saturate inside the band rather than passing through);
 * a non-finite delta is a no-op so a bad caller can never write NaN.
 */
export function applyMomentumDelta(current: number | null | undefined, delta: number): number {
  return clamp(canonicalMomentum(current) + finiteOr(delta, 0), MOMENTUM_MIN, MOMENTUM_MAX);
}
