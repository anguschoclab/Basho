/**
 * structuredBoutCodec.test.ts — serialization contract for the relocated
 * bout-narrative world (D4 Phase 2).
 *
 * BoutResults serialize through `matches: arr(opaque())` — the codec passes
 * them verbatim and JSON.stringify is the persistence substrate. The
 * narrativeSnapshot therefore round-trips automatically IF AND ONLY IF it
 * is plain-JSON-shaped: no Map/Set/class instances anywhere inside (they
 * would silently degrade to `{}` on save, corrupting every narrative in
 * reloaded games). That invariant — plus schema versioning — is what these
 * tests pin, against REAL captured snapshots rather than hand-rolled shapes.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { resolveBout } from "@/engine/bout/boutResolver";
import { BardEngine } from "@/engine/bard/BardEngine";
import {
  captureNarrativeSnapshot,
  NARRATIVE_SNAPSHOT_VERSION,
  type BoutNarrativeSnapshot,
} from "@/engine/bout/narrativeSnapshot";
import { resolveBoutNarrativeFromSnapshot } from "@/presenters/boutNarrativeResolution";
import type { BashoState, BoutResult } from "@/engine/types/basho";
import type { BoutContext } from "@/engine/bout/boutPhysics";
import type { WorldState } from "@/engine/types/world";

function advanceToActiveBasho(seed: string): WorldState {
  let world = generateInitialWorld(seed);
  for (let i = 0; i < 60 && world.cyclePhase !== "active_basho"; i++) {
    world = advanceOneDay(world);
  }
  return world;
}

function captureOne(): { snapshot: BoutNarrativeSnapshot; result: BoutResult } {
  const world = advanceToActiveBasho("codec-contract-alpha");
  const basho = world.competition.basho as BashoState;
  const roster = [...world.rikishi.values()].filter((r) => !r.isRetired && !r.injured);
  const east = roster[0];
  const west = roster[1];
  const bout = {
    id: "codec-contract-1",
    rikishiEastId: east.id,
    rikishiWestId: west.id,
    day: 6,
  } as BoutContext;
  const { result } = resolveBout(bout, east, west, basho, undefined, world);
  return { snapshot: captureNarrativeSnapshot(result, east, west, basho, world), result };
}

/** Deep scan for non-JSON container instances. */
function findNonPlainInstances(v: unknown, path = "snapshot", acc: string[] = []): string[] {
  if (v === null || v === undefined) return acc;
  if (v instanceof Map || v instanceof Set) {
    acc.push(`${path}: ${v.constructor.name}`);
    return acc;
  }
  if (v instanceof Date) {
    acc.push(`${path}: Date`);
    return acc;
  }
  if (Array.isArray(v)) {
    v.forEach((item, i) => findNonPlainInstances(item, `${path}[${i}]`, acc));
    return acc;
  }
  if (typeof v === "object") {
    // Realm-tolerant plainness check: vitest vmThreads means structuredClone
    // can produce objects inheriting a different realm's Object.prototype, so
    // identity-comparison against Object.prototype false-positives. What
    // actually matters for JSON-safety: no custom constructor behavior —
    // constructor name Object (any realm) or null-prototype objects.
    const proto = Object.getPrototypeOf(v);
    const ctorName = (v as { constructor?: { name?: string } }).constructor?.name;
    const isPlainish = proto === null || ctorName === "Object" || ctorName === undefined;
    if (!isPlainish) {
      acc.push(`${path}: class instance ${ctorName ?? "unknown"}`);
      return acc;
    }
    for (const [k, val] of Object.entries(v)) {
      findNonPlainInstances(val, `${path}.${k}`, acc);
    }
  }
  return acc;
}

describe("structuredBoutCodec — narrativeSnapshot persistence contract", () => {
  beforeEach(() => BardEngine.resetCache());

  it("snapshot carries the schema version", () => {
    const { snapshot } = captureOne();
    expect(snapshot.version).toBe(NARRATIVE_SNAPSHOT_VERSION);
  });

  it("captured snapshot contains zero Map/Set/Date/class instances — JSON-safe by construction", () => {
    const { snapshot } = captureOne();
    const offenders = findNonPlainInstances(snapshot);
    expect(
      offenders,
      `snapshot must be plain-JSON-shaped or saves silently corrupt:\n${offenders.join("\n")}`
    ).toEqual([]);
  });

  it("snapshot survives JSON round-trip byte-exactly", () => {
    const { snapshot } = captureOne();
    const restored = JSON.parse(JSON.stringify(snapshot));
    expect(restored).toEqual(snapshot);
  });

  it("CRITICAL: regeneration from a JSON-round-tripped snapshot is bit-identical — the save/load narrative invariant", () => {
    /**
     * The player-facing stake: save the game, reload, open an old bout —
     * its narrative must be identical to what it was before the save.
     * Since resolution reconstructs Maps from the plain records, a
     * round-tripped snapshot must regenerate the same text as the live one.
     */
    const { snapshot, result } = captureOne();
    const baseline = result.pbpLines ?? [];
    expect(baseline.length).toBeGreaterThan(0);

    const reloaded = JSON.parse(JSON.stringify(snapshot)) as BoutNarrativeSnapshot;
    const regen: BoutResult = { ...result, pbpLines: undefined };
    resolveBoutNarrativeFromSnapshot(regen, reloaded);
    expect(regen.pbpLines).toEqual(baseline);
  });
});
