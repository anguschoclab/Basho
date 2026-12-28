import { describe, it, expect } from "vitest";
import { boundHistoryArrays } from "@/engine/tick/phases/boundHistoryArrays";
import type { BashoResult, AwardLogEntry } from "@/engine/types/basho";
import { createWorldFixture, mockBashoResult } from "@tests/helpers/utils/factoryCore";

function makeBashoResult(id: string, year: number): BashoResult {
  return mockBashoResult({ id, year, yusho: "r1" });
}

function makeAwardLogEntry(id: string): AwardLogEntry {
  return {
    bashoName: "hatsu",
    year: 2026,
    type: "yusho",
    winnerId: id,
  };
}

describe("History array bounding (B2.5)", () => {
  it("bounds world.history to LEDGER_HOT_WINDOW_ENTRIES", () => {
    const history: BashoResult[] = [];
    for (let i = 0; i < 600; i++) {
      history.push(makeBashoResult(`b${i}`, 2020 + Math.floor(i / 6)));
    }
    const world = createWorldFixture({ history });
    const bounded = boundHistoryArrays(world);

    expect(bounded.history.ledger.length).toBeLessThanOrEqual(12);
    // Most recent entries should be retained
    expect(bounded.history.ledger[bounded.history.ledger.length - 1].id).toBe("b599");
  });

  it("bounds world.awardLog to HISTORY_MAX_ENTRIES", () => {
    const awardLog: AwardLogEntry[] = [];
    for (let i = 0; i < 600; i++) {
      awardLog.push(makeAwardLogEntry(`a${i}`));
    }
    const world = createWorldFixture({ awardLog });
    const bounded = boundHistoryArrays(world);

    expect((bounded.history.awardLog ?? []).length).toBeLessThanOrEqual(500);
  });

  it("does not truncate arrays under the cap", () => {
    const history: BashoResult[] = [];
    for (let i = 0; i < 10; i++) {
      history.push(makeBashoResult(`b${i}`, 2020 + Math.floor(i / 6)));
    }
    const world = createWorldFixture({ history });
    const bounded = boundHistoryArrays(world);

    expect(bounded.history.ledger.length).toBe(10);
  });

  it("preserves most recent entries when truncating", () => {
    // D27-R3 — the ledger hot window is LEDGER_HOT_WINDOW_ENTRIES (12 = two
    // full basho years, double the deepest hot consumer read); the substrate
    // of windowed-out entries is already in cold storage via archiveAwards.
    const history: BashoResult[] = [];
    for (let i = 0; i < 550; i++) {
      history.push(makeBashoResult(`b${i}`, 2020 + Math.floor(i / 6)));
    }
    const world = createWorldFixture({ history });
    const bounded = boundHistoryArrays(world);

    // Should keep the last 12 entries
    expect(bounded.history.ledger.length).toBe(12);
    expect(bounded.history.ledger[0].id).toBe("b538");
    expect(bounded.history.ledger[11].id).toBe("b549");
  });

  it("returns world unchanged when arrays are small", () => {
    const world = createWorldFixture({
      history: [makeBashoResult("b1", 2026)],
    });
    const bounded = boundHistoryArrays(world);

    expect(bounded.history.ledger.length).toBe(1);
  });
});
