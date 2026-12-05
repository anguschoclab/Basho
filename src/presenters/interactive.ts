/**
 * presenters/interactive.ts — the ADR-002 interactive-session lease surface.
 *
 * INTENTIONAL MODULE (Wave 7): the engine machinery the main-thread
 * interactive session legitimately operates — bout simulation for the
 * animation path, replay scripting, seeded RNG for session-deterministic
 * client work, and narrative-resolution machinery. Everything in this module
 * is part of the documented interactive lease: it exists because the
 * interactive basho/exhibition path runs engine code on the main thread by
 * design (ADR-002). Nothing here may be used for worker-owned simulation
 * shortcuts — commands for world mutation go through presenters/actions.
 */

export { resolveBout, simulateBout } from "@/engine/bout/boutResolver";
export { SeededRNG, rngFromSeed, type SeededRNG as SeededRNGType } from "@/engine/core/rng";
export { makeDeterministicSeed } from "@/engine/utils/seed";
export {
  getReplayPhaseDurations,
  buildBoutScript,
  type BoutScript,
  type BoutAnimationFamily,
  type ReplayPhase,
} from "@/engine/bout/ReplayMetadata";
export { BardEngine } from "@/engine/bard/BardEngine";
export { NarrativeService } from "@/engine/narrative/NarrativeService";
