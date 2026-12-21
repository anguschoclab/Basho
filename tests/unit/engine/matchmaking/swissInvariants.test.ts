/**
 * swissInvariants.test.ts
 * =======================
 * Property-style invariant gates for both Swiss builders — written BEFORE
 * the swissCore extraction (messiness-audit dedup, Step 4) and required
 * green at HEAD. The absolute torikumi bars hold for every pool shape and
 * every day, before AND after the policy unification:
 *
 *   - no same-heya pairing, ever
 *   - no sibling pairing, ever
 *   - no rematch within the basho
 *   - no rikishi paired twice on the same day
 *   - bout-count sanity vs pool size
 *
 * If any of these fail at HEAD, a pre-existing bug exists — halt the
 * extraction and report rather than refactoring around it.
 */
import { describe, it, expect } from "vitest";
import { buildSwissTorikumi, buildLowerDivisionSwiss } from "@/engine/matchmaking/index";
import { pairKey } from "@/engine/matchmaking/swissShared";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { BashoState } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Division, Rank } from "@/engine/types/banzuke";

function setStandings(basho: BashoState, pool: Rikishi[], winsOf: (i: number) => number) {
  pool.forEach((r, i) => {
    const wins = winsOf(i);
    basho.standings.set(r.id, { wins, losses: Math.max(0, (basho.day - 1) - wins) });
  });
}

/** Division names double as rank names below makuuchi; the top division's
 *  truthful default is the rank every unranked entrant holds. */
function defaultRankFor(division: Division): Rank {
  return division === "makuuchi" ? "maegashira" : division;
}

function makePool(
  division: Division,
  count: number,
  opts: { heyaModulo?: number; rank?: Rank } = {}
): Rikishi[] {
  const heyaModulo = opts.heyaModulo ?? count; // distinct heyas by default
  return Array.from({ length: count }, (_, i) =>
    mockRikishi(`${division}-r${i}`, {
      id: `${division}-r${i}`,
      division,
      // makuuchi division has no same-named rank — its bulk rank is maegashira
      rank: opts.rank ?? (division === "makuuchi" ? "maegashira" : division),
      rankNumber: Math.floor(i / 2) + 1,
      side: i % 2 === 0 ? "east" : "west",
      heyaId: `heya-${i % heyaModulo}`,
    })
  );
}

function checkInvariants(
  pairings: ReturnType<typeof buildSwissTorikumi>,
  pool: Rikishi[],
  basho: BashoState,
  label: string
) {
  const byId = new Map(pool.map((r) => [r.id, r]));
  const seen = new Set<string>();
  const facedKeys = new Set(
    basho.matches.map((m) => pairKey(m.eastRikishiId, m.westRikishiId))
  );

  for (const p of pairings) {
    const a = byId.get(p.eastId);
    const b = byId.get(p.westId);
    expect(typeof a, `${label}: east ${p.eastId} in pool`).toBe("object");
    expect(typeof b, `${label}: west ${p.westId} in pool`).toBe("object");
    if (!a || !b) continue;

    // No double-pairing
    for (const id of [a.id, b.id]) {
      expect(seen.has(id), `${label}: ${id} paired twice`).toBe(false);
      seen.add(id);
    }
    // No same-heya
    expect(a.heyaId === b.heyaId, `${label}: same-heya ${a.id} vs ${b.id}`).toBe(false);
    // No siblings
    const aSibs = (a as { siblingIds?: string[] }).siblingIds ?? [];
    const bSibs = (b as { siblingIds?: string[] }).siblingIds ?? [];
    expect(aSibs.includes(b.id) || bSibs.includes(a.id), `${label}: siblings`).toBe(false);
    // No rematch within basho
    expect(facedKeys.has(pairKey(a.id, b.id)), `${label}: rematch ${a.id} vs ${b.id}`).toBe(false);
  }

  // Bout-count sanity: never more bouts than half the pool
  expect(pairings.length, `${label}: bout count ceiling`).toBeLessThanOrEqual(
    Math.floor(pool.length / 2)
  );
}

describe("swiss invariants — sekitori (buildSwissTorikumi)", () => {
  const days = [1, 5, 8, 12, 13, 14, 15];
  for (const day of days) {
    it(`day ${day}: distinct-heyas pool respects every hard bar`, () => {
      const pool = makePool("makuuchi", 12, { rank: "maegashira" });
      pool[0] = mockRikishi("makuuchi-r0", { id: "makuuchi-r0", rank: "yokozuna", division: "makuuchi", heyaId: "heya-0" });
      pool[1] = mockRikishi("makuuchi-r1", { id: "makuuchi-r1", rank: "ozeki", division: "makuuchi", heyaId: "heya-1" });
      const basho = MockFactory.createBasho({ day });
      setStandings(basho, pool, (i) => Math.max(0, Math.min(day - 1, (i * 3 + day) % (day + 1))));
      const pairings = buildSwissTorikumi(basho, pool, { seed: `inv-m-${day}`, day });
      checkInvariants(pairings, pool, basho, `makuuchi d${day}`);
    });
  }

  it("day 8: heya-collided pool never pairs stablemates even at coverage cost", () => {
    // Half the pool in one heya — pairing coverage must yield to the bar.
    const pool = makePool("makuuchi", 10, { heyaModulo: 2, rank: "maegashira" });
    const basho = MockFactory.createBasho({ day: 8 });
    setStandings(basho, pool, () => 4);
    const pairings = buildSwissTorikumi(basho, pool, { seed: "inv-collide", day: 8 });
    checkInvariants(pairings, pool, basho, "makuuchi heya-collide");
  });
});

describe("swiss invariants — lower divisions (buildLowerDivisionSwiss)", () => {
  const days = [1, 3, 7, 13];
  for (const day of days) {
    for (const division of ["makushita", "jonidan"] as const) {
      it(`day ${day} ${division}: hard bars hold`, () => {
        const pool = makePool(division, 12);
        const basho = MockFactory.createBasho({ day });
        setStandings(basho, pool, (i) => Math.max(0, Math.min(3, (i + day) % 4)));
        const pairings = buildLowerDivisionSwiss(basho, pool, {
          seed: `inv-l-${division}-${day}`,
          division,
          day,
        });
        checkInvariants(pairings, pool, basho, `${division} d${day}`);
      });
    }
  }

  it("juryo-crossover-shaped mixed pool: hard bars hold across divisions", () => {
    const juryo = makePool("juryo", 8);
    const callups = makePool("makushita", 3);
    const pool = [...juryo, ...callups];
    const basho = MockFactory.createBasho({ day: 2 });
    const pairings = buildLowerDivisionSwiss(basho, pool, { seed: "inv-x", day: 2 });
    checkInvariants(pairings, pool, basho, "juryo-crossover");
  });

  it("rematch bar: pairs already faced in basho.matches are never re-paired", () => {
    const pool = makePool("makushita", 4);
    const basho = MockFactory.createBasho({
      day: 3,
      matches: [
        { boutId: "b1", day: 1, eastRikishiId: "makushita-r0", westRikishiId: "makushita-r1" },
      ],
    });
    setStandings(basho, pool, () => 1);
    const pairings = buildLowerDivisionSwiss(basho, pool, {
      seed: "inv-rematch",
      division: "makushita",
      day: 3,
    });
    const rematch = pairings.find(
      (p) =>
        [p.eastId, p.westId].includes("makushita-r0") &&
        [p.eastId, p.westId].includes("makushita-r1")
    );
    expect(rematch).toBeUndefined();
    checkInvariants(pairings, pool, basho, "rematch-bar");
  });
});
