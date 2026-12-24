import type { Rikishi } from "@/engine/types/rikishi";
import { SeededRNG } from "@/engine/core/rng";
import type { Division } from "@/engine/types/banzuke";
import type {
  PushBattleState,
  BeltBattleState,
  EngineStateV2,
  KimariteAttempt,
  SpatialBoutContext,
} from "@/engine/types/combat-spatial";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import { leadLegLoad } from "@/engine/bout/boutSpatial";
import { KimariteSelectionEngine } from "@/engine/bout/KimariteSelectionEngine";

/**
 * Evaluates whether a kimarite technique can be attempted mid-fight
 * based on the current spatial state and combat actions.
 *
 * Refactored for P0-E: Delegated to KimariteSelectionEngine for
 * exhaustive registry-based selection and execution difficulty.
 */
/** Derives the spatial evaluation context from live bout state — extracted as
 * a pure exported function so the substrate plumbing (step cadence, leg load)
 * is unit-testable without driving full bout resolution. */
export function buildSpatialContext(
  st: EngineStateV2,
  push: PushBattleState | null,
  belt: BeltBattleState | null
): SpatialBoutContext {
  const torqueDiff = belt ? belt.torqueEast - belt.torqueWest : 0;
  return {
    eastLeadFoot: st.east.leadingFootX,
    westLeadFoot: st.west.leadingFootX,
    eastCoGOffset: st.east.cogOffset,
    westCoGOffset: st.west.cogOffset,
    eastMomentumX: st.east.velocityX,
    westMomentumX: st.west.velocityX,
    eastDriveCommitment: push?.eastDriveCommitment ?? 0,
    westDriveCommitment: push?.westDriveCommitment ?? 0,
    eastGrip: belt?.eastGripClass ?? "none",
    westGrip: belt?.westGripClass ?? "none",
    torqueDiff,
    atEdge:
      Math.abs(st.east.leadingFootX) > EDGE_THRESHOLD ||
      Math.abs(st.west.leadingFootX) > EDGE_THRESHOLD,
    lateralOffsetDiff: push ? push.eastLateral - push.westLateral : 0,
    eastVelocityZ: st.east.velocityZ,
    westVelocityZ: st.west.velocityZ,
    eastStepPhase: st.east.stepPhase,
    westStepPhase: st.west.stepPhase,
    eastStepParity: st.east.stepParity,
    westStepParity: st.west.stepParity,
    eastLeadLegLoad: leadLegLoad(st.east),
    westLeadLegLoad: leadLegLoad(st.west),
    eastArmLock: belt?.eastArmLock ?? 0,
    westArmLock: belt?.westArmLock ?? 0,
    engagementAngle: Math.abs(st.east.facingAngle - st.west.facingAngle),
    angularAdvantage: belt ? belt.eastAngularAuthority - belt.westAngularAuthority : 0,
  };
}

export function evaluateKimariteAttempt(
  east: Rikishi,
  west: Rikishi,
  push: PushBattleState | null,
  belt: BeltBattleState | null,
  st: EngineStateV2,
  rng: SeededRNG,
  division?: Division,
  meta?: { tone: string; drift: Record<string, number> },
  tactics?: import("@/engine/bout/boutUtils").SideTactics
): KimariteAttempt | null {
  const ctx = buildSpatialContext(st, push, belt);

  const stClone: EngineStateV2 = {
    ...st,
    phase:
      st.phase.tag === "belt_battle" && belt
        ? { ...st.phase, state: belt }
        : st.phase.tag === "push_battle" && push
          ? { ...st.phase, state: push }
          : st.phase,
  };

  // Delegate all selection logic to the registry-driven engine
  // This replaces the old hardcoded 'classifyEdgeKimarite', 'classifyBeltKimarite', etc.
  return KimariteSelectionEngine.evaluate(east, west, stClone, ctx, division, meta, rng, tactics);
}
