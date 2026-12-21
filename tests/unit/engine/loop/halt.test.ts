import { describe, it, expect } from "vitest";
import { shouldHaltAdvance } from "@/engine/npc/decision/shouldHaltAdvance";
import type { WorldState } from "@/engine/types/world";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { ActiveCrisis } from "@/engine/types/crises";

type DecisionEntry = NonNullable<WorldState["decisions"]["pendingDecisions"]>[number];

function crisis(id: string): ActiveCrisis {
  return {
    id,
    title: `Crisis ${id}`,
    description: "test crisis",
    options: [{ id: "opt-1", label: "Acknowledge" }],
  };
}

function decision(id: string, required: boolean): DecisionEntry {
  return {
    id,
    type: "test",
    description: `Decision ${id}`,
    deadlineWeek: 10,
    options: [{ id: "opt-1", label: "Yes", impact: "none" }],
    required,
  };
}

function makeWorld(overrides: Parameters<typeof makeMockWorld>[0] = {}): WorldState {
  return makeMockWorld({ cyclePhase: "interim", ...overrides });
}

describe("P1.4: shouldHaltAdvance", () => {
  it("returns true when pendingCrisis is set", () => {
    const world = makeWorld({ decisions: { pendingCrisis: crisis("c1") } });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns true when pendingDecisions has a required decision", () => {
    const world = makeWorld({
      decisions: { pendingDecisions: [decision("d1", true)] },
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns false when pendingDecisions has only non-required decisions", () => {
    const world = makeWorld({
      decisions: { pendingDecisions: [decision("d1", false)] },
    });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("returns true when both crisis and required decision are pending", () => {
    const world = makeWorld({
      decisions: {
        pendingCrisis: crisis("c1"),
        pendingDecisions: [decision("d1", true)],
      },
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns true with multiple required decisions", () => {
    const world = makeWorld({
      decisions: { pendingDecisions: [decision("d1", true), decision("d2", true)] },
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns true when any one decision is required", () => {
    const world = makeWorld({
      decisions: { pendingDecisions: [decision("d1", false), decision("d2", true)] },
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns false when pendingDecisions is null (not undefined)", () => {
    // Deliberate malformed input: null instead of undefined — the halt check
    // must treat it as absence rather than crashing on .length access.
    const world = makeWorld({
      decisions: {
        pendingDecisions: malformedInput<undefined>(null, "null pendingDecisions treated as absent"),
      },
    });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  // V7-B14: basho termination is interactive ("End Basho") — a multi-day
  // advance must stop at senshuraku instead of incrementing past day 15.
  it("returns true when an active basho has passed senshuraku (day > 15)", () => {
    const world = makeWorld({
      cyclePhase: "active_basho",
      currentBasho: makeMockBasho({ day: 16 }),
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns false during active_basho on or before the final day", () => {
    const world = makeWorld({
      cyclePhase: "active_basho",
      currentBasho: makeMockBasho({ day: 15 }),
    });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("returns false for non-basho phases even with a stale currentBasho", () => {
    const world = makeWorld({
      cyclePhase: "interim",
      currentBasho: makeMockBasho({ day: 20 }),
    });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("returns true when basho is past day 15 AND a required decision exists", () => {
    const world = makeWorld({
      cyclePhase: "active_basho",
      currentBasho: makeMockBasho({ day: 16 }),
      decisions: { pendingDecisions: [decision("d1", true)] },
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });
});
