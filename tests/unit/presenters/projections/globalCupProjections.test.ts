/**
 * globalCupProjections.test.ts
 *
 * V22-21 — completed-cup visibility.
 *
 * Finalization writes `phase: "complete", isActive: false`. A gate on
 * `isActive` alone therefore makes every completed cup invisible the moment
 * it ends: the champion the player just watched being crowned vanishes from
 * the page and widget. Viewability must be "active OR completed" — while an
 * inactive non-completed shell (e.g. a registration stub) is correctly not a
 * viewable tournament.
 */

import { describe, it, expect } from "vitest";
import { projectGlobalCup } from "@/presenters/projections/globalCupProjections";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";
import type { GlobalCupState, GlobalCupPhase } from "@/engine/types/globalCup";
import type { WorldState } from "@/engine/types/world";

function cupState(overrides: Partial<GlobalCupState> = {}): GlobalCupState {
  return {
    year: 2026,
    phase: "quarterfinals",
    isActive: true,
    participants: [
      {
        rikishiId: "r1",
        shikona: "Terunofuji",
        rank: "yokozuna",
        heyaId: "h1",
        nationality: "Mongolia",
        isChallenger: false,
        seed: 1,
      },
    ],
    bracket: [],
    startedAtWeek: 1,
    ...overrides,
  };
}

function worldWithCup(cup: GlobalCupState | undefined): WorldState {
  return MockFactory.createWorld({
    ...(cup ? { globalCup: cup } : {}),
    rikishi: new Map([
      ["r1", mockRikishi("r1", { shikona: "Terunofuji", heyaId: "h1" })],
    ]),
    heyas: new Map([["h1", mockHeya("h1", { name: "Isegahama" })]]),
  });
}

describe("projectGlobalCup — viewability contract", () => {
  it("returns null when no cup exists", () => {
    expect(projectGlobalCup(worldWithCup(undefined))).toBeNull();
  });

  it("returns null for an inactive non-completed shell — not a viewable tournament", () => {
    const cup = cupState({ phase: "registration", isActive: false });
    expect(projectGlobalCup(worldWithCup(cup))).toBeNull();
  });

  it("projects an active cup", () => {
    const cup = cupState({ phase: "semifinals", isActive: true });
    const projection = assertDefined(projectGlobalCup(worldWithCup(cup)));
    expect(projection.isActive).toBe(true);
    expect(projection.phase).toBe("semifinals");
  });

  it("projects a completed cup even though isActive is false — the champion remains visible", () => {
    // This is the production-real terminal state: finalization writes
    // phase "complete" AND isActive false in the same impact.
    const cup = cupState({
      phase: "complete" as GlobalCupPhase,
      isActive: false,
      championId: "r1",
      completedAtWeek: 6,
    });
    const projection = assertDefined(projectGlobalCup(worldWithCup(cup)));
    expect(projection.isActive).toBe(false);
    expect(projection.phase).toBe("complete");
  });

  it("resolves the champion identity for a JSA champion present in world.rikishi", () => {
    const cup = cupState({ phase: "complete", isActive: false, championId: "r1" });
    const projection = assertDefined(projectGlobalCup(worldWithCup(cup)));
    expect(projection.champion).not.toBeNull();
    expect(projection.champion?.shikona).toBe("Terunofuji");
    expect(projection.champion?.heyaName).toBe("Isegahama");
  });

  it("keeps champion null when the champion is not resolvable in world.rikishi", () => {
    // Generated-challenger identity fallback is the explicitly deferred
    // participant-model issue — the projection must not crash on it.
    const cup = cupState({ phase: "complete", isActive: false, championId: "ghost" });
    const projection = assertDefined(projectGlobalCup(worldWithCup(cup)));
    expect(projection.champion).toBeNull();
  });
});
