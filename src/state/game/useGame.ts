import { use } from "react";
import { GameContext } from "@/state/game/gameContextInstance";

/** Returns the GameContext value, throwing when used outside GameProvider. */
export function useGame() {
  const context = use(GameContext);
  if (!context) throw new Error("useGame must be used within a GameProvider");
  return context;
}
