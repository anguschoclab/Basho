/**
 * src/state/game/GameContext.tsx
 * ===========================
 * Game State Context Provider
 *
 * Provides the main game state context with actions for world management,
 * basho simulation, and UI interactions. Action domains live under
 * ./provider/ — this component only composes them.
 *
 * @see gameReducer for the main reducer logic
 * @see gameActions for action creators
 * @see gameTypes for type definitions
 */

import { useReducer, useMemo, useTransition, useEffect, ReactNode } from "react";
import { registerElectronStorage } from "@/state/game/electronStorageProvider";

// Register electron-store as the engine's storage backend (falls back to localStorage for web builds)
registerElectronStorage();

import { initialGameState } from "@/state/game/gameTypes";
import { gameReducer } from "@/state/game/gameReducer";

// Re-export types so existing imports from GameContext still work
export type { GamePhase, GameState } from "@/state/game/gameTypes";

import { GameContext, type GameContextValue } from "@/state/game/gameContextInstance";
import { useWorkerSync } from "@/state/game/provider/useWorkerSync";
import { useFlowActions } from "@/state/game/provider/useFlowActions";
import { useCommandActions } from "@/state/game/provider/useCommandActions";
import { useSaveQueryActions } from "@/state/game/provider/useSaveQueryActions";

// === PROVIDER ===

/**
 * Game provider component.
 * Wraps the application with the game context provider.
 *
 * @param {Object} props - Component props
 * @param {ReactNode} props.children - Child components to wrap
 */
export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, initialGameState);
  const [isPending, startTransition] = useTransition();

  const { digest } = useWorkerSync(state, dispatch, startTransition, isPending);
  const flow = useFlowActions(state, dispatch, startTransition);
  const commands = useCommandActions(state);
  const saves = useSaveQueryActions(state, dispatch);

  const value: GameContextValue = useMemo(
    () => ({ state, digest, isPending, ...flow, ...commands, ...saves }),
    [state, digest, isPending, flow, commands, saves]
  );

  // E2E/debug bridge — the canonical updateWorld + syncWorld pair, exposed
  // alongside the existing __BASHO_WORLD__/__BASHO_STORE__ handles so test
  // fixtures graft world state through the real uiWorldRevision → LOAD_WORLD
  // sync instead of posting raw clientRevision:0 loads to the worker.
  useEffect(() => {
    (window as { __BASHO_GAME_ACTIONS__?: unknown }).__BASHO_GAME_ACTIONS__ = {
      updateWorld: flow.updateWorld,
      syncWorld: flow.syncWorld,
    };
  }, [flow]);

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

// === HOOK ===
// useGame has been moved to ./useGame.ts to satisfy react-refresh/only-export-components.
