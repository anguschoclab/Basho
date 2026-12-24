/**
 * Characterization tests for useMainMenuState — pinned against the unmodified
 * hook before the React Compiler lint refactor (refs-in-render lazy writes,
 * set-state-in-effect, manual memoization). These tests must pass WITHOUT
 * modification after the refactor; any needed change is evidence of a
 * behavior change, not a test bug.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useMainMenuState } from "@/hooks/useMainMenuState";
import * as GameContext from "@/state/game/useGame";
import { createWorldFixture, createHeyaFixture, createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { WorldState } from "@/engine/types/world";

vi.mock("@/state/game/useGame");

let workerWorldRef: WorldState | null = null;
vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: (sel: (s: { workerWorld: WorldState | null }) => unknown) =>
    sel({ workerWorld: workerWorldRef }),
}));

interface MockGameOptions {
  world: WorldState | null;
  playerHeyaId?: string;
}

function mockUseGame({ world, playerHeyaId }: MockGameOptions) {
  const createWorldSpy = vi.fn();
  const quickSave = vi.fn();
  vi.mocked(GameContext.useGame).mockReturnValue(
    malformedInput<ReturnType<typeof GameContext.useGame>>(
      {
        createWorld: createWorldSpy,
        quickSave,
        state: { world, playerHeyaId },
      },
      "hook test mocks only the createWorld/quickSave/state channels of GameContext"
    )
  );
  return { createWorld: createWorldSpy, quickSave };
}

function worldWithHeyas(seed: string, count = 2): WorldState {
  const heyas = new Map();
  const rikishi = new Map();
  for (let i = 0; i < count; i++) {
    const id = `h${i}`;
    heyas.set(id, createHeyaFixture(id, { rikishiIds: [`r${i}`] }));
    rikishi.set(`r${i}`, createRikishiFixture(`r${i}`, { heyaId: id }));
  }
  return createWorldFixture({ seed, heyas, rikishi });
}

describe("useMainMenuState characterization", () => {
  afterEach(() => {
    vi.clearAllMocks();
    workerWorldRef = null;
  });

  it("auto-generates a seed and creates a world when no world exists anywhere", () => {
    const { createWorld } = mockUseGame({ world: null });
    const { result } = renderHook(() => useMainMenuState());
    expect(createWorld).toHaveBeenCalledTimes(1);
    const usedSeed = createWorld.mock.calls[0][0] as string;
    expect(typeof usedSeed).toBe("string");
    expect(usedSeed.length).toBeGreaterThan(0);
    expect(result.current.seed).toBe(usedSeed);
  });

  it("does not auto-create when a worker world is already in transit", () => {
    workerWorldRef = worldWithHeyas("in-transit-seed");
    const { createWorld } = mockUseGame({ world: null });
    renderHook(() => useMainMenuState());
    expect(createWorld).not.toHaveBeenCalled();
  });

  it("syncs seed state to the world seed once the world arrives", () => {
    const world = worldWithHeyas("world-seed-123");
    const { createWorld } = mockUseGame({ world });
    const { result } = renderHook(() => useMainMenuState());
    expect(createWorld).not.toHaveBeenCalled();
    expect(result.current.seed).toBe("world-seed-123");
  });

  it("creates exactly one world even as seed state updates trigger re-renders", () => {
    const { createWorld } = mockUseGame({ world: null });
    const { rerender } = renderHook(() => useMainMenuState());
    rerender();
    rerender();
    expect(createWorld).toHaveBeenCalledTimes(1);
  });

  it("returns empty derivations when no world is loaded", () => {
    workerWorldRef = worldWithHeyas("in-transit"); // suppresses auto-create noise
    mockUseGame({ world: null });
    const { result } = renderHook(() => useMainMenuState());
    expect(result.current.stables).toEqual([]);
    expect(result.current.sekitoriCounts.size).toBe(0);
    expect(result.current.recommendedStables).toEqual([]);
    for (const tier of Object.values(result.current.stablesByStature)) {
      expect(tier).toEqual([]);
    }
  });

  it("derives stable lists from the loaded world", () => {
    const world = worldWithHeyas("seed-x", 2);
    mockUseGame({ world });
    const { result } = renderHook(() => useMainMenuState());
    expect(result.current.stables).toHaveLength(2);
    expect(result.current.sekitoriCounts instanceof Map).toBe(true);
  });

  it("keeps memoized references stable across re-renders with the same world", () => {
    const world = worldWithHeyas("seed-stable");
    mockUseGame({ world });
    const { result, rerender } = renderHook(() => useMainMenuState());
    const first = {
      stables: result.current.stables,
      sekitoriCounts: result.current.sekitoriCounts,
      recommendedStables: result.current.recommendedStables,
      stablesByStature: result.current.stablesByStature,
    };
    rerender();
    expect(result.current.stables).toBe(first.stables);
    expect(result.current.sekitoriCounts).toBe(first.sekitoriCounts);
    expect(result.current.recommendedStables).toBe(first.recommendedStables);
    expect(result.current.stablesByStature).toBe(first.stablesByStature);
  });

  it("handleRerollWorld generates a fresh seed, clears selection, and recreates the world", () => {
    const world = worldWithHeyas("original-seed");
    const { createWorld } = mockUseGame({ world });
    const { result } = renderHook(() => useMainMenuState());
    act(() => {
      result.current.setSelectedHeyaId("h0");
    });
    const callsBefore = createWorld.mock.calls.length;
    act(() => {
      result.current.handleRerollWorld();
    });
    expect(createWorld.mock.calls.length).toBe(callsBefore + 1);
    const newSeed = createWorld.mock.calls.at(-1)?.[0] as string;
    expect(newSeed).not.toBe("original-seed");
    expect(result.current.selectedHeyaId).toBeNull();
    expect(result.current.seed).toBe(newSeed);
  });

  it("handleSetSeed trims the input, creates the world, and hides the seed input", () => {
    const world = worldWithHeyas("seed-a");
    const { createWorld } = mockUseGame({ world });
    const { result } = renderHook(() => useMainMenuState());
    act(() => {
      result.current.setSeed("  custom-seed  ");
      result.current.setShowSeedInput(true);
    });
    const callsBefore = createWorld.mock.calls.length;
    act(() => {
      result.current.handleSetSeed();
    });
    expect(createWorld.mock.calls.length).toBe(callsBefore + 1);
    expect(createWorld.mock.calls.at(-1)?.[0]).toBe("custom-seed");
    expect(result.current.showSeedInput).toBe(false);
  });

  it("handleSetSeed is a no-op for blank input", () => {
    const world = worldWithHeyas("seed-b");
    const { createWorld } = mockUseGame({ world });
    const { result } = renderHook(() => useMainMenuState());
    act(() => {
      result.current.setSeed("   ");
    });
    const callsBefore = createWorld.mock.calls.length;
    act(() => {
      result.current.handleSetSeed();
    });
    expect(createWorld.mock.calls.length).toBe(callsBefore);
  });

  it("quick-saves once when playerHeyaId is set", () => {
    const world = worldWithHeyas("seed-c");
    const { quickSave } = mockUseGame({ world, playerHeyaId: "h0" });
    renderHook(() => useMainMenuState());
    expect(quickSave).toHaveBeenCalled();
  });
});
