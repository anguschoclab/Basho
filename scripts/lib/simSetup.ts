/**
 * simSetup.ts — sanctioned shared simulation setup for scripts/.
 *
 * The repeated shape across sim/measure scripts was:
 *   await BardEngine.loadDomains();   // or forgotten — the 16M-warning census artifact
 *   let world = generateInitialWorld(seed);
 *   world = { ...world, playerHeyaId: world.heyas.keys().next().value };
 *
 * Forgetting the preload produces empty-cache BardEngine warning storms; forgetting
 * the player assignment makes player-scoped probe output empty. Both are now
 * impossible to omit accidentally: the helper preloads domains unconditionally and
 * takes an explicit player policy.
 *
 *   player: "first"  — assign the first heya as player (interactive-shaped probes)
 *   player: "none"   — explicitly no player (population/macro probes)
 *   player: "keep"   — leave whatever the factory produced
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { WorldState } from "@/engine/types/world";

export async function setupSimWorld(
  seed: string,
  opts: { player?: "first" | "none" | "keep" } = {}
): Promise<WorldState> {
  await BardEngine.loadDomains();
  let world = generateInitialWorld(seed) as WorldState;
  const player = opts.player ?? "first";
  if (player === "first") {
    world = { ...world, playerHeyaId: world.heyas.keys().next().value };
  } else if (player === "none") {
    world = { ...world, playerHeyaId: undefined };
  }
  return world;
}
