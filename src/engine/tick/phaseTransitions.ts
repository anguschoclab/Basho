/**
 * Pure cycle-phase transition primitives.
 *
 * These live in a leaf module deliberately: they were previously exported
 * from tickDaily (the orchestration layer), which forced low-level modules
 * (banzuke/publish/snapshot, AutoSimService) to import the orchestrator and
 * closed a circular dependency — world.ts/tickDaily → pipelines → phases
 * barrel → phase modules → back into orchestration — under which pipeline
 * arrays could bake in undefined entries depending on module evaluation
 * order. Leaf modules must never import the tick orchestration layer.
 */

import type { WorldState } from "@/engine/types/world";
import { INTERIM_DAYS } from "@/constants/engine/calendar";
import { POST_BASHO_DAYS } from "@/constants/engine/npcStrategy";

/** Transition the world into the post-basho phase. */
export function enterPostBasho(world: WorldState): WorldState {
  return {
    ...world,
    cyclePhase: "post_basho",
    runtime: { ...world.runtime, postBashoDays: POST_BASHO_DAYS },
  };
}

/** Transition the world into the interim phase (standard 6-week / 42-day interim). */
export function enterInterim(world: WorldState): WorldState {
  return {
    ...world,
    cyclePhase: "interim",
    runtime: { ...world.runtime, interimDaysRemaining: INTERIM_DAYS },
  };
}
