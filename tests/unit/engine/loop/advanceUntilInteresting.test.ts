import { describe, it, expect } from "vitest";
import { shouldHaltAdvance } from "@/engine/npc/decision/shouldHaltAdvance";
import { mockEngineEvent } from "@tests/unit/engine/utils";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function base(): WorldState {
  return makeMockWorld({ year: 2030, week: 5, playerHeyaId: "h-player" });
}

describe("shouldHaltAdvance — advance-until-interesting", () => {
  it("halts on a non-required decision posted this week", () => {
    const world = base();
    world.decisions.pendingDecisions = [
      {
        id: "training-y2030-w5",
        type: "training",
        description: "d",
        deadlineWeek: 6,
        options: [],
        required: false,
      },
    ];
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("does not halt on stale non-required decisions from prior weeks", () => {
    const world = base();
    world.decisions.pendingDecisions = [
      {
        id: "training-y2030-w4",
        type: "training",
        description: "d",
        deadlineWeek: 6,
        options: [],
        required: false,
      },
    ];
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("halts on a new rikishi request created this week", () => {
    const world = base();
    world.decisions.pendingRikishiRequests = [
      {
        id: "req-1",
        rikishiId: "r1",
        heyaId: "h-player",
        type: "request_rest",
        createdWeek: 5,
        reason: "fatigue",
      },
    ];
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("halts on a major event scoped to the player's stable this week", () => {
    const world = base();
    world.narrative.events = {
      version: "1.0.0",
      dedupe: {},
      log: [
        mockEngineEvent({ id: "e1", type: "GOVERNANCE_RULING", year: 2030, week: 5, phase: "weekly", category: "discipline", importance: "major", scope: "heya", heyaId: "h-player", title: "t", summary: "s" }),
      ],
    };
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("does not halt on minor events or other stables' news", () => {
    const world = base();
    world.narrative.events = {
      version: "1.0.0",
      dedupe: {},
      log: [
        mockEngineEvent({ id: "e1", type: "GOVERNANCE_RULING", year: 2030, week: 5, phase: "weekly", category: "discipline", importance: "minor", scope: "heya", heyaId: "h-player", title: "t", summary: "s" }),
        mockEngineEvent({ id: "e2", type: "GOVERNANCE_RULING", year: 2030, week: 5, phase: "weekly", category: "discipline", importance: "headline", scope: "heya", heyaId: "h-other", title: "t", summary: "s" }),
      ],
    };
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("halts on a major event scoped to the whole world this week", () => {
    const world = base();
    world.narrative.events = {
      version: "1.0.0",
      dedupe: {},
      log: [
        mockEngineEvent({ id: "e1", type: "BASHO_STATUS", year: 2030, week: 5, phase: "weekly", category: "basho", importance: "major", scope: "world", title: "t", summary: "s" }),
      ],
    };
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("halts on a headline event scoped to the player's stable", () => {
    const world = base();
    world.narrative.events = {
      version: "1.0.0",
      dedupe: {},
      log: [
        mockEngineEvent({ id: "e1", type: "GOVERNANCE_RULING", year: 2030, week: 5, phase: "weekly", category: "discipline", importance: "headline", scope: "heya", heyaId: "h-player", title: "t", summary: "s" }),
      ],
    };
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("does not halt on a rikishi request created in a prior week", () => {
    const world = base();
    world.decisions.pendingRikishiRequests = [
      {
        id: "req-1",
        rikishiId: "r1",
        heyaId: "h-player",
        type: "request_rest",
        createdWeek: 4,
        reason: "fatigue",
      },
    ];
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("does not halt on major events from a different week or year", () => {
    const world = base();
    world.narrative.events = {
      version: "1.0.0",
      dedupe: {},
      log: [
        mockEngineEvent({ id: "e1", type: "GOVERNANCE_RULING", year: 2030, week: 4, phase: "weekly", category: "discipline", importance: "major", scope: "heya", heyaId: "h-player", title: "t", summary: "s" }),
        mockEngineEvent({ id: "e2", type: "GOVERNANCE_RULING", year: 2029, week: 5, phase: "weekly", category: "discipline", importance: "headline", scope: "world", title: "t", summary: "s" }),
      ],
    };
    expect(shouldHaltAdvance(world)).toBe(false);
  });
});
