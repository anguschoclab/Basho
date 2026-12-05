/**
 * boutCardHeatBand.test.tsx
 *
 * Regression test for divergent rivalry heat bands (audit H4 / R1).
 *
 * The engine canonical banding lives in NarrativeBands
 * (dormant/simmering/heated/fierce/legendary at 20/40/65/85), exposed to UI
 * via `toRivalryHeatBand` (engineAccess). `boutCardTypes.getHeatBand` instead
 * invented a parallel scale (cold/warm/hot/inferno at 25/50/75), so the bout
 * card labels the same rivalry differently from the rest of the app —
 * e.g. heat 30 is "simmering" canonically but rendered "warm" on the card.
 *
 * The fix consolidates on the canonical bands; this pins parity.
 */
import { describe, it, expect } from "vitest";
import { HEAT_CONFIG } from "@/components/basho/boutCardTypes";
import { toRivalryHeatBand } from "@/engine/narrative/descriptorBands";

const CANONICAL_BANDS = ["dormant", "simmering", "heated", "fierce", "legendary"];

describe("bout card heat band parity", () => {
  it("canonical banding produces exactly the five display-configured bands", () => {
    // Wave 8: the wrapper is deleted — consumers call toRivalryHeatBand
    // directly, so parity is structural. What still needs pinning: every
    // band the canonical scale can produce has display config (no missing
    // key crash), and no config keys exist outside the canonical scale.
    const producedBands = new Set<string>();
    for (let heat = 0; heat <= 100; heat += 1) {
      producedBands.add(toRivalryHeatBand(heat));
    }
    for (const band of producedBands) {
      expect(HEAT_CONFIG).toHaveProperty(band);
    }
    expect(Object.keys(HEAT_CONFIG).sort()).toEqual([...CANONICAL_BANDS].sort());
  });
});
