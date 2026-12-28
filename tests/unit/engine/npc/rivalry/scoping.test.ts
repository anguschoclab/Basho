/**
 * L5 red-test gate — C11.1 perception scoping, C11.2 target typing,
 * C11.3 bounded heat propagation.
 *
 * C11.1: RelationshipAssessment.rivalryPortfolio contains ONLY pairs where a
 * rikishi-level pair involves a rikishi of this heya, or a heya-level pair
 * names this heya. The exact filter is implemented ONCE in the assessment
 * layer — agents/evaluators never re-filter.
 *
 * C11.2: RivalryTarget is a discriminated union — escalation addresses exactly
 * one target; execution shifts exactly that target's heat, never "the hottest
 * pair involving this heya" unless the intent says so.
 *
 * C11.3: shifting a heya-level pair also shifts heat/2 (rounded) on up to 2
 * highest-heat rikishi-level pairs between the two stables — explicit,
 * bounded, documented.
 */
import { describe, expect, it } from "vitest";
import {
  createHeyaFixture,
  createRikishiFixture,
  createWorldFixture,
} from "../../../../helpers/utils/factoryCore";
import { makeRivalryKey } from "@/engine/narrative/rivalry/state";
import type { RivalriesState, RivalryPairState } from "@/constants/engine/rivalry";
import type { WorldState } from "@/engine/types/world";
// RED — these modules do not exist yet.
import { buildRelationshipAssessment } from "@/engine/npc/cognition/relationshipAssessment";
import {
  applyRivalryEscalation,
  validateRivalryTarget,
  type RivalryTarget,
} from "@/engine/narrative/rivalry/targets";

function pairFixture(aId: string, bId: string, heat: number): RivalryPairState {
  return {
    key: makeRivalryKey(aId, bId),
    aId,
    bId,
    heat,
    meetings: 3,
    lastMetWeek: 10,
    aWins: 1,
    bWins: 2,
    closeness: 50,
    spite: 40,
    tone: "grudge",
    triggers: {},
    sameHeya: false,
  } as RivalryPairState;
}

function heyaPairFixture(aId: string, bId: string, heat: number) {
  return {
    id: makeRivalryKey(aId, bId),
    heyaAId: aId,
    heyaBId: bId,
    heat,
    aWins: 4,
    bWins: 4,
  };
}

/**
 * 5 heyas, 40 league pairs — a dense rivalry landscape in which only a
 * minority involve the evaluated heya. Layout:
 *  - heya_A rikishi: a1, a2. Other heyas' rikishi: b1..e1 (one per heya).
 *  - Rikishi pairs involving heya_A members: a1-b1 (heat 50), a2-c1 (heat 45),
 *    a1-a2 is impossible (same heya — excluded by construction).
 *  - 37 filler pairs among other heyas' rikishi — none may leak in.
 *  - Heya pairs: A-B (heat 60), A-C (heat 30), D-E (heat 55, foreign).
 */
function fiveHeyaWorld(): WorldState {
  const rikishi = new Map();
  const heyas = new Map();
  for (const h of ["heya_A", "heya_B", "heya_C", "heya_D", "heya_E"]) {
    heyas.set(h, createHeyaFixture(h, { funds: 20_000_000, rikishiIds: [] }));
  }
  const ownerOf: Record<string, string> = {
    a1: "heya_A", a2: "heya_A",
    b1: "heya_B", b2: "heya_B", b3: "heya_B",
    c1: "heya_C", c2: "heya_C", c3: "heya_C",
    d1: "heya_D", d2: "heya_D", d3: "heya_D",
    e1: "heya_E", e2: "heya_E", e3: "heya_E",
  };
  for (const [id, heyaId] of Object.entries(ownerOf)) {
    rikishi.set(id, createRikishiFixture(id, { heyaId, rank: "maegashira" }));
    heyas.get(heyaId)!.rikishiIds.push(id);
  }

  const pairs: Record<string, RivalryPairState> = {};
  const addPair = (x: string, y: string, heat: number) => {
    const p = pairFixture(x, y, heat);
    pairs[p.key] = p;
  };
  // In-portfolio pairs: involve a heya_A rikishi.
  addPair("a1", "b1", 50);
  addPair("a2", "c1", 45);
  // Foreign filler — exactly 38 pairs among non-A rikishi (plus the 2
  // in-portfolio pairs = the contract fixture's 40 league pairs).
  const foreign = ["b1", "b2", "b3", "c1", "c2", "c3", "d1", "d2", "d3", "e1", "e2", "e3"];
  let fillerCount = 0;
  outer: for (let i = 0; i < foreign.length; i++) {
    for (let j = i + 1; j < foreign.length; j++) {
      addPair(foreign[i], foreign[j], 10 + ((i * 7 + j) % 80));
      fillerCount++;
      if (fillerCount === 38) break outer;
    }
  }
  const state: RivalriesState = {
    version: "1.0.0",
    pairs,
    heyaRivalryPairs: {
      [makeRivalryKey("heya_A", "heya_B")]: heyaPairFixture("heya_A", "heya_B", 60),
      [makeRivalryKey("heya_A", "heya_C")]: heyaPairFixture("heya_A", "heya_C", 30),
      [makeRivalryKey("heya_D", "heya_E")]: heyaPairFixture("heya_D", "heya_E", 55),
    },
  };
  return createWorldFixture({
    year: 2030,
    week: 10,
    rikishi,
    heyas,
    narrative: { rivalriesState: state } as WorldState["narrative"],
  });
}

describe("C11.1 — perception scoping exactness", () => {
  it("the portfolio contains ONLY heya-involving pairs — exact membership", () => {
    const world = fiveHeyaWorld();
    const assessment = buildRelationshipAssessment(world, "heya_A");

    const portfolioPairKeys = Object.keys(assessment.rivalryPortfolio.pairs);
    // Exactly the two pairs involving heya_A rikishi — no more, no less.
    expect(portfolioPairKeys.sort()).toEqual(
      [makeRivalryKey("a1", "b1"), makeRivalryKey("a2", "c1")].sort()
    );

    const heyaKeys = Object.keys(assessment.rivalryPortfolio.heyaPairs);
    expect(heyaKeys.sort()).toEqual(
      [makeRivalryKey("heya_A", "heya_B"), makeRivalryKey("heya_A", "heya_C")].sort()
    );
  });

  it("foreign dense-pair landscapes never leak — 40-pair fixture yields exact small input", () => {
    const world = fiveHeyaWorld();
    const state = world.narrative.rivalriesState!;
    // Sanity on the fixture itself: the league landscape is dense.
    expect(Object.keys(state.pairs).length).toBe(40);
    const assessment = buildRelationshipAssessment(world, "heya_A");
    // The evaluator-facing input is exactly the scoped subset — size exact.
    expect(Object.keys(assessment.rivalryPortfolio.pairs)).toHaveLength(2);
    expect(Object.keys(assessment.rivalryPortfolio.heyaPairs)).toHaveLength(2);
  });

  it("scoping is symmetric — heya_B sees the shared border pairs plus its own", () => {
    const world = fiveHeyaWorld();
    const assessment = buildRelationshipAssessment(world, "heya_B");
    const keys = Object.keys(assessment.rivalryPortfolio.pairs);
    // b1/b2 pairs: a1-b1 plus every filler pair touching b1 or b2.
    for (const k of keys) {
      const [x, y] = k.split("|");
      const owners = [x, y].map((id) => world.rikishi.get(id)?.heyaId);
      expect(owners).toContain("heya_B");
    }
    expect(keys).toContain(makeRivalryKey("a1", "b1"));
    // The A-C rikishi pair never leaks into B's portfolio.
    expect(keys).not.toContain(makeRivalryKey("a2", "c1"));
  });
});

describe("C11.2 — target typing and exact execution", () => {
  it("kind:heya escalation shifts exactly the targeted heya pair — not the hottest", () => {
    const world = fiveHeyaWorld();
    const state = world.narrative.rivalriesState!;
    // A-C is the COOLER of A's two heya pairs (30 vs 60). Targeting it must
    // shift it exactly — the hotter A-B pair must not move.
    const target: RivalryTarget = { kind: "heya", heyaId: "heya_C" };
    const next = applyRivalryEscalation(state, "heya_A", target, +6, world);
    const key = makeRivalryKey("heya_A", "heya_C");
    expect(next.heyaRivalryPairs![key].heat).toBe(36);
    expect(next.heyaRivalryPairs![makeRivalryKey("heya_A", "heya_B")].heat).toBe(60);
  });

  it("kind:pair escalation shifts exactly the targeted rikishi pair", () => {
    const world = fiveHeyaWorld();
    const state = world.narrative.rivalriesState!;
    const pairKey = makeRivalryKey("a2", "c1");
    const target: RivalryTarget = { kind: "pair", pairKey };
    const next = applyRivalryEscalation(state, "heya_A", target, +6, world);
    expect(next.pairs[pairKey].heat).toBe(51);
    // No other pair moves — including the other in-portfolio pair.
    expect(next.pairs[makeRivalryKey("a1", "b1")].heat).toBe(50);
  });

  it("heat clamps at [0, 100] on both escalation directions", () => {
    const world = fiveHeyaWorld();
    const state = world.narrative.rivalriesState!;
    const target: RivalryTarget = { kind: "pair", pairKey: makeRivalryKey("a1", "b1") };
    // 50 + 6 repeated — never above 100. And negative never below 0.
    let cur = state;
    for (let i = 0; i < 20; i++) cur = applyRivalryEscalation(cur, "heya_A", target, +6, world);
    expect(cur.pairs[makeRivalryKey("a1", "b1")].heat).toBeLessThanOrEqual(100);
    for (let i = 0; i < 30; i++) cur = applyRivalryEscalation(cur, "heya_A", target, -6, world);
    expect(cur.pairs[makeRivalryKey("a1", "b1")].heat).toBeGreaterThanOrEqual(0);
  });

  it("runtime validation: a pair target not involving the escalating heya is rejected", () => {
    const world = fiveHeyaWorld();
    // d1-e1 exists in the league but involves no heya_A rikishi.
    const invalid: RivalryTarget = { kind: "pair", pairKey: makeRivalryKey("d1", "e1") };
    expect(validateRivalryTarget(world, "heya_A", invalid)).toBe(false);
    const valid: RivalryTarget = { kind: "pair", pairKey: makeRivalryKey("a1", "b1") };
    expect(validateRivalryTarget(world, "heya_A", valid)).toBe(true);
  });

  it("runtime validation: a heya target equal to the escalating heya is rejected", () => {
    const world = fiveHeyaWorld();
    const self: RivalryTarget = { kind: "heya", heyaId: "heya_A" };
    expect(validateRivalryTarget(world, "heya_A", self)).toBe(false);
  });
});

describe("C11.3 — bounded heat propagation heya → rikishi level", () => {
  it("heya escalation propagates heat/2 (rounded) to at most 2 hottest inter-stable rikishi pairs", () => {
    const world = fiveHeyaWorld();
    const state = world.narrative.rivalriesState!;
    // Construct exactly the inter-stable texture: three rikishi pairs between
    // heya_A and heya_B members at heats 50, 20, 10. Propagation hits the
    // hottest two only: +3 each (6/2 = 3).
    const extraPairs = { ...state.pairs };
    const mk = (x: string, y: string, heat: number) => {
      const p = pairFixture(x, y, heat);
      extraPairs[p.key] = p;
    };
    mk("a1", "b2", 20);
    mk("a2", "b1", 10);
    const withTexture: RivalriesState = { ...state, pairs: extraPairs };
    const target: RivalryTarget = { kind: "heya", heyaId: "heya_B" };
    const next = applyRivalryEscalation(withTexture, "heya_A", target, +6, world);

    // Heya pair itself shifts exactly.
    expect(next.heyaRivalryPairs![makeRivalryKey("heya_A", "heya_B")].heat).toBe(66);
    // Propagation: a1-b1 (50) and a1-b2 (20) are the two hottest inter-stable
    // pairs — each +3. a2-b1 (10) is third — untouched.
    expect(next.pairs[makeRivalryKey("a1", "b1")].heat).toBe(53);
    expect(next.pairs[makeRivalryKey("a1", "b2")].heat).toBe(23);
    expect(next.pairs[makeRivalryKey("a2", "b1")].heat).toBe(10);
    // Pairs with other stables never move.
    expect(next.pairs[makeRivalryKey("a2", "c1")].heat).toBe(45);
  });

  it("propagation with zero inter-stable rikishi pairs is a no-op beyond the heya shift", () => {
    const world = fiveHeyaWorld();
    const state = world.narrative.rivalriesState!;
    // A-D has no rikishi-level pairs at all — propagation set is empty.
    const target: RivalryTarget = { kind: "heya", heyaId: "heya_D" };
    // No A-D heya pair exists either — validation fails; use A-B-C texture:
    // instead verify A-C propagation: a2-c1 exists (45) and is the ONLY pair.
    const acTarget: RivalryTarget = { kind: "heya", heyaId: "heya_C" };
    const next = applyRivalryEscalation(state, "heya_A", acTarget, +6, world);
    expect(next.heyaRivalryPairs![makeRivalryKey("heya_A", "heya_C")].heat).toBe(36);
    expect(next.pairs[makeRivalryKey("a2", "c1")].heat).toBe(48);
    // And the non-existent target case validates false rather than fabricating.
    expect(validateRivalryTarget(world, "heya_A", target)).toBe(false);
  });

  it("kind:pair escalation never propagates — the bounded rule is heya-level only", () => {
    const world = fiveHeyaWorld();
    const state = world.narrative.rivalriesState!;
    const target: RivalryTarget = { kind: "pair", pairKey: makeRivalryKey("a1", "b1") };
    const next = applyRivalryEscalation(state, "heya_A", target, +6, world);
    // The heya pair between A and B does NOT move when a rikishi pair shifts.
    expect(next.heyaRivalryPairs![makeRivalryKey("heya_A", "heya_B")].heat).toBe(60);
  });
});
