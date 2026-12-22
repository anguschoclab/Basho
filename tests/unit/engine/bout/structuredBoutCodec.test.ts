/**
 * structuredBoutCodec.test.ts — serialization contract for the relocated
 * bout-narrative world (D4 Phase 2 Gate).
 *
 * Post-relocation BoutResult carries:
 *   - `narrativeSnapshot` — the frozen bout-time input miniature
 *     (world-shaped partial + east/west partials), schema-versioned;
 *   - NO `pbpLines` text for pipeline-generated lines (playoff/fusensho
 *     framing-line disposition decided at implementation).
 *
 * These tests pin the codec round-trip: a BoutResult with a snapshot must
 * survive worldCodec serialization byte-exactly, and the snapshot schema
 * version must be present. Red-for-right-reason pre-implementation.
 */
import { describe, it, expect } from "vitest";

/**
 * Implementation stand-in — swapped for the real codec import at
 * implementation time, and it.fails flips to plain it.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function serializeBoutResultNarrative(..._args: unknown[]): unknown {
  throw new Error("structured bout codec not implemented — D4 Phase 2");
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function deserializeBoutResultNarrative(..._args: unknown[]): unknown {
  throw new Error("structured bout codec not implemented — D4 Phase 2");
}

describe("structuredBoutCodec — narrativeSnapshot round-trip", () => {
  it.fails("snapshot survives serialization round-trip byte-exactly", () => {
    const snapshot = {
      version: 1,
      east: { id: "r-east", shikona: "Eastho", currentBashoWins: 7 },
      west: { id: "r-west", shikona: "Westzan", currentBashoWins: 12 },
      worldMini: {
        year: 2026,
        playerHeyaId: "heya-player",
        competition: { basho: { bashoName: "hatsu", day: 8 } },
      },
    };
    const serialized = serializeBoutResultNarrative(snapshot);
    const restored = deserializeBoutResultNarrative(serialized);
    expect(restored).toEqual(snapshot);
  });

  it.fails("snapshot carries a schema version — absence is a hard decode error", () => {
    // Non-degenerate ordering: the versioned round-trip must work FIRST
    // (red pre-implementation because the codec does not exist at all),
    // so the throw-assertion below can never be satisfied vacuously by
    // an unconditional throw.
    const versioned = { version: 1, east: {}, west: {}, worldMini: {} };
    expect(() => serializeBoutResultNarrative(versioned)).not.toThrow();
    const versionless = { east: {}, west: {}, worldMini: {} };
    expect(() => serializeBoutResultNarrative(versionless)).toThrow();
  });

  it.fails("Maps inside the snapshot miniature survive the round-trip as Maps", () => {
    // The miniature's rikishi/heyas/personIdentities/standings are keyed
    // containers. If they round-trip as plain objects, render-side lookups
    // (.get) break — the codec must preserve container semantics.
    const snapshot = {
      version: 1,
      east: { id: "r-east" },
      west: { id: "r-west" },
      worldMini: {
        rikishi: new Map([["r-east", { id: "r-east", division: "makuuchi" }]]),
      },
    };
    const restored = deserializeBoutResultNarrative(serializeBoutResultNarrative(snapshot)) as {
      worldMini: { rikishi: Map<string, { id: string }> };
    };
    expect(restored.worldMini.rikishi instanceof Map).toBe(true);
    expect(restored.worldMini.rikishi.get("r-east")?.id).toBe("r-east");
  });
});
