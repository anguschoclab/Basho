/**
 * src/state/game/gameActions.ts
 * ============================
 * Action creators for the GameContext reducer.
 *
 * Provides type-safe action creators for all game state mutations.
 * Actions are dispatched to the gameReducer to update the game state.
 *
 * @see gameReducer for the main reducer logic
 * @see gameTypes for action type definitions
 */

import type { GameAction, GamePhase } from "@/state/game/gameTypes";
import type { WorldState } from "@/engine/types/world";

/**
 * Sets the current game phase.
 *
 * @param {GamePhase} phase - The phase to set.
 * @returns {GameAction} SET_PHASE action.
 */
export const setPhase = (phase: GamePhase): GameAction => ({
  type: "SET_PHASE",
  phase,
});

/**
 * Starts a new basho.
 *
 * @returns {GameAction} START_BASHO action.
 */
export const startBashoAction = (): GameAction => ({
  type: "START_BASHO",
});

/**
 * Simulates a specific bout.
 *
 * @param {number} boutIndex - The index of the bout to simulate.
 * @returns {GameAction} SIMULATE_BOUT action.
 */
export const simulateBoutAction = (boutIndex: number, boutId?: string): GameAction => ({
  type: "SIMULATE_BOUT",
  boutIndex,
  boutId,
});

/**
 * Sets the tactic for a specific bout.
 *
 * @param {string} boutId - The bout ID.
 * @param {import("@/engine/types/combat").BoutTactic} tactic - The tactic to set.
 * @returns {GameAction} SET_BOUT_TACTIC action.
 */
export const setBoutTactic = (
  boutId: string,
  tactic: import("@/engine/types/combat").BoutTactic
): GameAction => ({
  type: "SET_BOUT_TACTIC",
  boutId,
  tactic,
});

/**
 * Simulates all bouts for the current day.
 *
 * @returns {GameAction} SIMULATE_ALL_BOUTS action.
 */
export const simulateAllBouts = (): GameAction => ({
  type: "SIMULATE_ALL_BOUTS",
});

/**
 * Ends the current day.
 *
 * @returns {GameAction} END_DAY action.
 */
export const endDay = (): GameAction => ({
  type: "END_DAY",
});

/**
 * Ends the current basho.
 *
 * @returns {GameAction} END_BASHO action.
 */
export const endBashoAction = (): GameAction => ({
  type: "END_BASHO",
});

/**
 * Updates the world state with a new world.
 *
 * @param {WorldState} world - The new world state.
 * @returns {GameAction} UPDATE_WORLD action.
 */
export const updateWorld = (world: WorldState): GameAction => ({
  type: "UPDATE_WORLD",
  world,
});

/**
 * Loads a saved world state.
 *
 * @param {WorldState} world - The world state to load.
 * @returns {GameAction} LOAD_WORLD action.
 */
export const loadWorld = (world: WorldState): GameAction => ({
  type: "IMPORT_WORLD",
  world,
});

/**
 * Requests a UI→worker world sync for the CURRENT state.world — bumps
 * uiWorldRevision only (no world swap, no phase reset). Used by paths that
 * already updated state.world via UPDATE_WORLD and need the worker copy to
 * converge with pendingTick-safe retry (V22-02).
 */
export const syncWorld = (): GameAction => ({ type: "SYNC_WORLD" });
