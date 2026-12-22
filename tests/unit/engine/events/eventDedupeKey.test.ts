import { describe, it, expect } from "vitest";
import { logEngineEvent } from "@/engine/events/events";
import { createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { NarrativeContext } from "@/engine/types/events";

/**
 * eventDedupeKey — pins dedupe semantics across the Phase-1 re-keying
 * (D4 relocation).
 *
 * Today the base dedupe key embeds the frozen `title` — an accidental content
 * hash. When titles cease being frozen at log time, the key re-bases on the
 * structured payload instead: type + scope + entities + a deterministic hash
 * of the event's data. These tests pin the target semantics:
 *
 *   - genuinely-duplicate events (identical structured content) still dedupe;
 *   - events differing only in data payload NEVER merge — including the
 *     pathological case where distinct data renders identical title text
 *     (a false-merge the title-based key is blind to today);
 *   - dedupe stays day-scoped;
 *   - explicit dedupeKey params keep overriding.
 *
 * The re-keyed-behavior assertion is red-for-the-right-reason pre-implementation,
 * held green on main under `it.fails` (repo transition convention — see
 * tests/unit/meta/repoStructure.test.ts); implementation flips it to plain `it`.
 */

function worldAt(dayIndex: number): WorldState {
  const world = createWorldFixture({ seed: "dedupe-test", year: 2026, week: 10 });
  (world as { dayIndexGlobal: number }).dayIndexGlobal = dayIndex;
  return world;
}

const baseParams = {
  type: "LIFECYCLE_EVENT" as const,
  category: "career" as const,
  heyaId: "h-1",
  rikishiId: "r-1",
  title: "Wakamatsu — Injury",
  summary: "Wakamatsu has suffered an injury.",
};

describe("event dedupe key semantics", () => {
  it("genuinely-duplicate events (identical structured content) dedupe to one entry", () => {
    const world = worldAt(50);
    const data: NarrativeContext = { rikishiId: "r-1", status: "injury", severity: "moderate" };
    const first = logEngineEvent(world, { ...baseParams, data });
    const second = logEngineEvent(world, { ...baseParams, data: { ...data } });
    expect(first).toBeDefined();
    expect(second?.id).toBe(first?.id);
    expect(world.narrative.events.log).toHaveLength(1);
  });

  it("events differing in data payload never merge, even when type/scope/entities match", () => {
    const world = worldAt(50);
    const first = logEngineEvent(world, {
      ...baseParams,
      data: { rikishiId: "r-1", status: "injury", severity: "moderate" },
    });
    const second = logEngineEvent(world, {
      ...baseParams,
      title: "Wakamatsu — Injury Aggravated",
      data: { rikishiId: "r-1", status: "injury_aggravated", severity: "serious" },
    });
    expect(second?.id).not.toBe(first?.id);
    expect(world.narrative.events.log).toHaveLength(2);
  });

  it.fails("distinct data rendering IDENTICAL title text does not merge (re-keyed semantics)", () => {
    // The title-based key is blind to this case: two distinct events whose
    // presentation coincidentally produces the same string merge into one
    // today. Re-keying on the structured payload fixes the false merge.
    // RED pre-implementation — pins the target, not current, behavior.
    const world = worldAt(50);
    const sharedTitle = "Wakamatsu — Injury";
    const first = logEngineEvent(world, {
      ...baseParams,
      title: sharedTitle,
      data: { rikishiId: "r-1", status: "injury", injuryKind: "knee" },
    });
    const second = logEngineEvent(world, {
      ...baseParams,
      title: sharedTitle,
      data: { rikishiId: "r-1", status: "injury", injuryKind: "shoulder" },
    });
    expect(second?.id).not.toBe(first?.id);
    expect(world.narrative.events.log).toHaveLength(2);
  });

  it("dedupe is day-scoped — the same event on a later day logs fresh", () => {
    const data: NarrativeContext = { rikishiId: "r-1", status: "injury", severity: "moderate" };
    const world = worldAt(50);
    const first = logEngineEvent(world, { ...baseParams, data });
    (world as { dayIndexGlobal: number }).dayIndexGlobal = 51;
    const second = logEngineEvent(world, { ...baseParams, data: { ...data } });
    expect(second?.id).not.toBe(first?.id);
    expect(world.narrative.events.log).toHaveLength(2);
  });

  it("explicit dedupeKey overrides content-derived keys", () => {
    const world = worldAt(50);
    const first = logEngineEvent(world, {
      ...baseParams,
      dedupeKey: "custom-key",
      data: { status: "injury", injuryKind: "knee" },
    });
    const second = logEngineEvent(world, {
      ...baseParams,
      dedupeKey: "custom-key",
      data: { status: "injury", injuryKind: "shoulder" },
    });
    expect(second?.id).toBe(first?.id);
    expect(world.narrative.events.log).toHaveLength(1);
  });

  it("dedupe hit returns the ORIGINAL event object, not the log tail", () => {
    const world = worldAt(50);
    const data: NarrativeContext = { rikishiId: "r-1", status: "injury", severity: "moderate" };
    const first = logEngineEvent(world, { ...baseParams, data });
    // Interleave an unrelated event so the original is not the tail.
    logEngineEvent(world, {
      ...baseParams,
      type: "BASHO_STATUS",
      rikishiId: undefined,
      title: "Day Advanced",
      data: { status: "day_advanced" },
    });
    const dupe = logEngineEvent(world, { ...baseParams, data: { ...data } });
    expect(dupe?.id).toBe(first?.id);
  });
});
