/**
 * useBashoPageState.endBasho.test.tsx
 * ===================================
 * T3 — confirmEndBasho must not navigate to /recap when the END_BASHO
 * dispatch was dropped (tick in flight). Pre-fix the navigation was
 * unconditional: the player landed on a bogus recap screen while the basho
 * was still active on the basho page, with no way back into the flow.
 *
 * Seam: useGame is mocked so endBasho's acceptance boolean is controlled;
 * useNavigate is mocked to observe navigation. The world is null — the
 * confirm handler does not depend on projections.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

const mockNavigate = vi.fn();
const mockEndBasho = vi.fn<() => boolean>();

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock("@/state/game/useGame", () => ({
  useGame: () => ({
    state: { world: null, phase: "active_basho", uiWorldRevision: 0, lastBoutResult: null },
    simulateBout: vi.fn(),
    simulateAllBouts: vi.fn(),
    advanceDay: vi.fn(),
    endBasho: mockEndBasho,
    setBoutTactic: vi.fn(),
  }),
}));

import { useBashoPageState } from "@/hooks/useBashoPageState";

describe("useBashoPageState — confirmEndBasho navigation honesty", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not navigate to /recap when END_BASHO is dropped mid-tick", () => {
    mockEndBasho.mockReturnValue(false);
    const { result } = renderHook(() => useBashoPageState());

    act(() => result.current.confirmEndBasho());

    expect(mockEndBasho).toHaveBeenCalledTimes(1);
    expect(
      mockNavigate,
      "navigation to a bogus recap must not happen when the mutation was dropped"
    ).not.toHaveBeenCalled();

    // Positive control in the same test: once the mutation is accepted the
    // navigation DOES fire — the negative above is drop handling, not a
    // broken navigation seam.
    mockEndBasho.mockReturnValue(true);
    act(() => result.current.confirmEndBasho());
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/recap" });
  });

  it("navigates to /recap when END_BASHO is accepted", () => {
    mockEndBasho.mockReturnValue(true);
    const { result } = renderHook(() => useBashoPageState());

    act(() => result.current.confirmEndBasho());

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/recap" });
  });
});
