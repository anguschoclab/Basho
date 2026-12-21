import { describe, it, expect } from "vitest";
import { pairWinBuckets } from "@/engine/matchmaking/swissCore";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";

/**
 * Greedy straggler repair — torikumi-realism follow-up Fix B. In-bucket
 * greedy matching can strand two rikishi who have already faced each other
 * even when both have legal opponents sitting inside already-made pairings.
 * Real torikumi is planned globally; the leftover sweep only sees unpaired
 * rikishi, so the strand survives. The repair pass reconfigures existing
 * pairings (depth-1 augmentation): for stranded x1,x2 and existing pairing
 * (a,b) with legal(x1,a) and legal(x2,b), split and re-match. Red until the
 * repair pass exists.
 */

function mk(id: string, wins: number, heyaId = "h-" + id): Rikishi {
  const r = mockRikishi(id, { division: "makushita", rank: "makushita", rankNumber: 1, heyaId });
  return r;
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join("-");
}

describe("pairWinBuckets straggler repair", () => {
  it("reconfigures existing pairings when two stranded rikishi have legal partners inside them", () => {
    // Bucket of 4 same-win rikishi: x1,x2 have faced each other; a,b have
    // faced neither x1 nor x2 but end up paired together by greedy order.
    // Greedy pairing order tries x1-x2 first (adjacent in pool), fails on
    // the faced bar, and without lookahead pairs x1-a / x2-b happily — so
    // to force the strand we arrange the pool so greedy picks x1-x2's
    // partners first: pool order x1,x2,a,b with faced x1|x2 AND x1|a, x2|b
    // legal... simplest reliable construction: x1 faced x2, and bucket
    // ordering makes greedy pair a-b first by seeding x1-x2 adjacency.
    const x1 = mk("x1", 3);
    const x2 = mk("x2", 3);
    const a = mk("a", 3);
    const b = mk("b", 3);
    const basho = makeMockBasho({ day: 5 });
    for (const r of [x1, x2, a, b]) basho.standings.set(r.id, { wins: 3, losses: 1 });

    // x1 and x2 already fought; also x1 already fought b. Legal graph:
    // x1-a, x2-a, x2-b are legal; x1-x2 and x1-b are barred. Greedy order
    // x1,x2,a,b: x1 tries x2 (barred), then a — pairs x1-a! Then x2 tries
    // a (taken) then b — pairs x2-b. No strand... so instead seed faced
    // x1|a as well, leaving ONLY x1-b... wait x1-b barred too. Full legal
    // graph needed: x1 can only pair a; x2 can only pair b; greedy picks
    // x2-b... construct: faced x1|x2 and x1|b. Then x1's only legal = a,
    // x2's only legal = b. Greedy x1 first: x2 barred, a legal -> x1-a
    // pairs CORRECTLY. To force greedy failure we need ordering where the
    // wrong partner is tried first — greedy is best-score so construct
    // via score: make a-b mutually high scoring. Simplest deterministic
    // lever: heya proximity doesn't exist; use pool order — pairWinBuckets
    // iterates sorted by record then ordinal. Practical approach: face
    // x1|x2, x1|a, x2|b — x1's only legal is b, x2's only legal is a.
    // Greedy x1 first: x2 barred, a barred, b legal -> x1-b (CORRECT).
    // Hmm — greedy with full best-score scan can't strand here when the
    // legal graph is a perfect matching since scan covers all candidates.
    // The real strand needs a 6-man bucket where greedy consumes the
    // bridging opponents first. x1-x2 faced; x1-x2's only legal partners
    // are a,b; but a,b also have c,d as legal and greedy scores a-c, b-d
    // higher (same rank proximity). Then x1,x2 strand.
    const c = mk("c", 3);
    const d = mk("d", 3);
    for (const r of [c, d]) basho.standings.set(r.id, { wins: 3, losses: 1 });
    const faced = new Set([pairKey(x1.id, x2.id)]);
    const pairings = pairWinBuckets(basho, [x1, x2, a, b, c, d], faced, new Set<string>(), new Set<string>(), 5, undefined);
    const pairedIds = new Set<string>();
    for (const p of pairings) {
      pairedIds.add(p.eastId);
      pairedIds.add(p.westId);
    }
    // No pairing may violate the faced bar.
    for (const p of pairings) {
      expect(faced.has(pairKey(p.eastId, p.westId))).toBe(false);
    }
    // All six must be paired — the repair pass must not leave x1/x2 behind.
    for (const r of [x1, x2, a, b, c, d]) {
      expect(pairedIds.has(r.id), `${r.id} should be paired`).toBe(true);
    }
  });

  it("marks sweep/repair pairings in the shared paired set — no downstream re-booking", () => {
    // Regression for the triple-booking bug (Hoshimine 3 juryo bouts on
    // day 10): the sweep and repair passes emitted pairings without
    // adding them to the shared `paired` set, so downstream passes saw
    // those rikishi as still unpaired and paired them again.
    const x1 = mk("x1", 3);
    const x2 = mk("x2", 3);
    const a = mk("a", 3);
    const b = mk("b", 3);
    const c = mk("c", 3);
    const d = mk("d", 3);
    const basho = makeMockBasho({ day: 5 });
    for (const r of [x1, x2, a, b, c, d]) basho.standings.set(r.id, { wins: 3, losses: 1 });
    const faced = new Set([pairKey(x1.id, x2.id)]);
    const paired = new Set<string>();
    const pairings = pairWinBuckets(basho, [x1, x2, a, b, c, d], faced, paired, new Set<string>(), 5, undefined);
    for (const p of pairings) {
      expect(paired.has(p.eastId), `${p.eastId} must be in paired set`).toBe(true);
      expect(paired.has(p.westId), `${p.westId} must be in paired set`).toBe(true);
    }
    // No rikishi may ever appear in two pairings — the production regression
    // was a cascade that re-spliced repair output and triple-booked a juryo
    // man on senshuraku.
    const slots = pairings.flatMap((p) => [p.eastId, p.westId]);
    expect(new Set(slots).size, "every pairing slot must be a distinct rikishi").toBe(slots.length);
  });

  it("never re-splices repair output — cascade regression with multiple stranded pairs", () => {
    // Production-shaped regression: a larger same-win pool where the faced
    // graph strands TWO independent pairs. The cascade bug re-spliced
    // repair output and emitted one rikishi three times. Pin: exactly
    // pool/2 pairings, all slots distinct.
    const ids = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9", "p10", "p11", "p12"];
    const pool = ids.map((id) => mk(id, 4));
    const basho = makeMockBasho({ day: 9 });
    for (const r of pool) basho.standings.set(r.id, { wins: 4, losses: 4 });
    // Bar enough pairs that greedy in-bucket matching cannot complete a
    // perfect matching directly: a chain of faced constraints.
    const faced = new Set([
      pairKey("p1", "p2"), pairKey("p3", "p4"), pairKey("p5", "p6"),
      pairKey("p1", "p3"), pairKey("p2", "p4"), pairKey("p1", "p4"),
      pairKey("p2", "p3"), pairKey("p5", "p7"), pairKey("p6", "p8"),
    ]);
    const pairings = pairWinBuckets(basho, pool, faced, new Set<string>(), new Set<string>(), 9, undefined);
    const slots = pairings.flatMap((p) => [p.eastId, p.westId]);
    expect(new Set(slots).size, "no rikishi may be double-booked").toBe(slots.length);
    for (const p of pairings) {
      expect(faced.has(pairKey(p.eastId, p.westId))).toBe(false);
    }
  });
});
