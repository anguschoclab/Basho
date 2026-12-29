/**
 * npcTraineeQueue.test.ts — DF3 NPC trainee-queue cognition.
 *
 * Post-AB5 foreign signings are never rejected — the recruit queues as a
 * trainee. The player path uses this deliberately; NPCs did not (the slot
 * gate simply filtered foreign candidates out of their bidding portfolios
 * whenever the slot was occupied). DF3 teaches high-prestige stables with
 * genuine foreign-taleintent posture to queue DELIBERATELY: a stable that
 * can attract a foreigner worth waiting for may bid on an exceptional
 * foreign prospect even with the slot occupied — at most one trainee deep.
 */
import { describe, it, expect } from "vitest";
import { fillVacanciesForNPCWithBidding } from "@/engine/generation/TalentPoolNPCRecruitment";
import {
  createHeyaFixture,
  createWorldFixture,
  createOyakataFixture,
  createCandidate,
  createTalentPoolFixture,
  createRikishiFixture,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function makeQueueWorld(opts: {
  reputation: number;
  aggression?: { riskTolerance?: number; starBias?: number };
  quirks?: string[];
  prospectSeed?: number;
  hasTrainee?: boolean;
}): WorldState {
  const heyaId = "heya-q";
  const oyakataId = "oyakata-q";
  const heyas = new Map([
    [
      heyaId,
      createHeyaFixture(heyaId, {
        oyakataId,
        rikishiIds: ["foreigner-1"],
        reputation: opts.reputation,
      }),
    ],
  ]);
  const oyakata = new Map([
    [
      oyakataId,
      createOyakataFixture(oyakataId, {
        heyaId,
        traits: {
          riskTolerance: opts.aggression?.riskTolerance ?? 0.9,
          starBias: opts.aggression?.starBias ?? 0.9,
          // L8 calibration — the canonical pursuit driver is the C1 trait;
          // the legacy risk/star proxy no longer feeds aggression.
          foreignSlotAggression: 0.9,
        } as never,
        quirks: (opts.quirks ?? ["foreign_talent_believer"]) as never,
      }),
    ],
  ]);

  // The occupying foreigner — debuted foreign, consumes the single slot.
  const occupant = createRikishiFixture("foreigner-1", {
    heyaId,
    nationality: "Mongolia",
    citizenshipStatus: "foreign",
  } as never);
  const rikishi = new Map([["foreigner-1", occupant]]);

  if (opts.hasTrainee) {
    const trainee = createRikishiFixture("trainee-1", {
      heyaId,
      nationality: "Georgia",
      citizenshipStatus: "foreign",
      isTrainee: true,
      traineeSinceYear: 2030,
    } as never);
    rikishi.set("trainee-1", trainee);
    (heyas.get(heyaId) as { rikishiIds: string[] }).rikishiIds.push("trainee-1");
  }

  const seed = opts.prospectSeed ?? 90;
  const tp = createTalentPoolFixture({});
  const prospect = createCandidate("prospect-1", {
    candidateId: "prospect-1",
    availabilityState: "available",
    competingSuitors: [],
    nationality: "Kazakhstan",
    talentSeed: seed,
    perceivedTalentSeed: seed,
    birthYear: 2015,
  } as never);
  tp.candidates["prospect-1"] = prospect;
  tp.pools.foreign.candidatesVisible.push("prospect-1");

  return createWorldFixture({
    year: 2032,
    week: 10,
    heyas,
    oyakata,
    rikishi,
    activeRikishiIds: new Set(rikishi.keys()) as never,
    seed: "npc-trainee-queue-seed",
    recruitment: { talentPool: tp },
    economy: {},
  } as never);
}

function signsProspect(world: WorldState): boolean {
  const impact = fillVacanciesForNPCWithBidding(world, { "heya-q": 1 });
  const added = impact.collections?.rikishiToAdd ?? [];
  return added.length === 1;
}

describe("DF3 — NPC trainee-queue cognition", () => {
  it("high-prestige believer stable queues an exceptional foreign prospect despite the occupied slot", () => {
    const world = makeQueueWorld({ reputation: 85, prospectSeed: 90 });
    expect(signsProspect(world)).toBe(true);
  });

  it("the queued signing materializes as a trainee, not a registered foreigner", () => {
    const world = makeQueueWorld({ reputation: 85, prospectSeed: 90 });
    const impact = fillVacanciesForNPCWithBidding(world, { "heya-q": 1 });
    const added = impact.collections?.rikishiToAdd ?? [];
    expect(added.length).toBe(1);
    expect((added[0] as { isTrainee?: boolean }).isTrainee).toBe(true);
  });

  it("low-prestige stables never queue — the slot gate still filters them", () => {
    const world = makeQueueWorld({ reputation: 40, prospectSeed: 90 });
    expect(signsProspect(world)).toBe(false);
  });

  it("stables without foreign-talent posture never queue even at high prestige", () => {
    const world = makeQueueWorld({
      reputation: 85,
      prospectSeed: 90,
      quirks: [],
      aggression: { riskTolerance: 0.1, starBias: 0.1 },
    });
    expect(signsProspect(world)).toBe(false);
  });

  it("mediocre prospects are never queued — the wait costs pipeline years", () => {
    const world = makeQueueWorld({ reputation: 85, prospectSeed: 55 });
    expect(signsProspect(world)).toBe(false);
  });

  it("stables already one trainee deep never queue a second", () => {
    const world = makeQueueWorld({ reputation: 85, prospectSeed: 90, hasTrainee: true });
    expect(signsProspect(world)).toBe(false);
  });

  it("open-slot signing behavior is unchanged — no trainee stamp when the slot is free", () => {
    const world = makeQueueWorld({ reputation: 20, prospectSeed: 90 });
    // Remove the occupant — slot open, even a low-prestige stable signs normally.
    world.rikishi.delete("foreigner-1");
    world.activeRikishiIds = new Set(["trainee-1"].filter((id) => world.rikishi.has(id))) as never;
    (world.heyas.get("heya-q") as { rikishiIds: string[] }).rikishiIds = [];
    const impact = fillVacanciesForNPCWithBidding(world, { "heya-q": 1 });
    const added = impact.collections?.rikishiToAdd ?? [];
    expect(added.length).toBe(1);
    expect((added[0] as { isTrainee?: boolean }).isTrainee).toBeFalsy();
  });
});
