/**
 * Open v22 regression pins — Wave 2 contract tests.
 *
 * Each test encodes the correct behavior for an OPEN bug-registry-v22 row.
 * They are expected to fail against the unfixed implementation and must not
 * be weakened to green; production fixes land only after these RED pins exist.
 */
import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { SeededRNG, rngFromSeed } from "@/engine/core/rng";
import { initEngineStateV2 } from "@/engine/bout/physics/initState";
import { initBeltBattle } from "@/engine/bout/boutGrip";
import { tickBeltBattle } from "@/engine/bout/physics/tickBeltBattle";
import { buildBoutResultV2 } from "@/engine/bout/physics/resultBuilders";
import { buildLowerDivisionSwiss } from "@/engine/matchmaking/LowerDivisionSwiss";
import { computeClanElectorate } from "@/engine/governance/elections";
import { conveneCommittee } from "@/engine/committee/committee";
import { SANSHO_COMMITTEE } from "@/constants/engine/committee";
import { planHeirLoans } from "@/engine/legacy/heirLoans";
import { phase06_yearly_boundary } from "@/engine/tick/phases/phase06_yearly_boundary";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { advanceDaysFast, advanceOneDay } from "@/engine/tick/tickDaily";
import type { BoutContext } from "@/engine/bout/boutUtils";
import type { BoutLogEntry } from "@/engine/types/basho";
import type { CombatProfile, TacticalFamily } from "@/engine/types/combat";
import type { PushBattleState } from "@/engine/types/combat-spatial";
import type { Rikishi } from "@/engine/types/rikishi";

function combatProfile(counterFamily: TacticalFamily): CombatProfile {
  return {
    archetype: "hybrid",
    familyPreferences: { push: 25, belt: 25, trick: 25, speed: 25 },
    preferredGrip: "none",
    preferredGripDepth: "standard",
    statModifiers: {},
    counterFamily,
    archetypeBehavior: {
      tachiaiSpeedBonus: 0,
      edgeEscapeBonus: 0,
      pushVelocityBonus: 0,
      lateralMovementBonus: 0,
      beltTorqueBonus: 0,
    },
    bodyTypeBehavior: {
      tachiaiSpeedBonus: 0,
      pushVelocityBonus: 0,
      lateralMovementBonus: 0,
      beltTorqueBonus: 0,
    },
  };
}

function zeroPushState(): PushBattleState {
  return {
    contestLine: 0,
    eastForce: 0,
    westForce: 0,
    eastLeadFoot: 0,
    westLeadFoot: 0,
    eastMomentum: 0,
    westMomentum: 0,
    eastLateral: 0,
    westLateral: 0,
    eastLateralMomentum: 0,
    westLateralMomentum: 0,
    eastDriveCommitment: 0,
    westDriveCommitment: 0,
  };
}

function beltTorqueAdvantageAfterOneTick(eastCounter: TacticalFamily): number {
  const east = MockFactory.createRikishi("east-counterer", {
    stats: {
      power: 5,
      speed: 50,
      technique: 50,
      weight: 140,
      stamina: 100,
      mental: 50,
      adaptability: 50,
      balance: 50,
      aggression: 50,
      experience: 50,
    },
    combatProfile: combatProfile(eastCounter),
  });
  const west = MockFactory.createRikishi("west-dominant", {
    stats: {
      power: 100,
      speed: 50,
      technique: 50,
      weight: 140,
      stamina: 100,
      mental: 50,
      adaptability: 50,
      balance: 50,
      aggression: 50,
      experience: 50,
    },
    combatProfile: combatProfile("push"),
  });
  const bout: BoutContext = {
    id: "v22-25-belt-counter",
    day: 1,
    rikishiEastId: east.id,
    rikishiWestId: west.id,
  };
  const st = initEngineStateV2(bout, east, west);
  const belt = initBeltBattle(new SeededRNG("v22-25-grips"), east, west, "west");
  st.phase = { tag: "belt_battle", state: belt, push: zeroPushState() };
  const boutLog: BoutLogEntry[] = [];
  tickBeltBattle(new SeededRNG("v22-25-tick"), east, west, st, boutLog, "makuuchi", {
    tone: "classic",
    drift: {},
  });
  const engagement = boutLog.find((entry) => entry.phase === "engagement");
  const data = engagement?.data as { torqueAdvantage?: number } | undefined;
  if (typeof data?.torqueAdvantage !== "number") {
    throw new Error("belt tick did not emit an engagement torque reading");
  }
  return data.torqueAdvantage;
}

function builtResultUpsert(east: Rikishi, west: Rikishi, winner: "east" | "west"): boolean {
  const bout: BoutContext = {
    id: "v22-27-upset",
    day: 1,
    rikishiEastId: east.id,
    rikishiWestId: west.id,
  };
  const st = initEngineStateV2(bout, east, west);
  st.tick = 10;
  const result = buildBoutResultV2(bout, east, west, st, winner, "yorikiri", []);
  return result.upset === true;
}

function lowerDivisionRikishi(id: string, rankNumber: number): Rikishi {
  return MockFactory.createRikishi(id, {
    division: "makushita",
    rank: "makushita",
    rankNumber,
    heyaId: `heya-${id}`,
  });
}

describe("V22-25 — belt counter reduces the non-countering side's torque", () => {
  it("never amplifies the dominant opponent when the counterer is behind", () => {
    const withoutCounter = beltTorqueAdvantageAfterOneTick("push");
    const withBeltCounter = beltTorqueAdvantageAfterOneTick("belt");

    // Positive torque means east advantage. The fixture is deliberately
    // west-dominant, so the countering east rikishi starts behind.
    expect(withoutCounter).toBeLessThan(0);
    expect(withBeltCounter).toBeLessThan(0);
    expect(Math.abs(withBeltCounter)).toBeLessThan(Math.abs(withoutCounter));
  });
});

describe("V22-27 — upset uses full rank position, not rankNumber alone", () => {
  it("a low makuuchi win over a juryo callup is not a phantom upset", () => {
    const east = MockFactory.createRikishi("m16", {
      division: "makuuchi",
      rank: "maegashira",
      rankNumber: 16,
      side: "east",
    });
    const west = MockFactory.createRikishi("j3", {
      division: "juryo",
      rank: "juryo",
      rankNumber: 3,
      side: "west",
    });

    expect(builtResultUpsert(east, west, "east")).toBe(false);
  });

  it("a maegashira beating a yokozuna is an upset even at the same rankNumber", () => {
    const east = MockFactory.createRikishi("m1", {
      division: "makuuchi",
      rank: "maegashira",
      rankNumber: 1,
      side: "east",
    });
    const west = MockFactory.createRikishi("y1", {
      division: "makuuchi",
      rank: "yokozuna",
      rankNumber: 1,
      side: "west",
    });

    expect(builtResultUpsert(east, west, "east")).toBe(true);
  });
});

describe("V22-26 — lower-division kachi-koshi priority fires on the eighth bout day", () => {
  it("prioritizes a 3-3 pairing on day 13", () => {
    const east = lowerDivisionRikishi("mk-1", 1);
    const west = lowerDivisionRikishi("mk-2", 2);
    const basho = MockFactory.createBasho({ day: 13 });
    basho.standings.set(east.id, { wins: 3, losses: 3 });
    basho.standings.set(west.id, { wins: 3, losses: 3 });

    const pairings = buildLowerDivisionSwiss(basho, [east, west], {
      seed: "v22-26-day13",
      division: "makushita",
      day: 13,
    });

    expect(pairings).toHaveLength(1);
    expect(pairings[0].reasons).toContain("kachi_koshi_priority");
    expect(pairings[0].reasons).toContain("drama_make_or_break");
  });

  it("does not mislabel day-7 leaders as the 3-3 decider", () => {
    const east = lowerDivisionRikishi("mk-1", 1);
    const west = lowerDivisionRikishi("mk-2", 2);
    const basho = MockFactory.createBasho({ day: 7 });
    basho.standings.set(east.id, { wins: 3, losses: 0 });
    basho.standings.set(west.id, { wins: 3, losses: 0 });

    const pairings = buildLowerDivisionSwiss(basho, [east, west], {
      seed: "v22-26-day7",
      division: "makushita",
      day: 7,
    });

    expect(pairings).toHaveLength(1);
    expect(pairings[0].reasons).not.toContain("kachi_koshi_priority");
    expect(pairings[0].reasons).not.toContain("drama_make_or_break");
  });
});

describe("V22-37 — committee vote tally at the discretion cap", () => {
  it("maximally positive sansho deliberation still carries majority support", () => {
    const out = conveneCommittee(
      SANSHO_COMMITTEE,
      [{ subjectId: "merit-case", baseScore: 0, merits: 10, demerits: 0, faction: "none" }],
      rngFromSeed("v22-37-positive", "governance", "sansho")
    );
    const decision = out.get("merit-case");
    expect(decision?.adjustment).toBe(SANSHO_COMMITTEE.discretionCap);
    expect(decision?.votesFor).toBe(3);
    expect(decision?.votesAgainst).toBe(2);
  });

  it("maximally negative deliberation records symmetric majority support for the decided direction", () => {
    const out = conveneCommittee(
      SANSHO_COMMITTEE,
      [{ subjectId: "demerit-case", baseScore: 0, merits: 0, demerits: 10, faction: "none" }],
      rngFromSeed("v22-37-negative", "governance", "sansho")
    );
    const decision = out.get("demerit-case");
    expect(decision?.adjustment).toBe(-SANSHO_COMMITTEE.discretionCap);
    expect(decision?.votesFor).toBe(3);
    expect(decision?.votesAgainst).toBe(2);
  });
});

describe("V22-36 — retired sanyo elders do not keep a caucus vote", () => {
  it("counts active stockless elders but excludes retired elders", () => {
    const world = MockFactory.createWorld();
    world.heyas.set(
      "heya-active",
      MockFactory.createHeya("heya-active", { ichimon: "Dewanoumi", oyakataId: "active-elder" })
    );
    world.heyas.set(
      "heya-retired",
      MockFactory.createHeya("heya-retired", { ichimon: "Dewanoumi", oyakataId: "retired-elder" })
    );
    world.oyakata.set(
      "active-elder",
      MockFactory.createOyakata("active-elder", { heyaId: "heya-active" })
    );
    world.oyakata.set(
      "retired-elder",
      MockFactory.createOyakata("retired-elder", {
        heyaId: "heya-retired",
        elderStatus: "sanyo",
        retirementYear: world.year - 1,
      })
    );

    const votes = computeClanElectorate(world);
    expect(votes.get("Dewanoumi")).toBe(1);
  });
});

describe("V22-38 — chaired legends do not count as available heirs", () => {
  it("plans a real heir loan when the only historical legend already holds another chair", () => {
    const world = MockFactory.createWorld({ year: 2100, week: 3 });

    const receiverRosterIds: string[] = [];
    for (let i = 0; i < 7; i++) {
      const id = `receiver-low-${i}`;
      receiverRosterIds.push(id);
      world.rikishi.set(
        id,
        MockFactory.createRikishi(id, {
          heyaId: "receiver",
          division: "sandanme",
          rank: "sandanme",
          rankNumber: i + 1,
          nationality: "Japan",
        })
      );
    }

    world.heyas.set(
      "receiver",
      MockFactory.createHeya("receiver", {
        oyakataId: "receiver-master",
        rikishiIds: receiverRosterIds,
        ichimon: "Dewanoumi",
      })
    );
    world.oyakata.set(
      "receiver-master",
      MockFactory.createOyakata("receiver-master", { heyaId: "receiver", age: 64 })
    );

    const donor = MockFactory.createRikishi("donor-heir", {
      heyaId: "donor",
      division: "juryo",
      rank: "juryo",
      rankNumber: 4,
      nationality: "Japan",
      age: 34,
      birthYear: 2066,
      makuuchiBashoCount: 12,
    });
    world.rikishi.set(donor.id, donor);
    world.heyas.set(
      "donor",
      MockFactory.createHeya("donor", {
        oyakataId: "donor-master",
        rikishiIds: [donor.id],
        ichimon: "Dewanoumi",
      })
    );
    world.oyakata.set(
      "donor-master",
      MockFactory.createOyakata("donor-master", { heyaId: "donor", age: 40 })
    );

    const chairedLegend = MockFactory.createRikishi("chaired-legend", {
      division: "makuuchi",
      rank: "yokozuna",
      rankNumber: 1,
      isRetired: true,
    });
    world.historicalRikishi.set(chairedLegend.id, chairedLegend);
    world.heyas.set(
      "legend-chair-heya",
      MockFactory.createHeya("legend-chair-heya", { oyakataId: "legend-chair" })
    );
    world.oyakata.set(
      "legend-chair",
      MockFactory.createOyakata("legend-chair", {
        heyaId: "legend-chair-heya",
        formerRikishiId: chairedLegend.id,
      })
    );

    const impact = planHeirLoans(world);
    expect(impact.entities?.rikishiUpdates?.has(donor.id)).toBe(true);
    expect(impact.entities?.rikishiUpdates?.get(donor.id)?.heyaId).toBe("receiver");
  });
});

describe("V22-35 — elections use the post-succession world", () => {
  it("the new board director is the successor, not the retired predecessor", () => {
    const world = MockFactory.createWorld({
      year: 2026,
      week: 52,
      transientContext: { boundaries: { yearBoundary: true, monthBoundary: false } },
      hallOfFame: { version: "1.0.0", inductees: [], inducted: {}, lastProcessedYear: 0 },
    });
    const heir = MockFactory.createRikishi("heir", {
      heyaId: "h-election",
      division: "juryo",
      rank: "juryo",
      rankNumber: 1,
      age: 34,
      birthYear: 1992,
      sekitoriBashoCount: 20,
    });
    world.rikishi.set(heir.id, heir);
    const predecessor = MockFactory.createOyakata("predecessor", {
      heyaId: "h-election",
      age: 66,
    });
    world.oyakata.set(predecessor.id, predecessor);
    world.heyas.set(
      "h-election",
      MockFactory.createHeya("h-election", {
        oyakataId: predecessor.id,
        rikishiIds: [heir.id],
        ichimon: "Dewanoumi",
        reputation: 80,
        politicalCapital: 80,
      })
    );

    const next = resolveImpacts(world, [phase06_yearly_boundary(world)]);
    const successorChair = next.heyas.get("h-election")?.oyakataId;
    expect(successorChair).toBe("oyakata_promoted_heir");
    const director = next.economy.jsaBoard?.directors.find((d) => d.heyaId === "h-election");
    expect(director?.oyakataId).toBe(successorChair);
  });
});

describe("V22-45 — fast advance keeps basho-day micro effects", () => {
  it("advanceDaysFast matches advanceOneDay fatigue recovery during active_basho", () => {
    const rikishi = MockFactory.createRikishi("r-fast", {
      heyaId: "h-fast",
      fatigue: 10,
      injured: false,
    });
    const world = MockFactory.createWorld({
      cyclePhase: "active_basho",
      rikishi: new Map([[rikishi.id, rikishi]]),
      calendar: { month: 1, currentWeek: 1, currentDay: 1 },
      currentBasho: MockFactory.createBasho({
        id: "basho-fast",
        year: 2026,
        bashoNumber: 1,
        bashoName: "hatsu",
        day: 1,
      }),
    });
    world.heyas.set("h-fast", MockFactory.createHeya("h-fast", { rikishiIds: [rikishi.id] }));

    const fast = advanceDaysFast(world, 1);
    const stepped = advanceOneDay(world);

    expect(fast.rikishi.get(rikishi.id)?.fatigue).toBe(stepped.rikishi.get(rikishi.id)?.fatigue);
    expect(fast.rikishi.get(rikishi.id)?.fatigue).toBeLessThan(10);
  });
});
