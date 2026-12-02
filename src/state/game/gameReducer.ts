// Game Reducer — pure state transitions using Slice Pattern
import type { GameState, GameAction } from "@/state/game/gameTypes";
import { combineReducers } from "@/state/game/gameHelpers";
import { bashoSlice } from "@/state/game/bashoSlice";

/**
 * Core generic actions that don't fit cleanly into a domain slice.
 * World creation lives exclusively in the worker (START_WORLD) — the worker
 * is the single source of truth and main-thread generation would risk
 * divergence (V9-B05).
 */
function coreSlice(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "SET_PHASE":
      return { ...state, phase: action.phase };

    case "UPDATE_WORLD":
      return {
        ...state,
        world: action.world,
        playerHeyaId: action.world.playerHeyaId || state.playerHeyaId,
        playerOyakataId: action.world.playerHeyaId
          ? (action.world.heyas.get(action.world.playerHeyaId)?.oyakataId ?? state.playerOyakataId)
          : state.playerOyakataId,
        // A world carrying the player's heya means a career is live — leave
        // the menu phase so AppLayout mounts its chrome. Other phases are
        // authoritative (basho flow, recap) and must not be clobbered by
        // routine world ticks.
        phase: state.phase === "menu" && action.world.playerHeyaId ? "interim" : state.phase,
      };

    case "IMPORT_WORLD":
      return {
        ...state,
        world: action.world,
        // Bump the sync revision so GameContext's LOAD_WORLD effect pushes
        // this world to the worker — even mid-tick, where sendCommand would
        // drop it and the in-flight WORLD_UPDATED would then silently
        // revert the player's load (WS3-04).
        uiWorldRevision: (state.uiWorldRevision ?? 0) + 1,
        playerHeyaId: action.world.playerHeyaId || null,
        playerOyakataId: action.world.playerHeyaId
          ? (action.world.heyas.get(action.world.playerHeyaId)?.oyakataId ?? null)
          : null,
        phase: action.world.playerHeyaId ? "interim" : "menu",
      };

    case "SYNC_WORLD":
      // Bump the sync revision only — the uiWorldRevision → LOAD_WORLD
      // effect then pushes the current world to the worker (with pendingTick
      // deferral + retry, unlike a raw sendCommand that drops mid-tick).
      // No world swap and no phase reset: for UI paths that already updated
      // state.world via UPDATE_WORLD (e.g. the style-drift toggle) and only
      // need the worker to converge — LOAD_WORLD's phase reset would eject
      // a mid-basho player to "interim" (V22-02).
      return { ...state, uiWorldRevision: (state.uiWorldRevision ?? 0) + 1 };

    default:
      return state;
  }
}

const baseReducer = combineReducers<GameState, GameAction>([coreSlice, bashoSlice]);

/**
 * Combined Game Reducer — pure state transitions only.
 * Digest building is the responsibility of the UI layer (GameContext selector).
 */
export function gameReducer(state: GameState, action: GameAction): GameState {
  return baseReducer(state, action);
}
