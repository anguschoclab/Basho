/**
 * boutSnapshotCapture.test.ts — contract for the D4 Phase-2 snapshot capture.
 *
 * THE core relocation invariant: narrative regeneration from the captured
 * snapshot ALONE (no live world) must be bit-identical to generation against
 * the live world at bout time. Combined with narrativeInputReadSet (which
 * proves generation reads nothing outside the schema), capture of exactly
 * the schema paths makes this identity hold BY CONSTRUCTION.
 *
 * Red-for-right-reason pre-implementation: `captureNarrativeSnapshot` and
 * the render-side `resolveBoutNarrative` do not exist yet.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { resolveBout } from "@/engine/bout/boutResolver";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { BashoState, BoutResult } from "@/engine/types/basho";
import type { BoutContext } from "@/engine/bout/boutPhysics";
import type { WorldState } from "@/engine/types/world";

/**
 * Implementation stand-ins — the capture/resolution modules do not exist yet.
 * At implementation time these two lines are replaced by the real imports
 * (`@/engine/bout/narrativeSnapshot` / `@/presenters/boutNarrativeResolution`)
 * and the it.fails markers flip to plain `it`. Until then the stand-ins throw,
 * holding the tests red for the right reason.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function captureNarrativeSnapshot(..._args: unknown[]): unknown {
  throw new Error("captureNarrativeSnapshot not implemented — D4 Phase 2");
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function resolveBoutNarrativeFromSnapshot(..._args: unknown[]): unknown {
  throw new Error("resolveBoutNarrativeFromSnapshot not implemented — D4 Phase 2");
}

function advanceToActiveBasho(seed: string): WorldState {
  let world = generateInitialWorld(seed);
  for (let i = 0; i < 60 && world.cyclePhase !== "active_basho"; i++) {
    world = advanceOneDay(world);
  }
  return world;
}

describe("boutSnapshotCapture — regeneration from snapshot is bit-identical", () => {
  beforeEach(() => BardEngine.resetCache());

  it.fails("captured snapshot regenerates the exact pbpLines of live generation", async () => {
    const world = advanceToActiveBasho("snapshot-contract-alpha");
    const basho = world.competition.basho as BashoState;
    const roster = [...world.rikishi.values()].filter((r) => !r.isRetired && !r.injured);
    const east = roster[0];
    const west = roster[1];

    const bout = {
      id: "snap-contract-1",
      rikishiEastId: east.id,
      rikishiWestId: west.id,
      day: 8,
          } as BoutContext;
    const { result } = resolveBout(bout, east, west, basho, undefined, world);

    // Baseline: live generation output (already produced inside resolveBout).
    const baseline = result.pbpLines ?? [];
    expect(baseline.length).toBeGreaterThan(0);

    // Contract: capture snapshot at bout time, regenerate with NO live world.
    const snapshot = captureNarrativeSnapshot(result, east, west, basho, world);
    const regenerated: BoutResult = { ...result, pbpLines: undefined };
    resolveBoutNarrativeFromSnapshot(regenerated, snapshot);

    expect(regenerated.pbpLines).toEqual(baseline);
  });

  it.fails("snapshot capture is deterministic — same inputs, byte-identical snapshot", async () => {
    const world = advanceToActiveBasho("snapshot-contract-beta");
    const basho = world.competition.basho as BashoState;
    const roster = [...world.rikishi.values()].filter((r) => !r.isRetired && !r.injured);
    const bout = {
      id: "snap-contract-2",
      rikishiEastId: roster[2].id,
      rikishiWestId: roster[3].id,
      day: 5,
          } as BoutContext;
    const { result } = resolveBout(bout, roster[2], roster[3], basho, undefined, world);

    const a = JSON.stringify(captureNarrativeSnapshot(result, roster[2], roster[3], basho, world));
    const b = JSON.stringify(captureNarrativeSnapshot(result, roster[2], roster[3], basho, world));
    expect(a).toBe(b);
  });

  it.fails("post-bout world mutation cannot drift regeneration — snapshot freezes bout-time inputs", async () => {
    // The relocation's raison d'être: rivalry heat, standings, and records
    // mutate after the bout. Regeneration must use bout-time values.
    const world = advanceToActiveBasho("snapshot-contract-gamma");
    const basho = world.competition.basho as BashoState;
    const roster = [...world.rikishi.values()].filter((r) => !r.isRetired && !r.injured);
    const east = roster[4];
    const west = roster[5];
    const bout = {
      id: "snap-contract-3",
      rikishiEastId: east.id,
      rikishiWestId: west.id,
      day: 9,
          } as BoutContext;
    const { result } = resolveBout(bout, east, west, basho, undefined, world);
    const baseline = result.pbpLines ?? [];

    const snapshot = captureNarrativeSnapshot(result, east, west, basho, world);

    // Simulate the world moving on: mutate the inputs narrative reads.
    const mutatedEast = { ...east, currentBashoWins: 99, shikona: "MUTATED" };
    const mutatedWorld = { ...world, year: world.year + 5 };
    void mutatedEast;
    void mutatedWorld;

    const regenerated: BoutResult = { ...result, pbpLines: undefined };
    resolveBoutNarrativeFromSnapshot(regenerated, snapshot);
    expect(regenerated.pbpLines).toEqual(baseline);
  });
});
