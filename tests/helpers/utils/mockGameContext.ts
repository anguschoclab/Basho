import type { GameContextValue } from "@/state/game/gameContextInstance";
import type { GameState } from "@/state/game/gameTypes";

/**
 * Complete, type-honest `GameContextValue` for component tests — the seam
 * that previously forced `{ state } as any` casts at every `useGame` mock.
 * All methods default to no-ops (or `true` for the boolean-returning
 * commands, matching their unguarded success path); every property can be
 * overridden with correct types.
 *
 * Contract-pinned in `tests/unit/helpers/mockGameContext.test.ts`.
 */

const noop = () => {};
const yes = () => true;

/** Canonical complete GameState — exported for tests that need the bare state object. */
export function mockGameState(overrides: Partial<GameState> = {}): GameState {
  return { ...baseState(), ...overrides };
}

function baseState(): GameState {
  return {
    phase: "menu",
    world: null,
    digest: null,
    currentBoutIndex: 0,
    lastBoutResult: null,
    playerHeyaId: null,
    playerOyakataId: null,
    isAutoPlaying: false,
    boutTactics: {},
  };
}

type MockGameContextOverrides = Omit<Partial<GameContextValue>, "state"> & {
  state?: Partial<GameState>;
};

export function mockGameContext(
  overrides: MockGameContextOverrides = {}
): GameContextValue {
  const base: GameContextValue = {
    state: baseState(),
    digest: null,
    isPending: false,
    createWorld: noop,
    setPhase: noop,
    startBasho: noop,
    advanceDay: noop,
    simulateBout: yes,
    setBoutTactic: noop,
    simulateAllBouts: noop,
    endDay: noop,
    endBasho: yes,
    simFullBasho: noop,
    tickMultipleDays: noop,
    advanceInterim: noop,
    advanceOneDay: noop,
    issueRuling: noop,
    goOnHoliday: noop,
    saveToSlot: yes,
    loadFromSlot: yes,
    loadWorldDirect: noop,
    quickSave: yes,
    loadFromAutosave: yes,
    hasAutosave: yes,
    getSaveSlots: () => [],
    getRikishi: () => undefined,
    getHeya: () => undefined,
    getCurrentDayMatches: () => [],
    getStandings: () => [],
    updateWorld: noop,
    syncWorld: noop,
    advanceTutorialStep: noop,
    setTutorialFlag: noop,
    finishExhibition: noop,
    completeTutorial: noop,
    buildInfrastructure: noop,
    repairInfrastructure: noop,
    assignMentor: noop,
    removeMentor: noop,
    addSparringPair: noop,
    removeSparringPair: noop,
    bookmarkEntity: noop,
    unbookmarkEntity: noop,
    updateBookmarkNote: noop,
    isBookmarked: yes,
    recruitSponsor: yes,
    applyPressConference: noop,
    setHeyaDiet: noop,
    retireRikishi: noop,
    spendPoliticalCapital: noop,
    setScoutingInvestment: yes,
    setKeshoConfig: noop,
    investInFacility: noop,
  };

  const { state: stateOverrides, ...contextOverrides } = overrides;
  const merged: GameContextValue = { ...base, ...contextOverrides };
  if (stateOverrides) {
    merged.state = { ...baseState(), ...stateOverrides };
  }
  return merged;
}
