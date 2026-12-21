import { describe, it, expect } from "vitest";
import { scheduleAllDivisionsDay } from "@/engine/calendar/schedule";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import type { BashoState, MatchSchedule } from "@/engine/types/basho";

/**
 * Torikumi-realism audit Fix 1+2 — the cross-division callup cascade must
 * obey the same absolute bars as intra-division Swiss pairing:
 *
 *   - no rematches: the same cross-bout pair may never repeat within a basho
 *   - no stablemates: same-heya rikishi never meet, even across divisions
 *   - rotation: a chronic odd pool rotates the callup duty instead of
 *     pinning the same two rikishi every day (the audit measured the pinned
 *     pair meeting every day of the basho — impossible in real sumo)
 *   - parity-only fills: absent rikishi are not "replaced" — crossovers
 *     exist to solve pool parity, never to backfill volume
 *   - adjacency: cross-division bouts only ever join ADJACENT divisions
 *     (a jonidan rikishi never meets a makuuchi rikishi)
 *
 * Red until the cascade respects the bars.
 */

function mkDivision(
  division: Rikishi["division"],
  id: string,
  rankNumber: number,
  side: "east" | "west" = "east",
  overrides: Partial<Rikishi> = {}
): Rikishi {
  return mockRikishi(id, {
    division,
    rank: division === "makuuchi" ? "maegashira" : division,
    rankNumber,
    side,
    ...overrides,
  });
}

function buildWorld(rikishiList: Rikishi[]): WorldState {
  const world = makeMockWorld({ seed: "cascade-hardbars" });
  for (const r of rikishiList) world.rikishi.set(r.id, r);
  return world;
}

function pairKeyOf(m: MatchSchedule): string {
  return [m.eastRikishiId, m.westRikishiId].sort().join("|");
}

/** Schedule several days in sequence, threading the basho forward so faced sets accumulate. */
function scheduleSequence(
  world: WorldState,
  divisions: Rikishi["division"][],
  days: number[]
): MatchSchedule[] {
  let basho: BashoState = makeMockBasho({ day: 1 });
  const all: MatchSchedule[] = [];
  for (const day of days) {
    basho = { ...basho, day };
    const { scheduled } = scheduleAllDivisionsDay({ world, basho, day, seed: "seq", divisions });
    all.push(...scheduled);
    basho = { ...basho, matches: [...basho.matches, ...scheduled] };
  }
  return all;
}

describe("callup cascade — hard bars", () => {
  it("makuuchi-juryo cross-bout never repeats across consecutive days", () => {
    // 3 makuuchi (odd) + 3 juryo — the chronic odd pool that pinned the same
    // pair every day in the audit.
    const world = buildWorld([
      mkDivision("makuuchi", "mk-1", 1),
      mkDivision("makuuchi", "mk-2", 2),
      mkDivision("makuuchi", "mk-3", 3),
      mkDivision("juryo", "j-1", 1),
      mkDivision("juryo", "j-2", 2),
      mkDivision("juryo", "j-3", 3),
    ]);
    const all = scheduleSequence(world, ["makuuchi", "juryo"], [1, 2, 3]);
    const crossPairs = all.filter((m) => m.crossDivisionCallupId).map(pairKeyOf);
    expect(crossPairs.length).toBeGreaterThan(0);
    expect(new Set(crossPairs).size).toBe(crossPairs.length);
  });

  it("cross-bout never pairs stablemates — skips to a legal combination", () => {
    // The preferred bottom-makuuchi/top-juryo pair share a heya: the planner
    // must not pair them even once.
    const world = buildWorld([
      mkDivision("makuuchi", "mk-1", 1),
      mkDivision("makuuchi", "mk-2", 2),
      mkDivision("makuuchi", "mk-3", 3, "east", { heyaId: "heya-A" }),
      mkDivision("juryo", "j-1", 1, "east", { heyaId: "heya-A" }),
      mkDivision("juryo", "j-2", 2),
      mkDivision("juryo", "j-3", 3),
    ]);
    const all = scheduleSequence(world, ["makuuchi", "juryo"], [1, 2]);
    for (const m of all) {
      const a = world.rikishi.get(m.eastRikishiId);
      const b = world.rikishi.get(m.westRikishiId);
      if (!a?.heyaId || !b?.heyaId) continue;
      expect(a.heyaId === b.heyaId).toBe(false);
    }
  });

  it("lower-division fixed cross-bout never repeats across the division's fight days", () => {
    const world = buildWorld([
      mkDivision("makushita", "ms-1", 1),
      mkDivision("makushita", "ms-2", 2),
      mkDivision("makushita", "ms-3", 3),
      mkDivision("sandanme", "sd-1", 1),
      mkDivision("sandanme", "sd-2", 2),
      mkDivision("sandanme", "sd-3", 3),
      mkDivision("sandanme", "sd-4", 4),
    ]);
    const all = scheduleSequence(world, ["makushita", "sandanme"], [1, 3, 5]);
    const crossPairs = all.filter((m) => m.crossDivisionCallupId).map(pairKeyOf);
    expect(crossPairs.length).toBeGreaterThan(0);
    expect(new Set(crossPairs).size).toBe(crossPairs.length);
  });

  it("chronic odd pool rotates callup duty across multiple candidates", () => {
    // Same mk/juryo setup over 4 days — real torikumi rotates because the
    // faced bar excludes yesterday's combination.
    const world = buildWorld([
      mkDivision("makuuchi", "mk-1", 1),
      mkDivision("makuuchi", "mk-2", 2),
      mkDivision("makuuchi", "mk-3", 3),
      mkDivision("juryo", "j-1", 1),
      mkDivision("juryo", "j-2", 2),
      mkDivision("juryo", "j-3", 3),
      mkDivision("juryo", "j-4", 4),
    ]);
    const all = scheduleSequence(world, ["makuuchi", "juryo"], [1, 2, 3, 4]);
    const callupIds = new Set(all.filter((m) => m.crossDivisionCallupId).map((m) => m.crossDivisionCallupId));
    // More than one juryo rikishi must share the duty across 4 days.
    expect(callupIds.size).toBeGreaterThan(1);
  });
});

describe("callup cascade — parity-only fills (volume)", () => {
  it("juryo even pool with kyujo absences calls up NO makushita — absences are not backfilled", () => {
    // 4 healthy juryo (even) but expectedSize larger — oddSlots > 0.
    // Real torikumi pairs the even pool among itself; nobody is "replaced".
    const world = buildWorld([
      mkDivision("juryo", "j-1", 1),
      mkDivision("juryo", "j-2", 2),
      mkDivision("juryo", "j-3", 3),
      mkDivision("juryo", "j-4", 4),
      mkDivision("makushita", "ms-1", 1),
      mkDivision("makushita", "ms-2", 2),
    ]);
    const { scheduled } = scheduleAllDivisionsDay({
      world,
      basho: makeMockBasho({ day: 1 }),
      day: 1,
      seed: "parity",
      divisions: ["juryo", "makushita"],
    });
    const juryoMakushitaCross = scheduled.filter((m) => {
      const a = world.rikishi.get(m.eastRikishiId);
      const b = world.rikishi.get(m.westRikishiId);
      const divs = new Set([a?.division, b?.division]);
      return divs.has("juryo") && divs.has("makushita");
    });
    expect(juryoMakushitaCross).toHaveLength(0);
  });

  it("juryo odd pool fills exactly enough for parity — not per-absence", () => {
    const world = buildWorld([
      mkDivision("juryo", "j-1", 1),
      mkDivision("juryo", "j-2", 2),
      mkDivision("juryo", "j-3", 3),
      mkDivision("makushita", "ms-1", 1),
      mkDivision("makushita", "ms-2", 2),
      mkDivision("makushita", "ms-3", 3),
    ]);
    const { scheduled } = scheduleAllDivisionsDay({
      world,
      basho: makeMockBasho({ day: 1 }),
      day: 1,
      seed: "parity2",
      divisions: ["juryo", "makushita"],
    });
    // Count bouts involving exactly one makushita + one juryo rikishi or a
    // makushita pairing inside the juryo card: at most ONE crossover bout's
    // worth of makushita participation (1-2 makushita men, never 3+).
    const msInJuryoCard = new Set<string>();
    for (const m of scheduled) {
      const a = world.rikishi.get(m.eastRikishiId);
      const b = world.rikishi.get(m.westRikishiId);
      if (a?.division === "juryo" && b?.division === "makushita") msInJuryoCard.add(b.id);
      if (b?.division === "juryo" && a?.division === "makushita") msInJuryoCard.add(a.id);
    }
    expect(msInJuryoCard.size).toBeLessThanOrEqual(2);
  });
});

describe("cross-division leftover pass — adjacency", () => {
  it("never pairs rikishi from non-adjacent divisions", () => {
    // Force leftovers in both makuuchi and jonidan (same-heya blocks) — the
    // pass must not pair them across the gulf; sitting out beats an
    // impossible matchup.
    const world = buildWorld([
      mkDivision("makuuchi", "mk-1", 1, "east", { heyaId: "heya-X" }),
      mkDivision("makuuchi", "mk-2", 2, "east", { heyaId: "heya-X" }),
      mkDivision("makuuchi", "mk-3", 3),
      mkDivision("jonidan", "jd-1", 1),
    ]);
    const all = scheduleSequence(world, ["makuuchi", "jonidan"], [1]);
    for (const m of all) {
      const a = world.rikishi.get(m.eastRikishiId);
      const b = world.rikishi.get(m.westRikishiId);
      if (a?.division === b?.division) continue;
      const ORDER = ["makuuchi", "juryo", "makushita", "sandanme", "jonidan", "jonokuchi"];
      const gap = Math.abs(ORDER.indexOf(a?.division ?? "") - ORDER.indexOf(b?.division ?? ""));
      expect(gap).toBeLessThanOrEqual(1);
    }
  });
});
