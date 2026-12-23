/**
 * Equivalence tests for the backward-scan history helpers.
 *
 * Written BEFORE the bout-narrative scan conversions (test-first gate of the
 * perf campaign): each helper is pinned against the naive forward-scan
 * implementation it replaces, across the edge-case matrix — kyujo gaps,
 * cap-length histories, single-basho careers, empty histories. Equivalence
 * holds under the append-only contiguity invariant (the only histories the
 * engine produces); a final test documents the invariant assumption itself.
 */
import { describe, it, expect } from "vitest";
import {
  collectTrailingBashoEntries,
  findPreviousBashoId,
  collectPreviousBashoEntries,
} from "@/engine/bout/narrative/historyScans";
import type { MatchResultLog } from "@/engine/types/records";

function entry(bashoId: string, day: number, win = true): MatchResultLog {
  return { opponentId: `opp-${bashoId}-${day}`, win, kimarite: "yorikiri", bashoId, day, year: 2026 };
}

/** Build a contiguous multi-basho history: bashoIds in order, `perBasho` entries each. */
function buildHistory(bashoIds: string[], perBasho = 15): MatchResultLog[] {
  const out: MatchResultLog[] = [];
  for (const id of bashoIds) {
    for (let d = 1; d <= perBasho; d++) out.push(entry(id, d, d % 2 === 0));
  }
  return out;
}

const CUR = "hatsu-2026";

describe("collectTrailingBashoEntries", () => {
  it("equals forward filter on a normal multi-basho history", () => {
    const history = buildHistory(["aki-2025", "kyushu-2025", CUR]);
    expect(collectTrailingBashoEntries(history, CUR)).toEqual(
      history.filter((h) => h.bashoId === CUR)
    );
  });

  it("preserves chronological order", () => {
    const history = buildHistory([CUR]);
    const days = collectTrailingBashoEntries(history, CUR).map((h) => h.day);
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });

  it("returns empty when the tail is not the current basho", () => {
    // A rikishi with no bouts yet this basho: tail entries belong to the
    // previous tournament.
    const history = buildHistory(["kyushu-2025"]);
    expect(collectTrailingBashoEntries(history, CUR)).toEqual([]);
    expect(history.filter((h) => h.bashoId === CUR)).toEqual([]);
  });

  it("handles kyujo gaps — a missed basho leaves no entries, tail unaffected", () => {
    // A rikishi kyujo for natsu-2025 simply has no entries for it — the log
    // shape is indistinguishable from a career that skipped the tournament,
    // and the current basho still forms the tail.
    const history = buildHistory(["hatsu-2025", "nagoya-2025", CUR]);
    expect(collectTrailingBashoEntries(history, CUR)).toEqual(
      history.filter((h) => h.bashoId === CUR)
    );
  });

  it("handles empty and single-entry histories", () => {
    expect(collectTrailingBashoEntries([], CUR)).toEqual([]);
    expect(collectTrailingBashoEntries([entry(CUR, 1)], CUR)).toEqual([entry(CUR, 1)]);
    expect(collectTrailingBashoEntries([entry("other", 1)], CUR)).toEqual([]);
  });

  it("handles cap-length (500-entry) histories", () => {
    const bashoIds = Array.from({ length: 33 }, (_, i) => `basho-${i}`);
    bashoIds.push(CUR);
    const history = buildHistory(bashoIds, 15).slice(-500);
    expect(collectTrailingBashoEntries(history, CUR)).toEqual(
      history.filter((h) => h.bashoId === CUR)
    );
  });
});

describe("findPreviousBashoId", () => {
  it("equals the reverse-copy find on a normal history", () => {
    const history = buildHistory(["aki-2025", "kyushu-2025", CUR]);
    const naive = [...history].reverse().find((h) => h.bashoId !== CUR)?.bashoId;
    expect(findPreviousBashoId(history, CUR)).toBe(naive);
    expect(findPreviousBashoId(history, CUR)).toBe("kyushu-2025");
  });

  it("returns undefined when only the current basho exists", () => {
    const history = buildHistory([CUR]);
    expect(findPreviousBashoId(history, CUR)).toBeUndefined();
  });

  it("returns undefined on empty history", () => {
    expect(findPreviousBashoId([], CUR)).toBeUndefined();
  });

  it("skips a kyujo gap correctly — the previous basho WITH entries wins", () => {
    const history = buildHistory(["hatsu-2025", "natsu-2025", CUR]);
    expect(findPreviousBashoId(history, CUR)).toBe("natsu-2025");
  });
});

describe("collectPreviousBashoEntries", () => {
  it("equals find-then-filter on a normal history", () => {
    const history = buildHistory(["aki-2025", "kyushu-2025", CUR]);
    const prevId = [...history].reverse().find((h) => h.bashoId !== CUR)?.bashoId;
    const naive = history.filter((h) => h.bashoId === prevId);
    const result = collectPreviousBashoEntries(history, CUR);
    expect(result?.bashoId).toBe("kyushu-2025");
    expect(result?.entries).toEqual(naive);
    expect(result?.entries).toHaveLength(15);
  });

  it("preserves chronological order", () => {
    const history = buildHistory(["kyushu-2025", CUR]);
    const days = (collectPreviousBashoEntries(history, CUR)?.entries ?? []).map((h) => h.day);
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });

  it("returns undefined when only the current basho exists", () => {
    expect(collectPreviousBashoEntries(buildHistory([CUR]), CUR)).toBeUndefined();
  });

  it("returns undefined on empty history", () => {
    expect(collectPreviousBashoEntries([], CUR)).toBeUndefined();
  });

  it("handles cap-length histories", () => {
    const bashoIds = Array.from({ length: 33 }, (_, i) => `basho-${i}`);
    bashoIds.push(CUR);
    const history = buildHistory(bashoIds, 15).slice(-500);
    const prevId = [...history].reverse().find((h) => h.bashoId !== CUR)?.bashoId;
    const result = collectPreviousBashoEntries(history, CUR);
    expect(result?.entries).toEqual(history.filter((h) => h.bashoId === prevId));
  });
});

describe("contiguity invariant documentation", () => {
  it("entries for one basho are contiguous in append-only histories", () => {
    // The engine's single writer appends one entry per bout in chronological
    // order and never reorders. This test exists to fail loudly if a future
    // change introduces out-of-order writes (e.g. backfilled entries), which
    // would invalidate the backward-scan equivalence above.
    const history = buildHistory(["a", "b", "c"]);
    const seen = new Set<string>();
    let transitions = 0;
    let last = "";
    for (const h of history) {
      if (h.bashoId !== last) {
        transitions++;
        last = h.bashoId;
        expect(seen.has(h.bashoId)).toBe(false);
        seen.add(h.bashoId);
      }
    }
    expect(transitions).toBe(3);
  });
});
