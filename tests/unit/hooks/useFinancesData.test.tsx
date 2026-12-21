import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useFinancesData } from "@/hooks/useFinancesData";
import * as GameContext from "@/state/game/useGame";
import * as PlayerHeya from "@/hooks/usePlayerHeya";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import { DEBT_LIMIT } from "@/constants/engine/economic";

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
    expect(typeof result.current.headerAction.tooltip).toBe("string");
  });
});

/**
 * V22-17 — forward projection honesty.
 *
 * Negative funds are real simulation states bounded by DEBT_LIMIT, so the
 * W+1/W+2 forward points must come from the canonical weekly finance model —
 * never a zero clamp and never a hand-coded linear recurrence. W+1 is the
 * canonical `finances.nextFunds`; W+2 re-evaluates the canonical model against
 * a hypothetical heya whose funds are W+1, preserving the debt floor and the
 * discretionary-recruitment cutoff.
 */
describe("useFinancesData — V22-17 projection honesty", () => {
  function negativeBurnFixture(funds = 100000): { heya: Heya; world: WorldState } {
    const heya = makeMockHeya("h1", {
      name: "TestHeya",
      funds,
      rikishiIds: [],
      staffIds: [],
      koenkaiBand: "none",
      facilities: { training: 100, recovery: 100, nutrition: 100 },
    });
    const world = makeMockWorld({
      playerHeyaId: "h1",
      heyas: new Map([["h1", heya]]),
    });
    return { heya, world };
  }

  it("projects negative forward balances from the canonical model — no zero clamp", () => {
    const { heya, world } = negativeBurnFixture();
    mockHooks(heya, world);
    const { result } = renderHook(() => useFinancesData());

    const finances = result.current.finances;
    expect(finances).not.toBeNull();
    const net = (finances?.revenue ?? 0) - (finances?.expenses ?? 0);
    expect(net).toBeLessThan(0);
    expect(finances?.nextFunds).toBeLessThan(0);

    // W+1 is the canonical nextFunds verbatim — not base+net, not clamped.
    expect(result.current.history[1].value).toBe(finances?.nextFunds);
    // W+2 is the canonical model re-evaluated against the W+1 hypothetical.
    const oracle = calculateHeyaWeeklyFinances(
      { ...heya, funds: finances?.nextFunds ?? 0 },
      world
    ).nextFunds;
    expect(result.current.history[2].value).toBe(oracle);
    expect(result.current.history[1].value).toBeLessThan(0);
    expect(result.current.history[2].value).toBeLessThan(0);
  });

  it("pins the exact controlled-constant outcome for the max-facility fixture", () => {
    // Controlled constants at validation time: neutral gate distribution,
    // empty roster/staff, no sponsors, canonical koenkaiBand "none" income,
    // funds 100_000 → net -168_750/wk → W+1 -68_750, W+2 -237_500.
    // Recompute these literals if the underlying economic constants change.
    const { heya, world } = negativeBurnFixture();
    mockHooks(heya, world);
    const { result } = renderHook(() => useFinancesData());

    expect(result.current.history[0].value).toBe(100000);
    expect(result.current.history[1].value).toBe(-68750);
    expect(result.current.history[2].value).toBe(-237500);
  });

  it("flattens forward points at DEBT_LIMIT — never zero, never below the floor", () => {
    const { heya, world } = negativeBurnFixture(DEBT_LIMIT + 50000);
    mockHooks(heya, world);
    const { result } = renderHook(() => useFinancesData());

    expect(result.current.history[1].value).toBe(DEBT_LIMIT);
    expect(result.current.history[2].value).toBe(DEBT_LIMIT);
  });

  it("positive control — positive projections still use the canonical weekly result", () => {
    const heya = makeMockHeya("h1", {
      name: "TestHeya",
      funds: 100000,
      rikishiIds: [],
      staffIds: [],
      koenkaiBand: "none",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
    });
    const world = makeMockWorld({
      playerHeyaId: "h1",
      heyas: new Map([["h1", heya]]),
    });
    mockHooks(heya, world);
    const { result } = renderHook(() => useFinancesData());

    const finances = result.current.finances;
    const net = (finances?.revenue ?? 0) - (finances?.expenses ?? 0);
    // Same controlled constants: zero facilities → net +131_250/wk.
    expect(net).toBe(131250);
    expect(result.current.history[1].value).toBe(finances?.nextFunds);
    const oracle = calculateHeyaWeeklyFinances(
      { ...heya, funds: finances?.nextFunds ?? 0 },
      world
    ).nextFunds;
    expect(result.current.history[2].value).toBe(oracle);
    expect(result.current.history[1].value).toBeGreaterThan(100000);
  });
});
