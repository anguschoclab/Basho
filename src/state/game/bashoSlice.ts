import type { GameState, GameAction } from "@/state/game/gameTypes";
import type { BoutResult } from "@/engine/types/basho";
import type { BoutTactic } from "@/engine/types/combat";
import type { WorldState } from "@/engine/types/world";
import * as worldEngine from "@/engine/core/world";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { BASHO_FINAL_DAY } from "@/constants/engine/calendar";

/**
 * P3.4: bashoSlice is now fully immutable — no cloneWorldForTick needed.
 * All worldEngine.* functions return new WorldState objects via resolveImpacts.
 * P2.4: SIMULATE_ALL_BOUTS and SIM_FULL_BASHO pre-compute todays bouts
 * instead of using a 64-iteration loop with re-filtering.
 *
 * V5-B09: player tactics live on `world.competition.boutTactics` (not reducer-only state)
 * and every world-mutating case bumps `uiWorldRevision`, which GameContext
 * watches to push LOAD_WORLD to the worker. Without that sync the worker's
 * stale world re-resolved the day without tactics on the next TICK_DAY and
 * overwrote what the player watched.
 */
export function bashoSlice(state: GameState, action: GameAction): GameState {
  if (!state.world) return state;

  const bump = state.uiWorldRevision ?? 0;

  switch (action.type) {
    case "START_BASHO": {
      const world = worldEngine.startBasho(state.world, state.world.competition.bashoName);
      return {
        ...state,
        world,
        phase: "day_preview",
        currentBoutIndex: 0,
        lastBoutResult: null,
        boutTactics: {},
        uiWorldRevision: bump + 1,
      };
    }

    case "ADVANCE_DAY": {
      if (!state.world.competition.basho) return state;
      const world = worldEngine.advanceBashoDay(state.world);
      const day = world.competition.basho?.day ?? 0;
      if (day > BASHO_FINAL_DAY) {
        return { ...state, world, phase: "basho_results", uiWorldRevision: bump + 1 };
      }
      return {
        ...state,
        world,
        phase: "day_preview",
        currentBoutIndex: 0,
        lastBoutResult: null,
        boutTactics: {},
        uiWorldRevision: bump + 1,
      };
    }

    case "SIMULATE_BOUT":
      return simulateSingleBout(state, action, bump);

    case "SET_BOUT_TACTIC":
      return {
        ...state,
        world: {
          ...state.world,
          competition: {
            ...state.world.competition,
            boutTactics: {
              ...(state.world.competition.boutTactics ?? {}),
              [action.boutId]: action.tactic,
            },
          },
        },
        boutTactics: {
          ...state.boutTactics,
          [action.boutId]: action.tactic,
        },
        uiWorldRevision: bump + 1,
      };

    case "SIMULATE_ALL_BOUTS": {
      if (!state.world.competition.basho) return state;
      const { world, lastResult } = simulateTodaysBouts(state, state.world);
      return {
        ...state,
        world,
        lastBoutResult: lastResult ?? state.lastBoutResult,
        phase: "day_results",
        uiWorldRevision: bump + 1,
      };
    }

    case "END_DAY":
      return { ...state, phase: "day_results" };

    case "END_BASHO": {
      if (!state.world.competition.basho) return state;
      let world = worldEngine.endBasho(state.world);
      const banzukeImpact = worldEngine.publishBanzukeUpdate(world);
      world = resolveImpacts(world, [banzukeImpact]);
      return {
        ...state,
        world,
        phase: "basho_recap",
        currentBoutIndex: 0,
        lastBoutResult: null,
        uiWorldRevision: bump + 1,
      };
    }

    default:
      return state;
  }
}

/** Resolves the player tactic for a bout from world/reducer state. */
function resolvePlayerTactic(
  state: GameState,
  world: WorldState,
  boutId: string | undefined
): BoutTactic | undefined {
  return ((boutId ? world.competition.boutTactics?.[boutId] : undefined) ??
    (boutId ? state.boutTactics?.[boutId] : undefined)) as BoutTactic | undefined;
}

function simulateSingleBout(
  state: GameState,
  action: Extract<GameAction, { type: "SIMULATE_BOUT" }>,
  bump: number
): GameState {
  if (!state.world) return state;
  if (!state.world.competition.basho) return state;
  const basho = state.world.competition.basho;
  const todays = basho.matches.filter((m) => m.day === basho.day && !m.result);
  // V21-06: two index domains used to be conflated here — the no-boutId
  // path read action.boutIndex as an index into the UNPLAYED list while
  // callers (keyboard 'N', digest-derived nextBoutIndex) pass a
  // display-domain index over ALL of today's bouts. Once any bout resolves
  // the domains diverge and 'N' skipped ahead or dead-keyed. The only
  // unambiguous "next" is the first unplayed bout; boutId resolves to its
  // unplayed-list position, and an already-resolved boutId is a no-op
  // instead of silently resolving a different bout.
  let unplayedIndex = 0;
  if (action.boutId) {
    const idx = todays.findIndex((m) => m.boutId === action.boutId);
    if (idx < 0) return state;
    unplayedIndex = idx;
  }
  const target = todays[unplayedIndex];
  if (!target) return state;
  const playerTactic = (state.world.competition.boutTactics?.[target.boutId] ??
    state.boutTactics?.[target.boutId]) as BoutTactic | undefined;
  const { world, result } = worldEngine.simulateBoutForToday(
    state.world,
    unplayedIndex,
    playerTactic
  );
  return {
    ...state,
    world,
    lastBoutResult: result ?? state.lastBoutResult,
    // Progress-only counter — no caller feeds it back into the unplayed
    // domain (V21-06). 'N' always resolves todays[0].
    currentBoutIndex: state.currentBoutIndex + 1,
    uiWorldRevision: bump + 1,
  };
}

/**
 * Simulates every unplayed bout of the current day, in order, carrying the
 * player tactic for each bout. Returns the resolved world and the last result.
 */
function simulateTodaysBouts(
  state: GameState,
  startWorld: WorldState
): { world: WorldState; lastResult: BoutResult | null } {
  let world = startWorld;
  let lastResult: BoutResult | null = null;
  const basho = world.competition.basho;
  if (!basho) return { world, lastResult };
  const todays = (basho.matches ?? []).filter((m) => m.day === basho.day && !m.result);
  for (const match of todays) {
    const playerTactic = resolvePlayerTactic(state, world, match?.boutId);
    const result = worldEngine.simulateBoutForToday(world, 0, playerTactic);
    world = result.world;
    if (result.result) lastResult = result.result;
  }
  return { world, lastResult };
}
