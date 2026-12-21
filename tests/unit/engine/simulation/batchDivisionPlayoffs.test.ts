import { describe, it, expect } from "vitest";
import { resolveBatchDivisionPlayoffs, simulateEntireBasho } from "@/engine/simulation/TournamentSimulator";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";
import type { Rikishi } from "@/engine/types/rikishi";

/**
 * Torikumi-realism audit Fix 3 — the batch sim path (simulateEntireBasho)
 * structurally could never produce lower-division ketteisen: crownYushoWinner
 * filtered division === "makuuchi" only. Real life: 7-0 ties in 100–200-man
 * divisions produce playoffs nearly every basho. The canonical lifecycle
 * path already resolves them; this pins the batch path doing the same.
 * Red until resolveBatchDivisionPlayoffs exists and is wired.
 */

function buildTiedWorld(): ReturnType<typeof makeMockWorld> {
  const world = makeMockWorld({ seed: "batch-playoff-test" });
  const roster: Rikishi[] = [];
  // 3 jonokuchi tied at the top — tomoe-sen territory
  for (let i = 1; i <= 3; i++) {
    roster.push(
      mockRikishi(`jk-${i}`, { division: "jonokuchi", rank: "jonokuchi", rankNumber: i, side: "east" })
    );
  }
  // 2 sandanme tied — single kettei-sen
  for (let i = 1; i <= 2; i++) {
    roster.push(
      mockRikishi(`sd-${i}`, { division: "sandanme", rank: "sandanme", rankNumber: i, side: "east" })
    );
  }
  // 1 makushita clear winner — no playoff
  roster.push(
    mockRikishi("ms-1", { division: "makushita", rank: "makushita", rankNumber: 1, side: "east" })
  );
  for (const r of roster) world.rikishi.set(r.id, r);
  return world;
}

describe("batch-path lower-division playoffs", () => {
  it("resolves playoffs for tied lower divisions and crowns single leaders directly", () => {
    const world = buildTiedWorld();
    const basho = makeMockBasho({ day: 15 });
    basho.standings.set("jk-1", { wins: 7, losses: 0 });
    basho.standings.set("jk-2", { wins: 7, losses: 0 });
    basho.standings.set("jk-3", { wins: 7, losses: 0 });
    basho.standings.set("sd-1", { wins: 7, losses: 0 });
    basho.standings.set("sd-2", { wins: 7, losses: 0 });
    basho.standings.set("ms-1", { wins: 7, losses: 0 });

    const { divisionYushoMap, playoffMatches, divisionHadPlayoff } = resolveBatchDivisionPlayoffs(
      world,
      basho
    );

    // Tied divisions produce playoffs; winners are among the tied.
    expect(divisionHadPlayoff.has("jonokuchi")).toBe(true);
    expect(divisionHadPlayoff.has("sandanme")).toBe(true);
    expect(["jk-1", "jk-2", "jk-3"]).toContain(divisionYushoMap.jonokuchi);
    expect(["sd-1", "sd-2"]).toContain(divisionYushoMap.sandanme);
    expect(playoffMatches.length).toBeGreaterThan(0);
    for (const m of playoffMatches) {
      expect(m.isPlayoff).toBe(true);
    }

    // Clear leader: crowned without a playoff.
    expect(divisionYushoMap.makushita).toBe("ms-1");
    expect(divisionHadPlayoff.has("makushita")).toBe(false);
  });

  it("produces no playoff for divisions without tied leaders", () => {
    const world = buildTiedWorld();
    const basho = makeMockBasho({ day: 15 });
    basho.standings.set("jk-1", { wins: 7, losses: 0 });
    basho.standings.set("jk-2", { wins: 6, losses: 1 });

    const { playoffMatches, divisionHadPlayoff } = resolveBatchDivisionPlayoffs(world, basho);
    expect(divisionHadPlayoff.has("jonokuchi")).toBe(false);
    expect(playoffMatches).toHaveLength(0);
  });
});

/**
 * Per-division kimarite capture (Commit 3, emergent-realism measurement).
 * The flat allTimeKimariteStats accumulator cannot answer "what does the
 * makuuchi metagame look like vs jonokuchi" — the emergent-realism gates
 * need division-segmented technique distributions. Pure additive bookkeeping
 * keyed by the higher of the two participants' divisions.
 */
describe("per-division kimarite capture (batch path)", () => {
  function mkDivisionWorld() {
    const world = makeMockWorld({ seed: "kimarite-div-test" });
    const mk = (id: string, division: Rikishi["division"], rank: Rikishi["rank"], n: number) =>
      mockRikishi(id, { division, rank, rankNumber: n, side: n % 2 === 0 ? "east" : "west" });
    const roster: Rikishi[] = [];
    for (let i = 1; i <= 14; i++) roster.push(mk(`mk-${i}`, "makuuchi", "maegashira", i));
    for (let i = 1; i <= 4; i++) roster.push(mk(`jy-${i}`, "juryo", "juryo", i));
    for (let i = 1; i <= 4; i++) roster.push(mk(`jk-${i}`, "jonokuchi", "jonokuchi", i));
    for (const r of roster) world.rikishi.set(r.id, r);
    world.activeRikishiIds = new Set(roster.map((r) => r.id));
    return world;
  }

  it("tallies kimarite per division with the flat-accumulator invariant", () => {
    const world = mkDivisionWorld();
    const res = simulateEntireBasho(world, "hatsu", "kimarite-div-seed");
    const byDiv = assertDefined(
      res.finalWorld.history.allTimeKimariteByDivision,
      "allTimeKimariteByDivision missing from history"
    );

    // Invariant: per-division buckets partition the flat all-time accumulator.
    const flat = res.finalWorld.history.allTimeKimariteStats ?? {};
    const sums: Record<string, number> = {};
    for (const counts of Object.values(byDiv)) {
      for (const [kimarite, count] of Object.entries(counts)) {
        sums[kimarite] = (sums[kimarite] ?? 0) + count;
      }
    }
    expect(sums).toEqual(flat);

    // The fixture is mostly makuuchi — that bucket must be non-empty.
    expect(Object.keys(byDiv.makuuchi ?? {}).length).toBeGreaterThan(0);

    // Only canonical division keys.
    for (const key of Object.keys(byDiv)) {
      expect(["makuuchi", "juryo", "makushita", "sandanme", "jonidan", "jonokuchi"]).toContain(key);
    }
  });
});
