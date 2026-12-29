/**
 * L6 acceptance — save round-trip mid-run: the new memory state
 * (moodState/actionOutcomes/learningStats/contextTags) must survive the
 * serialization codec byte-exactly. The memory blob is opaque in the codec —
 * this pins that the opaque channel carries the L6 shape.
 */
import { expect, it } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { SerializationService } from "@/engine/persistence/SerializationService";

it("mid-run memory state round-trips through the save codec", async () => {
  let world = generateInitialWorld("l6-roundtrip");
  world = { ...world, playerHeyaId: undefined };
  const result = runAutoSim(world, {
    duration: { type: "basho", count: 2 },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  const mid = result.finalWorld;

  // find an oyakata carrying L6 state — at least one must exist post-fix
  const carrier = [...mid.oyakata.values()].find(
    (oy) =>
      (oy.memory?.actionOutcomes?.length ?? 0) > 0 ||
      Object.keys(oy.memory?.learningStats ?? {}).length > 0 ||
      oy.memory?.moodState !== undefined
  );
  expect(carrier, "no oyakata carries L6 memory state after 2 basho").toBeDefined();

  const serialized = SerializationService.serializeWorld(mid);
  const restored = SerializationService.deserializeWorld(serialized);

  // per-id comparison — map iteration order is not a serialization contract
  let compared = 0;
  for (const [id, oy] of mid.oyakata) {
    const after = restored.oyakata.get(id);
    expect(JSON.stringify(after?.memory ?? null)).toBe(JSON.stringify(oy.memory ?? null));
    compared++;
  }
  expect(compared).toBeGreaterThan(0);
}, 120000);
