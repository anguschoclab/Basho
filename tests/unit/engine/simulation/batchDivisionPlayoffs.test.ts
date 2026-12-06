import { describe, it, expect } from "vitest";
import { resolveBatchDivisionPlayoffs } from "@/engine/simulation/TournamentSimulator";
import { mockRikishi, makeMockBasho, makeMockWorld } from "@tests/unit/engine/utils";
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
