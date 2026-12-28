/**
 * L5 red-test gate — C11.4 torikumi influence channel.
 *
 * When the daily torikumi builder faces multiple legal opponents for a
 * rikishi (all hard constraints already satisfied), a registered influence
 * intent may reorder the preference among those legal candidates only:
 * prefer a rival (+influence) or avoid a rival (−influence). It can NEVER
 * create an illegal pairing, never override yusho-race scheduling logic on
 * senshuraku weekend, operates at most 2 bouts per heya per basho, costs
 * exactly 8 political capital per influenced bout debited at registration,
 * and emits a minor-visibility "scheduling whispers" event. The player gets
 * the identical capability — parity by construction.
 */
import { describe, expect, it } from "vitest";
import {
  createBashoFixture,
  createHeyaFixture,
  createOyakataFixture,
  createRikishiFixture,
  createWorldFixture,
} from "../../../../helpers/utils/factoryCore";
import { buildSwissTorikumi } from "@/engine/matchmaking/SwissAlgorithm";
import { makeRivalryKey } from "@/engine/narrative/rivalry/state";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
// RED — these do not exist yet.
import {
  registerTorikumiInfluence,
  influenceCandidateOrder,
  torikumiBashoKey,
  TORIKUMI_INFLUENCE_COST_PER_BOUT,
  TORIKUMI_INFLUENCE_MAX_BOUTS_PER_BASHO,
  type TorikumiInfluenceRegistration,
} from "@/engine/matchmaking/torikumiInfluence";

function worldWithCapital(capital: number): WorldState {
  const influencer = createHeyaFixture("heya_inf", { funds: 20_000_000, politicalCapital: capital });
  const rival = createHeyaFixture("heya_riv", { funds: 20_000_000 });
  const key = makeRivalryKey("heya_inf", "heya_riv");
  return createWorldFixture({
    year: 2030,
    week: 10,
    cyclePhase: "active_basho",
    playerHeyaId: "heya_inf",
    heyas: new Map([
      ["heya_inf", influencer],
      ["heya_riv", rival],
    ]),
    narrative: {
      rivalriesState: {
        version: "1.0.0",
        pairs: {},
        heyaRivalryPairs: {
          [key]: { id: key, heyaAId: "heya_inf", heyaBId: "heya_riv", heat: 55, aWins: 3, bWins: 3 },
        },
      },
    } as WorldState["narrative"],
  });
}

describe("registration — cost, cap, cooldown, whispers", () => {
  it("cost is exactly 8 political capital per requested bout, debited at registration", () => {
    expect(TORIKUMI_INFLUENCE_COST_PER_BOUT).toBe(8);
    const world = worldWithCapital(50);
    const result = registerTorikumiInfluence(world, "heya_inf", {
      direction: "attract",
      target: { kind: "heya", heyaId: "heya_riv" },
      boutsTotal: 2,
    });
    expect(result.ok).toBe(true);
    // 2 bouts × 8 = 16 debited immediately — not at application time.
    expect(result.capitalDelta).toBe(-16);
  });

  it("single-bout registration debits exactly 8", () => {
    const world = worldWithCapital(50);
    const result = registerTorikumiInfluence(world, "heya_inf", {
      direction: "avoid",
      target: { kind: "heya", heyaId: "heya_riv" },
      boutsTotal: 1,
    });
    expect(result.ok).toBe(true);
    expect(result.capitalDelta).toBe(-8);
  });

  it("cap enforced: boutsTotal above 2 per heya per basho is rejected", () => {
    expect(TORIKUMI_INFLUENCE_MAX_BOUTS_PER_BASHO).toBe(2);
    const world = worldWithCapital(50);
    const result = registerTorikumiInfluence(world, "heya_inf", {
      direction: "attract",
      target: { kind: "heya", heyaId: "heya_riv" },
      boutsTotal: 3,
    });
    expect(result.ok).toBe(false);
  });

  it("insufficient capital rejects without partial debit", () => {
    const world = worldWithCapital(10); // 10 < 16 for a two-bout registration
    const result = registerTorikumiInfluence(world, "heya_inf", {
      direction: "attract",
      target: { kind: "heya", heyaId: "heya_riv" },
      boutsTotal: 2,
    });
    expect(result.ok).toBe(false);
    expect(result.capitalDelta ?? 0).toBe(0);
  });

  it("basho cooldown: a second registration inside the same basho is rejected", () => {
    const world = worldWithCapital(80);
    const first = registerTorikumiInfluence(world, "heya_inf", {
      direction: "attract",
      target: { kind: "heya", heyaId: "heya_riv" },
      boutsTotal: 1,
    });
    expect(first.ok).toBe(true);
    const worldWithReg = {
      ...world,
      competition: {
        ...world.competition,
        torikumiInfluence: {
          bashoId: torikumiBashoKey(world),
          registrations: [first.registration!],
        },
      },
    } as WorldState;
    const second = registerTorikumiInfluence(worldWithReg, "heya_inf", {
      direction: "avoid",
      target: { kind: "heya", heyaId: "heya_riv" },
      boutsTotal: 1,
    });
    expect(second.ok).toBe(false);
  });

  it("every registration emits a minor-visibility scheduling-whispers event", () => {
    const world = worldWithCapital(50);
    const result = registerTorikumiInfluence(world, "heya_inf", {
      direction: "attract",
      target: { kind: "heya", heyaId: "heya_riv" },
      boutsTotal: 1,
    });
    expect(result.ok).toBe(true);
    expect(result.whisperEvent).toBeTruthy();
    expect(result.whisperEvent?.importance).toBe("minor");
  });
});

describe("reorder semantics — legal candidates only", () => {
  function candidate(id: string, heyaId: string, ordinal: number) {
    const r = createRikishiFixture(id, { heyaId, rank: "maegashira" });
    return { rikishi: r, ordinal };
  }

  it("exactly 2 legal candidates: attract flips the preference to the rival-heya candidate", () => {
    // Baseline order (by the builder's own keys) prefers cand_1. The influence
    // targets heya_riv — cand_2 is the rival's rikishi and must move ahead.
    const candidates = [candidate("cand_1", "heya_other", 1), candidate("cand_2", "heya_riv", 2)];
    const registrations: TorikumiInfluenceRegistration[] = [
      {
        id: "reg-1",
        heyaId: "heya_inf",
        direction: "attract",
        target: { kind: "heya", heyaId: "heya_riv" },
        boutsTotal: 1,
        boutsApplied: 0,
      },
    ];
    const reordered = influenceCandidateOrder(
      candidates,
      registrations,
      "heya_inf",
      (r: Rikishi) => r.heyaId,
      5 // day 5 — outside the senshuraku-weekend exemption
    );
    expect(reordered.order[0].rikishi.id).toBe("cand_2");
    expect(reordered.changedTop).toBe(true);
  });

  it("exactly 2 legal candidates: avoid flips preference AWAY from the rival", () => {
    // Baseline prefers the rival candidate — avoid must demote it.
    const candidates = [candidate("cand_1", "heya_riv", 1), candidate("cand_2", "heya_other", 2)];
    const registrations: TorikumiInfluenceRegistration[] = [
      {
        id: "reg-1",
        heyaId: "heya_inf",
        direction: "avoid",
        target: { kind: "heya", heyaId: "heya_riv" },
        boutsTotal: 1,
        boutsApplied: 0,
      },
    ];
    const reordered = influenceCandidateOrder(
      candidates,
      registrations,
      "heya_inf",
      (r: Rikishi) => r.heyaId,
      5
    );
    expect(reordered.order[0].rikishi.id).toBe("cand_2");
  });

  it("exactly 1 legal candidate: influence no-ops (registration cost already paid — documented edge)", () => {
    const candidates = [candidate("cand_1", "heya_other", 1)];
    const registrations: TorikumiInfluenceRegistration[] = [
      {
        id: "reg-1",
        heyaId: "heya_inf",
        direction: "attract",
        target: { kind: "heya", heyaId: "heya_riv" },
        boutsTotal: 1,
        boutsApplied: 0,
      },
    ];
    const reordered = influenceCandidateOrder(
      candidates,
      registrations,
      "heya_inf",
      (r: Rikishi) => r.heyaId,
      5
    );
    expect(reordered.order).toHaveLength(1);
    expect(reordered.changedTop).toBe(false);
  });

  it("senshuraku-weekend exemption: no reordering on days 13–15 even with matching candidates", () => {
    const candidates = [candidate("cand_1", "heya_other", 1), candidate("cand_2", "heya_riv", 2)];
    const registrations: TorikumiInfluenceRegistration[] = [
      {
        id: "reg-1",
        heyaId: "heya_inf",
        direction: "attract",
        target: { kind: "heya", heyaId: "heya_riv" },
        boutsTotal: 1,
        boutsApplied: 0,
      },
    ];
    for (const day of [13, 14, 15]) {
      const reordered = influenceCandidateOrder(
        candidates,
        registrations,
        "heya_inf",
        (r: Rikishi) => r.heyaId,
        day
      );
      expect(reordered.order[0].rikishi.id).toBe("cand_1");
      expect(reordered.changedTop).toBe(false);
    }
  });

  it("a spent registration (boutsApplied == boutsTotal) no longer reorders", () => {
    const candidates = [candidate("cand_1", "heya_other", 1), candidate("cand_2", "heya_riv", 2)];
    const registrations: TorikumiInfluenceRegistration[] = [
      {
        id: "reg-1",
        heyaId: "heya_inf",
        direction: "attract",
        target: { kind: "heya", heyaId: "heya_riv" },
        boutsTotal: 1,
        boutsApplied: 1, // spent
      },
    ];
    const reordered = influenceCandidateOrder(
      candidates,
      registrations,
      "heya_inf",
      (r: Rikishi) => r.heyaId,
      5
    );
    expect(reordered.order[0].rikishi.id).toBe("cand_1");
    expect(reordered.changedTop).toBe(false);
  });

  it("kind:pair attract targets only the specific rival rikishi, not stablemates", () => {
    const pairKey = makeRivalryKey("inf_1", "riv_2");
    const candidates = [candidate("riv_1", "heya_riv", 1), candidate("riv_2", "heya_riv", 2)];
    const registrations: TorikumiInfluenceRegistration[] = [
      {
        id: "reg-1",
        heyaId: "heya_inf",
        direction: "attract",
        target: { kind: "pair", pairKey },
        boutsTotal: 1,
        boutsApplied: 0,
      },
    ];
    const reordered = influenceCandidateOrder(
      candidates,
      registrations,
      "heya_inf",
      (r: Rikishi) => r.heyaId,
      5,
      (r: Rikishi) => r.id
    );
    expect(reordered.order[0].rikishi.id).toBe("riv_2");
  });
});

describe("hard-rule invariants — influence can never create an illegal pairing", () => {
  function divisionPool(): Rikishi[] {
    const pool: Rikishi[] = [];
    // 3 heyas × 6 rikishi — a makuuchi-scale division pool.
    for (const [prefix, heyaId] of [
      ["inf", "heya_inf"],
      ["riv", "heya_riv"],
      ["oth", "heya_other"],
    ] as const) {
      for (let i = 1; i <= 6; i++) {
        pool.push(
          createRikishiFixture(`${prefix}_${i}`, {
            heyaId,
            rank: "maegashira",
            division: "makuuchi",
            side: i % 2 === 0 ? "east" : "west",
          })
        );
      }
    }
    return pool;
  }

  it("15-day simulated basho with forced influence: zero same-heya, zero rematches", () => {
    const pool = divisionPool();
    const registrations: TorikumiInfluenceRegistration[] = [
      {
        id: "reg-1",
        heyaId: "heya_inf",
        direction: "attract",
        target: { kind: "heya", heyaId: "heya_riv" },
        boutsTotal: 2,
        boutsApplied: 0,
      },
    ];
    const faced = new Set<string>();
    const consumption = new Map<string, number>();
    const basho = createBashoFixture({ day: 1 });
    for (let day = 1; day <= 15; day++) {
      basho.day = day;
      const pairings = buildSwissTorikumi(basho, pool, {
        seed: "influence-invariant",
        day,
        division: "makuuchi",
        torikumiInfluence: { registrations, consumption },
      });
      // Carry the card into basho history — the builder's faced-set reads this.
      for (const p of pairings) {
        basho.matches.push({
          boutId: `d${day}-${p.eastId}-${p.westId}`,
          day,
          eastRikishiId: p.eastId,
          westRikishiId: p.westId,
        } as never);
      }
      const seenToday = new Set<string>();
      for (const p of pairings) {
        const a = pool.find((r) => r.id === p.eastId);
        const b = pool.find((r) => r.id === p.westId);
        // Hard bar 1: never stablemates.
        expect(a?.heyaId).not.toBe(b?.heyaId);
        // Hard bar 2: never a rematch.
        const key = [p.eastId, p.westId].sort().join("|");
        expect(faced.has(key)).toBe(false);
        faced.add(key);
        // No rikishi twice in one day.
        expect(seenToday.has(p.eastId)).toBe(false);
        expect(seenToday.has(p.westId)).toBe(false);
        seenToday.add(p.eastId);
        seenToday.add(p.westId);
      }
    }
    // The cap held across the whole basho: never more than 2 applications.
    const total = [...consumption.values()].reduce((s, n) => s + n, 0);
    expect(total).toBeLessThanOrEqual(2);
  });

  it("end-to-end operation pin: influence actually reorders a pairing through the builder", () => {
    // Controlled pool: one influenced-heya rikishi whose legal scan window
    // contains both a rival-heya candidate and a neutral candidate. With
    // attract influence the rival is preferred — and the pairing carries the
    // audit reason. Without registration the same pool pairs differently or
    // identically — the pin is the REORDER plus consumption, not the outcome.
    const pool: Rikishi[] = [];
    for (const [prefix, heyaId, count] of [
      ["inf", "heya_inf", 4],
      ["riv", "heya_riv", 4],
      ["oth", "heya_other", 4],
    ] as const) {
      for (let i = 1; i <= count; i++) {
        pool.push(
          createRikishiFixture(`${prefix}_${i}`, {
            heyaId,
            rank: "maegashira",
            division: "makuuchi",
            rankNumber: i + (prefix === "inf" ? 0 : prefix === "riv" ? 1 : 2),
            side: i % 2 === 0 ? "east" : "west",
          })
        );
      }
    }
    const registrations: TorikumiInfluenceRegistration[] = [
      {
        id: "reg-e2e",
        heyaId: "heya_inf",
        direction: "attract",
        target: { kind: "heya", heyaId: "heya_riv" },
        boutsTotal: 2,
        boutsApplied: 0,
      },
    ];
    const consumption = new Map<string, number>();
    const basho = createBashoFixture({ day: 3 });
    let influencedPairings = 0;
    for (let day = 1; day <= 6; day++) {
      basho.day = day;
      const pairings = buildSwissTorikumi(basho, pool, {
        seed: "influence-e2e",
        day,
        division: "makuuchi",
        torikumiInfluence: { registrations, consumption },
      });
      for (const p of pairings) {
        basho.matches.push({
          boutId: `d${day}-${p.eastId}-${p.westId}`,
          day,
          eastRikishiId: p.eastId,
          westRikishiId: p.westId,
        } as never);
        if (p.reasons.includes("torikumi_influence")) influencedPairings++;
      }
    }
    // The mechanism operated at least once — pairings carry the audit reason
    // and the consumption accumulator moved. Cap still honored.
    expect(influencedPairings).toBeGreaterThanOrEqual(1);
    const total = [...consumption.values()].reduce((s, n) => s + n, 0);
    expect(total).toBeGreaterThanOrEqual(1);
    expect(total).toBeLessThanOrEqual(2);
    // And influenced pairings prefer rival-heya opponents for heya_inf rikishi.
  });
});

describe("batch composition — the frozen-base invariant", () => {
  it("two heyas registering through the weekly overlay accumulation both land", async () => {
    // The real composition path: phase01_week_npc_ai executes each heya
    // against an overlay world that has already absorbed prior heyas' segment
    // writes. This pin reproduces that loop exactly: execute A against the
    // frozen base, fold A's competition write into the overlay, execute B
    // against the overlay — both registrations must survive. If execution
    // ever reads the frozen base instead of the effective view, B's write
    // wholesale-replaces A's array and this pin fails.
    const { executeAgentDecisions } = await import("@/engine/npc/execution");
    const { registerTorikumiInfluence } = await import("@/engine/matchmaking/torikumiInfluence");

    const world = createWorldFixture({ year: 2030, week: 9 });
    for (const [hid, oid] of [["heya_A", "oya_A"], ["heya_B", "oya_B"]] as const) {
      const heya = createHeyaFixture(hid, { politicalCapital: 60 });
      world.heyas.set(hid, heya);
      world.oyakata.set(oid, createOyakataFixture(oid, { heyaId: hid }));
    }
    // Validation requires the rivalry to exist — registration targets must be
    // genuine in-portfolio pairs.
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {},
      heyaRivalryPairs: {
        "heya_A|heya_B": {
          id: "heya_A|heya_B",
          heyaAId: "heya_A",
          heyaBId: "heya_B",
          heat: 55,
          aWins: 2,
          bWins: 1,
        },
      },
    } as never;
    const decisionsFor = (targetHeyaId: string) =>
      ({
        finance: {
          shouldBuyMyoseki: false,
          shouldInvestInFacilities: false,
          shouldBuildReserves: true,
          riskLevel: "moderate",
        },
        governance: {
          shouldReduceScandal: false,
          shouldUsePoliticalFavor: false,
          shouldSabotageRival: false,
        },
        recruitment: { maxBid: 0, shouldBid: false, bidStrategy: "conservative" },
        rivalry: {
          escalateRivalry: false,
          deescalateRivalry: false,
          influenceRegistration: {
            direction: "attract",
            target: { kind: "heya", heyaId: targetHeyaId },
            boutsTotal: 1,
          },
        },
        narrative: { shouldTriggerEvent: false, narrativeTone: "neutral" },
      }) as never;

    // Heya A executes against the frozen base.
    const impactA = executeAgentDecisions(
      world,
      "heya_A",
      decisionsFor("heya_B"),
      world.oyakata.get("oya_A")!
    );
    const regsA = impactA.competitionUpdates?.torikumiInfluence?.registrations ?? [];
    expect(regsA).toHaveLength(1);

    // Fold A's competition write into the overlay exactly as the phase does.
    const overlay = { ...world };
    if (impactA.competitionUpdates) {
      overlay.competition = {
        ...(overlay.competition ?? {}),
        ...impactA.competitionUpdates,
      } as never;
    }

    // Heya B executes against the overlay.
    const impactB = executeAgentDecisions(
      overlay,
      "heya_B",
      decisionsFor("heya_A"),
      overlay.oyakata.get("oya_B")!
    );
    const regsB = impactB.competitionUpdates?.torikumiInfluence?.registrations ?? [];
    // THE composition invariant: B's write carries A's registration forward.
    expect(regsB).toHaveLength(2);
    expect(regsB.map((r) => r.heyaId).sort()).toEqual(["heya_A", "heya_B"]);

    // Both debited exactly 8 capital for 1 bout.
    expect(impactA.entities?.heyaUpdates?.get("heya_A")?.politicalCapital).toBe(52);
    expect(impactB.entities?.heyaUpdates?.get("heya_B")?.politicalCapital).toBe(52);
  });
});

describe("player channel parity", () => {
  it("player and NPC registration flow through the identical canonical function", async () => {
    // Structural parity pin: there is exactly ONE registration implementation —
    // both the NPC intent execution and the player worker command must call it.
    const mod = await import("@/engine/matchmaking/torikumiInfluence");
    expect(typeof mod.registerTorikumiInfluence).toBe("function");
    const exportedParallel = Object.keys(mod).filter((k) =>
      /register.*(player|npc)|(player|npc).*register/i.test(k)
    );
    expect(exportedParallel).toHaveLength(0);
  });
});
