import { describe, it, expect } from "vitest";
import { pairWinBuckets } from "@/engine/matchmaking/swissCore";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";

function pk(a: string, b: string): string {
  return [a, b].sort().join("-");
}

describe("pairWinBuckets uniqueness fuzz — regression for the senshuraku triple-booking cascade", () => {
  it("sweeps many seeds/pools", () => {
    let failures = 0;
    for (let seedI = 0; seedI < 200; seedI++) {
      const rng = new SeededRNG(`fuzz-${seedI}`);
      const n = 14 + Math.floor(rng.next() * 14); // 14-27 rikishi
      const pool = Array.from({ length: n }, (_, i) =>
        mockRikishi(`r${i}`, { division: "juryo", rank: "juryo", rankNumber: i + 1, heyaId: `h${i % 5}` })
      );
      const basho = makeMockBasho({ day: 13 });
      // random records 0-12 wins
      for (const r of pool) {
        const wins = Math.floor(rng.next() * 10);
        basho.standings.set(r.id, { wins, losses: 12 - wins });
      }
      // heavy random faced set (late-basho exhaustion)
      const faced = new Set<string>();
      for (const r of pool) {
        const oppCount = Math.floor(rng.next() * 6);
        for (let k = 0; k < oppCount; k++) {
          const opp = pool[Math.floor(rng.next() * n)];
          if (opp.id !== r.id) faced.add(pk(r.id, opp.id));
        }
      }
      const pairings = pairWinBuckets(basho, pool, faced, new Set(), new Set(), 13, undefined);
      const slots = pairings.flatMap((p) => [p.eastId, p.westId]);
      const dupeCount = slots.length - new Set(slots).size;
      if (dupeCount > 0) {
        failures++;
        if (failures === 1) {
          const counts = new Map<string, number>();
          for (const s of slots) counts.set(s, (counts.get(s) ?? 0) + 1);
          const dupes = [...counts.entries()].filter(([, c]) => c > 1);
          console.log(`SEED ${seedI}: n=${n} pairings=${pairings.length} dupes=${JSON.stringify(dupes)}`);
          console.log("pairings:", JSON.stringify(pairings.map((p) => [p.eastId, p.westId, (p.reasons ?? []).join("+").slice(0, 20)])));
        }
      }
    }
    expect(failures).toBe(0);
  });
});
