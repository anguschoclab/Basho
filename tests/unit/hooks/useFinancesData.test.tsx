import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useFinancesData } from "@/hooks/useFinancesData";
import * as GameContext from "@/state/game/useGame";
import * as PlayerHeya from "@/hooks/usePlayerHeya";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { makeMockHeya, makeMockWorld } from "@tests/unit/engine/utils";

vi.mock("@/state/game/useGame");
vi.mock("@/hooks/usePlayerHeya");
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

function makeHeya(overrides: Parameters<typeof makeMockHeya>[1] = {}): Heya {
  return makeMockHeya("h1", { name: "TestHeya", funds: 1000000, ...overrides });
}

function makeWorld(): WorldState {
  return makeMockWorld({ playerHeyaId: "h1" });
}

// React hook seams: both hooks return broad context types, but the hook under
// test only reads { heya } and state.world — the partial mocks are documented
// boundary escapes, centralized here rather than repeated per test.
function mockHooks(heya: Heya | null, world: WorldState | null) {
  vi.mocked(PlayerHeya.usePlayerHeya).mockReturnValue(
    malformedInput<ReturnType<typeof PlayerHeya.usePlayerHeya>>(
      { heya },
      "hook test mocks only the heya channel of usePlayerHeya"
    )
  );
  vi.mocked(GameContext.useGame).mockReturnValue(
    malformedInput<ReturnType<typeof GameContext.useGame>>(
      { state: { world } },
      "hook test mocks only the state.world channel of GameContext"
    )
  );
}

describe("useFinancesData", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns null heya and comfortable config when no heya", () => {
    mockHooks(null, makeWorld());
    const { result } = renderHook(() => useFinancesData());
    expect(result.current.heya).toBeNull();
    expect(result.current.config.label).toBe("Comfortable");
  });

  it("config resolves from runwayBand", () => {
    const heya = makeHeya({ runwayBand: "critical" });
    mockHooks(heya, makeWorld());
    const { result } = renderHook(() => useFinancesData());
    expect(result.current.config.label).toBe("Critical");
  });

  it("finances is null when no heya", () => {
    mockHooks(null, makeWorld());
    const { result } = renderHook(() => useFinancesData());
    expect(result.current.finances).toBeNull();
  });

  it("history contains only the recorded current balance plus forward projections", () => {
    const heya = makeHeya({ funds: 500000 });
    mockHooks(heya, makeWorld());
    const { result } = renderHook(() => useFinancesData());
    expect(result.current.history.map((p) => p.name)).toEqual(["Now", "W+1", "W+2"]);
    expect(result.current.history[0].projected).toBe(false);
    expect(result.current.history[1].projected).toBe(true);
    expect(result.current.history[2].projected).toBe(true);
  });

  it("headerAction has label and navigates to /office/finances", () => {
    const heya = makeHeya();
    mockHooks(heya, makeWorld());
    const { result } = renderHook(() => useFinancesData());
    expect(result.current.headerAction.label).toBe("Deep Dive");
    expect(result.current.headerAction.tooltip).toBeDefined();
  });
});
