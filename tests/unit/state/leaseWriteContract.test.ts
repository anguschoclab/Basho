/**
 * Wave 4 lease write-contract pin — "no hidden second mutation path".
 *
 * The interactive basho session is a checked-out lease: main-thread mutations
 * are only ever ordered back to the worker because world-mutating reducer
 * cases bump `uiWorldRevision`, which the sync machine watches. A case that
 * returns a NEW world object WITHOUT bumping the revision is a hidden write:
 * the player sees it, the worker never does, and the next tick silently
 * reverts it. This pin checks the invariant behaviorally across every
 * reducer/bashoSlice action: new world reference ⟹ revision incremented.
 */
import { describe, expect, it } from "vitest";
import { gameReducer } from "@/state/game/gameReducer";
import * as actions from "@/state/game/gameActions";
import type { GameAction, GameState } from "@/state/game/gameTypes";
import { initialGameState } from "@/state/game/gameTypes";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function bashoWorld(): WorldState {
  const world = makeMockWorld({ cyclePhase: "active_basho" });
  const basho = MockFactory.createBasho();
  return { ...world, competition: { ...world.competition, basho } };
}

function stateWith(world: WorldState): GameState {
  return { ...initialGameState, world, uiWorldRevision: 0, phase: "day_preview" };
}

describe("lease write contract — new world reference requires a revision bump", () => {
  const world = bashoWorld();

  const actionCases: Array<{ label: string; action: GameAction }> = [
    { label: "START_BASHO", action: actions.startBashoAction() },
    { label: "ADVANCE_DAY", action: { type: "ADVANCE_DAY" } as GameAction },
    { label: "SIMULATE_BOUT", action: actions.simulateBoutAction(0) },
    { label: "SET_BOUT_TACTIC", action: actions.setBoutTactic("b1", "OSHI_THRUST") },
    { label: "SIMULATE_ALL_BOUTS", action: actions.simulateAllBouts() },
    { label: "END_BASHO", action: actions.endBashoAction() },
    { label: "IMPORT_WORLD", action: actions.loadWorld(makeMockWorld()) },
    { label: "SYNC_WORLD", action: actions.syncWorld() },
  ];

  it.each(actionCases)(
    "$label: a changed world reference always carries a revision bump",
    ({ action }) => {
      const prev = stateWith(world);
      const next = gameReducer(prev, action);
      if (next.world && next.world !== prev.world) {
        expect(
          next.uiWorldRevision ?? 0,
          "world reference changed without bumping uiWorldRevision — a hidden write the worker will never see"
        ).toBeGreaterThan(prev.uiWorldRevision ?? 0);
      }
    }
  );

  it("SYNC_WORLD always bumps even though the world reference is unchanged (explicit re-order)", () => {
    const prev = stateWith(world);
    const next = gameReducer(prev, actions.syncWorld());
    expect(next.world).toBe(prev.world);
    expect(next.uiWorldRevision ?? 0).toBeGreaterThan(prev.uiWorldRevision ?? 0);
  });

  it("UPDATE_WORLD (worker-authoritative mirror) intentionally does not bump", () => {
    // UPDATE_WORLD is how worker output lands in the reducer — bumping here
    // would echo the worker's own world back to it in a feedback loop. The
    // pin documents the ONE legitimate exception.
    const prev = stateWith(world);
    const mirror = makeMockWorld();
    const next = gameReducer(prev, actions.updateWorld(mirror));
    expect(next.world).toBe(mirror);
    expect(next.uiWorldRevision ?? 0).toBe(prev.uiWorldRevision ?? 0);
  });

  it("END_DAY mutates only phase — no world write, no bump required", () => {
    const prev = stateWith(world);
    const next = gameReducer(prev, actions.endDay());
    expect(next.world).toBe(prev.world);
  });
});
