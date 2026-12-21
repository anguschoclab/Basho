/**
 * Spec (RED) — merger capacity transfer.
 *
 * The replacement controller's population floor is Σ per-heya
 * rosterTarget. A closure deletes the dying stable's target while its
 * men move to an absorber whose target does not grow — every merger
 * shrinks league capacity and the population slides (measured: 722 →
 * 540 over 25yr, tracking 45 → 41 stables).
 *
 * Real rule (Isegahama precedent): the absorbing stable physically
 * expands to hold the transferred roster — 37 men after the Miyagino
 * absorption, still 33 two years on. The absorber's target must rise to
 * at least its post-merge roster size; a stable already at/above that
 * size keeps its existing target.
 */
import { describe, it, expect } from "vitest";
import { executeMerger } from "@/engine/economy/mergers";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

function worldWithTwoHeyas(opts?: { targetRosterSize?: number; sourceRosterSize?: number }) {
  const targetRosterSize = opts?.targetRosterSize ?? 4;
  const sourceRosterSize = opts?.sourceRosterSize ?? 8;
  const world = makeMockWorld({ year: 2026 });
  const target = makeMockHeya("heya-target", { rosterTarget: 20 });
  const source = makeMockHeya("heya-source", { rosterTarget: 12 });
  world.heyas.set(target.id, target);
  world.heyas.set(source.id, source);

  target.rikishiIds = [];
  for (let i = 0; i < targetRosterSize; i++) {
    const id = `target-r${i}`;
    world.rikishi.set(
      id,
      mockRikishi(id, { heyaId: target.id, birthYear: 2005, division: "jonidan" })
    );
    world.activeRikishiIds.add(id);
    target.rikishiIds.push(id);
  }
  source.rikishiIds = [];
  for (let i = 0; i < sourceRosterSize; i++) {
    const id = `source-r${i}`;
    world.rikishi.set(
      id,
      mockRikishi(id, { heyaId: source.id, birthYear: 2005, division: "jonidan" })
    );
    world.activeRikishiIds.add(id);
    source.rikishiIds.push(id);
  }
  return { world, target, source };
}

describe("executeMerger — capacity follows the men", () => {
  it("absorber's rosterTarget rises to its post-merge roster size", () => {
    const { world, target, source } = worldWithTwoHeyas();
    const next = resolveImpacts(world, [
      executeMerger(world, source.id, target.id, "succession_no_heir"),
    ]);

    const merged = next.heyas.get(target.id)!;
    const postMergeRoster = (merged.rikishiIds ?? []).length;
    expect(postMergeRoster).toBe(12); // 4 + 8
    expect(getHeyaRosterTarget(merged)).toBeGreaterThanOrEqual(postMergeRoster);
  });

  it("league capacity (Σ rosterTarget) is preserved across the merger", () => {
    const { world, target, source } = worldWithTwoHeyas();
    const before = getHeyaRosterTarget(target) + getHeyaRosterTarget(source); // 20 + 12
    const next = resolveImpacts(world, [
      executeMerger(world, source.id, target.id, "succession_no_heir"),
    ]);

    const merged = next.heyas.get(target.id)!;
    // The dying stable's remaining men move with their implied capacity;
    // only its unfilled headroom (12 - 8) dies with it.
    expect(getHeyaRosterTarget(merged)).toBeGreaterThanOrEqual(before - (12 - 8));
  });

  it("transferred men carry their slots even into a large absorber", () => {
    const { world, target, source } = worldWithTwoHeyas({
      targetRosterSize: 15,
      sourceRosterSize: 3,
    });
    const next = resolveImpacts(world, [
      executeMerger(world, source.id, target.id, "succession_no_heir"),
    ]);
    const merged = next.heyas.get(target.id)!;
    // 3 men moved → their implied capacity moves with them; the
    // absorber's pre-existing headroom is its own, not a substitute.
    expect(getHeyaRosterTarget(merged)).toBe(23);
  });
});

describe("executeMerger — absorbed capacity decays with the absorbed generation", () => {
  // Defect (probe-mega-stable / D3 re-scope): the merger's capacity transfer is a
  // permanent lump — the absorber recruits back up to the inflated target forever,
  // so every merger permanently concentrates the league. Real rule (Isegahama
  // precedent): the elevation houses the ABSORBED men — as that generation exits,
  // capacity glides back toward base; nobody backfills their slots.
  function retireOne(world: Parameters<typeof resolveImpacts>[0], id: string) {
    const builder = createImpactBuilder("test");
    builder.retireRikishi(id, world.year, "test retirement");
    return resolveImpacts(world, [builder.build()]);
  }

  function mustHeya(world: Parameters<typeof resolveImpacts>[0], id: string) {
    const heya = world.heyas.get(id);
    if (!heya) throw new Error(`fixture broken: heya ${id} missing`);
    return heya;
  }

  it("an absorbed rikishi exiting decrements the elevated capacity with him", () => {
    const { world, target, source } = worldWithTwoHeyas();
    const merged = resolveImpacts(world, [
      executeMerger(world, source.id, target.id, "succession_no_heir"),
    ]);
    const before = getHeyaRosterTarget(mustHeya(merged, target.id));
    // Pre-repair arithmetic: 20 base + 8 transferred = 28 — the conservation
    // pins above fix the merger-time number; decay starts from it.
    expect(before).toBe(28);

    const after = retireOne(merged, "source-r0");
    expect(getHeyaRosterTarget(mustHeya(after, target.id))).toBe(27);
  });

  it("capacity returns exactly to base once the whole absorbed generation is gone", () => {
    const { world, target, source } = worldWithTwoHeyas();
    let next = resolveImpacts(world, [
      executeMerger(world, source.id, target.id, "succession_no_heir"),
    ]);
    for (let i = 0; i < 8; i++) {
      next = retireOne(next, `source-r${i}`);
    }
    expect(getHeyaRosterTarget(mustHeya(next, target.id))).toBe(20);
  });

  it("a pre-existing roster member exiting does NOT decrement absorbed capacity", () => {
    const { world, target, source } = worldWithTwoHeyas();
    const merged = resolveImpacts(world, [
      executeMerger(world, source.id, target.id, "succession_no_heir"),
    ]);
    const after = retireOne(merged, "target-r0");
    // Target's own men never carried merger slots — the elevation is keyed
    // to the absorbed generation only.
    expect(getHeyaRosterTarget(mustHeya(after, target.id))).toBe(28);
  });

  it("absorbed slots chain through a second merger — capacity follows the men recursively", () => {
    const { world, target, source } = worldWithTwoHeyas();
    const first = resolveImpacts(world, [
      executeMerger(world, source.id, target.id, "succession_no_heir"),
    ]);
    // A third stable later absorbs the merged stable: all 12 men (4 original
    // + 8 absorbed) transfer; the 8 merger slots must travel with them.
    const third = makeMockHeya("heya-third", { rosterTarget: 10 });
    first.heyas.set(third.id, third);
    third.rikishiIds = [];
    const second = resolveImpacts(first, [
      executeMerger(first, target.id, third.id, "succession_no_heir"),
    ]);
    const mergedTwice = mustHeya(second, third.id);
    // 10 base + 12 transferred = 22, and retiring one of the originally-
    // absorbed men must still decrement the elevation at the new stable.
    expect(getHeyaRosterTarget(mergedTwice)).toBe(22);
    const after = retireOne(second, "source-r0");
    expect(getHeyaRosterTarget(mustHeya(after, third.id))).toBe(21);
  });
});
