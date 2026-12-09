import { describe, expect, it, vi } from "vitest";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import type { GameContextValue } from "@/state/game/gameContextInstance";

describe("mockGameContext", () => {
  it("produces a complete GameContextValue with no type escapes", () => {
    const ctx: GameContextValue = mockGameContext();
    // The assignment above is the contract — it must typecheck without casts.
    expect(ctx.state.phase).toBeTruthy();
    expect(ctx.state.world).toBeNull();
    expect(ctx.digest).toBeNull();
    expect(typeof ctx.createWorld).toBe("function");
    expect(typeof ctx.advanceDay).toBe("function");
    expect(typeof ctx.simulateBout).toBe("function");
  });

  it("every context method is a callable no-op by default", () => {
    const ctx = mockGameContext();
    expect(() => {
      ctx.createWorld("seed");
      ctx.setPhase("menu");
      ctx.advanceDay();
      ctx.simulateAllBouts();
      ctx.endDay();
      ctx.quickSave();
    }).not.toThrow();
  });

  it("accepts partial state overrides without dropping sibling defaults", () => {
    const ctx = mockGameContext({
      state: { phase: "basho" },
    });
    expect(ctx.state.phase).toBe("basho");
    // siblings preserved
    expect(ctx.state).toHaveProperty("currentBoutIndex");
    expect(ctx.state).toHaveProperty("boutTactics");
  });

  it("accepts method overrides and they win over the no-op defaults", () => {
    const advanceDay = vi.fn();
    const ctx = mockGameContext({ advanceDay });
    ctx.advanceDay();
    expect(advanceDay).toHaveBeenCalledTimes(1);
  });

  it("simulateBout returns true by default (unguarded path)", () => {
    const ctx = mockGameContext();
    expect(ctx.simulateBout(0)).toBe(true);
  });

  it("boolean-returning commands return true by default", () => {
    const ctx = mockGameContext();
    expect(ctx.saveToSlot("a")).toBe(true);
    expect(ctx.quickSave()).toBe(true);
    expect(ctx.hasAutosave()).toBe(true);
    expect(ctx.isBookmarked("rikishi", "r1")).toBe(true);
    expect(ctx.recruitSponsor("s1")).toBe(true);
    expect(ctx.endBasho()).toBe(true);
  });
});
