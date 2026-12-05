import { describe, it, expect } from "vitest";
import { shouldHaltAdvance } from "@/engine/npc/decision/shouldHaltAdvance";
import type { WorldState } from "@/engine/types/world";

type LegacyDecisionOverrides = {
  pendingCrisis?: WorldState["decisions"]["pendingCrisis"];
  pendingDecisions?: WorldState["decisions"]["pendingDecisions"];
  resolvedDecisionIds?: WorldState["decisions"]["resolvedDecisionIds"];
  pendingRikishiRequests?: WorldState["decisions"]["pendingRikishiRequests"];
  pendingDegeikoInvites?: WorldState["decisions"]["pendingDegeikoInvites"];
};

function makeWorld(overrides: Partial<WorldState> & LegacyDecisionOverrides = {}): WorldState {
  const {
    pendingCrisis,
    pendingDecisions,
    resolvedDecisionIds,
    pendingRikishiRequests,
    pendingDegeikoInvites,
    decisions: _decisionsRaw,
    ...rest
  } = overrides;
  return {
    competition: {},
    narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
    decisions: {
      ...(overrides.decisions ?? {}),
      ...(pendingCrisis !== undefined ? { pendingCrisis } : {}),
      ...(pendingDecisions !== undefined ? { pendingDecisions } : {}),
      ...(resolvedDecisionIds !== undefined ? { resolvedDecisionIds } : {}),
      ...(pendingRikishiRequests !== undefined ? { pendingRikishiRequests } : {}),
      ...(pendingDegeikoInvites !== undefined ? { pendingDegeikoInvites } : {}),
    },
    year: 2025,
    week: 1,
    dayIndexGlobal: 0,
    cyclePhase: "interim",
    ...rest,
  } as unknown as WorldState;
}

describe("P1.4: shouldHaltAdvance", () => {
  it("returns true when pendingCrisis is set", () => {
    const world = makeWorld({ pendingCrisis: { id: "c1" } as any });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns true when pendingDecisions has a required decision", () => {
    const world = makeWorld({
      pendingDecisions: [{ id: "d1", required: true } as any],
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns false when pendingDecisions has only non-required decisions", () => {
    const world = makeWorld({
      pendingDecisions: [{ id: "d1", required: false } as any],
    });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("returns false when pendingDecisions is empty", () => {
    const world = makeWorld({ pendingDecisions: [] });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("returns false when both pendingCrisis and pendingDecisions are empty", () => {
    const world = makeWorld();
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("returns true when pendingCrisis set AND pendingDecisions has required (accumulated)", () => {
    const world = makeWorld({
      pendingCrisis: { id: "c1" } as any,
      pendingDecisions: [{ id: "d1", required: true } as any],
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns false when pendingDecisions is undefined", () => {
    const world = makeWorld({ pendingDecisions: undefined });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("returns true when multiple required decisions exist", () => {
    const world = makeWorld({
      pendingDecisions: [{ id: "d1", required: true } as any, { id: "d2", required: true } as any],
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns true when pendingDecisions has mixed required and non-required", () => {
    const world = makeWorld({
      pendingDecisions: [{ id: "d1", required: false } as any, { id: "d2", required: true } as any],
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns false when pendingDecisions is null (not undefined)", () => {
    const world = makeWorld({ pendingDecisions: null as unknown as undefined });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  // V7-B14: basho termination is interactive ("End Basho") — a multi-day
  // advance must stop at senshuraku instead of incrementing past day 15.
  it("returns true when an active basho has passed senshuraku (day > 15)", () => {
    const world = makeWorld({
      cyclePhase: "active_basho",
      competition: {
        basho: {
          day: 16,
        },
      } as unknown as WorldState["competition"]["basho"],
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });

  it("returns false during active_basho on or before the final day", () => {
    const world = makeWorld({
      cyclePhase: "active_basho",
      competition: {
        basho: {
          day: 15,
        },
      } as unknown as WorldState["competition"]["basho"],
    });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("returns false for non-basho phases even with a stale currentBasho", () => {
    const world = makeWorld({
      cyclePhase: "interim",
      competition: {
        basho: {
          day: 20,
        },
      } as unknown as WorldState["competition"]["basho"],
    });
    expect(shouldHaltAdvance(world)).toBe(false);
  });

  it("returns true when basho is past day 15 AND a required decision exists", () => {
    const world = makeWorld({
      cyclePhase: "active_basho",
      competition: {
        basho: {
          day: 16,
        },
      } as unknown as WorldState["competition"]["basho"],
      pendingDecisions: [{ id: "d1", required: true } as any],
    });
    expect(shouldHaltAdvance(world)).toBe(true);
  });
});
