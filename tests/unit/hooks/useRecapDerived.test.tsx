/**
 * Characterization tests for useRecapDerived — pinned against the unmodified
 * hook before the React Compiler lint refactor (set-state-in-effect in the
 * intai-queue effect). Must pass WITHOUT modification after the refactor.
 */
import { describe, it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useRecapDerived } from "@/hooks/useRecapDerived";
import {
  createWorldFixture,
  createHeyaFixture,
  createRikishiFixture,
  mockEngineEvent,
  mockBashoResult,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";

function retirementEvent(rikishiId: string): EngineEvent {
  return mockEngineEvent({
    type: "INTAI_RETIRE" as never,
    category: "career" as never,
    rikishiId,
    summary: "Career end",
  } as never);
}

function worldWithRetirement(opts: {
  playerHeyaId?: string;
  retiringRikishiHeya?: string;
  events?: EngineEvent[];
}): { world: WorldState; rikishiId: string } {
  const playerHeyaId = opts.playerHeyaId ?? "h-player";
  const heyaId = opts.retiringRikishiHeya ?? playerHeyaId;
  const rikishiId = "r-retiring";
  const rikishi = new Map([
    [rikishiId, createRikishiFixture(rikishiId, { heyaId })],
  ]);
  const heyas = new Map([
    [heyaId, createHeyaFixture(heyaId, { rikishiIds: [rikishiId] })],
  ]);
  const events = opts.events ?? [retirementEvent(rikishiId)];
  const world = createWorldFixture({
    playerHeyaId,
    rikishi,
    heyas,
    events: { version: "1.0.0" as const, log: events, dedupe: {} } as never,
  });
  return { world, rikishiId };
}

describe("useRecapDerived characterization", () => {
  it("keeps the intai queue empty when there are no retirement events", () => {
    const { world } = worldWithRetirement({ events: [] });
    const lastBasho = mockBashoResult();
    const { result } = renderHook(() => useRecapDerived(world, lastBasho));
    expect(result.current.intaiQueue).toEqual([]);
  });

  it("keeps the intai queue empty without a player heya", () => {
    const { world } = worldWithRetirement({});
    (world as { playerHeyaId?: string }).playerHeyaId = undefined;
    const lastBasho = mockBashoResult();
    const { result } = renderHook(() => useRecapDerived(world, lastBasho));
    expect(result.current.intaiQueue).toEqual([]);
  });

  it("populates the intai queue for retiring player rikishi and resets the index", () => {
    const { world, rikishiId } = worldWithRetirement({});
    const lastBasho = mockBashoResult();
    const { result } = renderHook(() => useRecapDerived(world, lastBasho));
    expect(result.current.intaiQueue).toHaveLength(1);
    expect(result.current.intaiQueue[0].reason).toBe("Career end");
    expect(result.current.currentIntaiIndex).toBe(0);
    expect(result.current.intaiQueue[0].rikishi.id).toBe(rikishiId);
  });

  it("ignores retirements of rikishi from other heyas", () => {
    const { world } = worldWithRetirement({ retiringRikishiHeya: "h-npc" });
    const lastBasho = mockBashoResult();
    const { result } = renderHook(() => useRecapDerived(world, lastBasho));
    expect(result.current.intaiQueue).toEqual([]);
  });

  it("advanceIntai steps through the queue and clears it at the end", () => {
    const events = [retirementEvent("r-retiring"), retirementEvent("r-retiring")];
    const { world } = worldWithRetirement({});
    // two queue entries via duplicated events is not realistic — instead verify
    // single-entry completion semantics: advancing past the end clears the queue.
    void events;
    const lastBasho = mockBashoResult();
    const { result } = renderHook(() => useRecapDerived(world, lastBasho));
    expect(result.current.intaiQueue).toHaveLength(1);
    act(() => {
      result.current.advanceIntai();
    });
    expect(result.current.intaiQueue).toEqual([]);
    expect(result.current.currentIntaiIndex).toBe(0);
  });

  it("derives empty banzuke entries and key moments without a world", () => {
    const { result } = renderHook(() => useRecapDerived(null, undefined));
    expect(result.current.banzukeEntries).toEqual([]);
    expect(result.current.keyMoments).toEqual([]);
    expect(result.current.prestigeChanges).toEqual([]);
    expect(result.current.deliberation).toBeNull();
  });

  it("returns null rikishi from getRikishiForBout without a world", () => {
    const { result } = renderHook(() => useRecapDerived(null, undefined));
    expect(result.current.getRikishiForBout("any")).toBeNull();
  });

  it("does not surface a deliberation when no PROMOTION_DELIBERATION event exists", () => {
    const { world } = worldWithRetirement({ events: [] });
    const lastBasho = mockBashoResult();
    const { result } = renderHook(() => useRecapDerived(world, lastBasho));
    expect(result.current.deliberation).toBeNull();
  });
});
