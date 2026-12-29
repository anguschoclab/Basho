/**
 * L6 — opponent-model eviction must survive the impact composition chain.
 * Deep-union merge never deletes by omission; the consolidation tombstones
 * evicted keys with explicit undefined so the cap becomes real.
 */
import { expect, it } from "vitest";
import { boundOpponentModels, MAX_OPPONENT_MODELS } from "@/engine/npc/opponentLearning";
import { diffToPatch } from "@/engine/utils/patchDiff";
import { deepMerge } from "@/engine/utils/objectMerge";

it("tombstoned eviction produces undefined clears that deep-merge honors", () => {
  // 60 models in, cap is 40 — 20 evictions must tombstone.
  const models: Record<string, { rikishiId: string; lastUpdated: number }> = {};
  for (let i = 0; i < 60; i++) {
    models[`rk-${i}`] = { rikishiId: `rk-${i}`, lastUpdated: i };
  }
  const bounded = boundOpponentModels(models as never);
  expect(Object.keys(bounded).length).toBe(MAX_OPPONENT_MODELS);

  // the consolidation pattern: tombstone the evicted keys
  const tombstoned: Record<string, unknown> = { ...bounded };
  for (const key of Object.keys(models)) {
    if (!(key in bounded)) tombstoned[key] = undefined;
  }

  // diffToPatch must emit the tombstones as explicit undefined clears
  const patch = diffToPatch({ opponentModels: tombstoned }, { opponentModels: models }) as {
    opponentModels: Record<string, unknown>;
  };
  expect(patch).toBeDefined();
  const evictedKey = "rk-0"; // oldest — first evicted
  expect(evictedKey in bounded).toBe(false);
  expect(patch.opponentModels[evictedKey]).toBeUndefined();
  expect(Object.prototype.hasOwnProperty.call(patch.opponentModels, evictedKey)).toBe(true);

  // deep-merge application: undefined overwrites — the explicit-clearing
  // idiom. Reads become undefined either way, and JSON serialization drops
  // undefined-valued keys — the serialized memory shrinks exactly.
  const merged = deepMerge(
    { opponentModels: models } as never,
    patch as never
  ) as { opponentModels: Record<string, unknown> };
  expect(merged.opponentModels[evictedKey]).toBeUndefined();
  // serialized form drops the cleared key entirely — the memory-shrink proof
  expect(JSON.parse(JSON.stringify(merged.opponentModels))[evictedKey]).toBeUndefined();
  expect(Object.keys(JSON.parse(JSON.stringify(merged.opponentModels)))).not.toContain(evictedKey);
  // kept keys survive
  const keptKey = `rk-59`; // newest — survives
  expect(merged.opponentModels[keptKey]).toBeDefined();
});
