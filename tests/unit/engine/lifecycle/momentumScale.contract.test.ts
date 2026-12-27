/**
 * D25 canonical momentum scale — pure-helper contract pins.
 *
 * `Rikishi.momentum` is a continuous tournament-form integrator on [-5,+5],
 * neutral 0, unrounded. Every writer canonicalizes corrupt bases BEFORE
 * applying a delta, so a legacy-scale remnant can never survive contact
 * with a writer: applyMomentumDelta(50, 0) === 5.
 */
import { describe, expect, it } from "vitest";
import {
  canonicalMomentum,
  applyMomentumDelta,
} from "@/engine/utils/momentum";

describe("canonicalMomentum", () => {
  it("canonicalizes missing and non-finite input to neutral 0", () => {
    expect(canonicalMomentum(undefined)).toBe(0);
    expect(canonicalMomentum(null)).toBe(0);
    expect(canonicalMomentum(NaN)).toBe(0);
    expect(canonicalMomentum(+Infinity)).toBe(0);
    expect(canonicalMomentum(-Infinity)).toBe(0);
  });

  it("clamps out-of-band finite input without rounding", () => {
    expect(canonicalMomentum(7)).toBe(5);
    expect(canonicalMomentum(-7)).toBe(-5);
    expect(canonicalMomentum(1.234567)).toBe(1.234567);
    expect(canonicalMomentum(5)).toBe(5);
    expect(canonicalMomentum(-5)).toBe(-5);
    expect(canonicalMomentum(0)).toBe(0);
  });
});

describe("applyMomentumDelta", () => {
  it("clamps the integrated result at both boundaries", () => {
    expect(applyMomentumDelta(4.8, 0.4)).toBe(5);
    expect(applyMomentumDelta(-4.8, -0.4)).toBe(-5);
  });

  it("canonicalizes a corrupt legacy base before applying the delta", () => {
    expect(applyMomentumDelta(50, 0)).toBe(5);
    expect(applyMomentumDelta(50, -0.5)).toBe(4.5);
  });

  it("treats a missing base as neutral", () => {
    expect(applyMomentumDelta(undefined, 0.8)).toBe(0.8);
    expect(applyMomentumDelta(null, -0.3)).toBeCloseTo(-0.3, 9);
  });

  it("treats a non-finite delta as a no-op so NaN can never be written", () => {
    expect(applyMomentumDelta(1, NaN)).toBe(1);
    expect(applyMomentumDelta(1, +Infinity)).toBe(1);
    expect(applyMomentumDelta(-2, -Infinity)).toBe(-2);
  });
});
