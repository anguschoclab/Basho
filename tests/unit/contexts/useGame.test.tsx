import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useGame } from "@/state/game/useGame";
import { GameContext } from "@/state/game/gameContextInstance";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";

describe("useGame hook", () => {
  it("throws when used outside GameProvider", () => {
    expect(() => renderHook(() => useGame())).toThrow("useGame must be used within a GameProvider");
  });

  it("returns context value when inside GameProvider", () => {
    const mockValue = mockGameContext({ state: { world: null } });
    const { result } = renderHook(() => useGame(), {
      wrapper: ({ children }) => (
        <GameContext.Provider value={mockValue}>{children}</GameContext.Provider>
      ),
    });
    expect(result.current).toBe(mockValue);
  });
});
