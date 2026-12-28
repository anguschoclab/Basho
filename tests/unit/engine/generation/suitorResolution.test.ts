import { describe, it, expect } from "vitest";
import { resolveCandidateSuitor } from "@/engine/generation/TalentPoolOffers";
import { createHeyaFixture, createRikishiFixture, createWorldFixture, createCandidate, createStaff } from "@tests/helpers/utils/factoryCore";
import type { TalentCandidate, SuitorRef } from "@/engine/types/talent";
import type { WorldState } from "@/engine/types/world";
import { buildCombatProfile } from "@/engine/bout/archetype";

type Suitor = SuitorRef;

function inTalksCandidate(suitors: Suitor[]): TalentCandidate {
  return createCandidate("c1", {
    personId: "c1",
    name: "Test Prospect",
    originRegion: "Japan",
    nationality: "Japan",
    visibilityBand: "public",
    reputationSeed: 60,
    tags: [],
    combatProfile: buildCombatProfile("hybrid"),
    availabilityState: "in_talks",
    competingSuitors: suitors,
    birthYear: 2008,
    archetype: "hybrid",
    heightPotentialCm: 180,
    weightPotentialKg: 100,
    talentSeed: 50,
    temperament: { discipline: 50, volatility: 50 },
  });
}

function worldWith(opts: {
  week: number;
  strongRep?: number;
  weakRep?: number;
  strongDorm?: boolean;
  scoutSkill?: number;
}): WorldState {
  const strong = createHeyaFixture("strong", {
    reputation: opts.strongRep ?? 50,
    infrastructure: opts.strongDorm ? { dormitory: { level: 1, status: "active" } } : {},
  });
  const weak = createHeyaFixture("weak", { reputation: opts.weakRep ?? 50 });
  const staff = new Map();
  if (opts.scoutSkill != null) {
    const scout = createStaff("scout-1", {
      heyaId: "strong",
      role: "scout",
      skill: opts.scoutSkill,
    });
    staff.set(scout.id, scout);
  }
  return createWorldFixture({
    heyas: new Map([
      ["strong", strong],
      ["weak", weak],
    ]),
    staff,
    week: opts.week,
  });
}

const SUITORS: Suitor[] = [
  { heyaId: "strong", interestBand: "low", offerType: "standard", deadlineWeek: 99 },
  { heyaId: "weak", interestBand: "all_in", offerType: "aggressive", deadlineWeek: 99 },
];

describe("resolveCandidateSuitor — P4 sign-chance resolution", () => {
  it("signs the only eligible suitor", () => {
    const world = worldWith({ week: 3 });
    const result = resolveCandidateSuitor(world, inTalksCandidate([SUITORS[0]]));
    expect(result.signed).toBe(true);
    expect(result.candidate.competingSuitors[0]?.heyaId).toBe("strong");
  });

  it("is deterministic for identical world state", () => {
    const c = inTalksCandidate(SUITORS);
    const a = resolveCandidateSuitor(worldWith({ week: 5 }), c);
    const b = resolveCandidateSuitor(worldWith({ week: 5 }), c);
    expect(a.candidate.competingSuitors[0]?.heyaId).toBe(b.candidate.competingSuitors[0]?.heyaId);
  });

  it("prestige + scout negotiation + dormitory outweigh a louder rival over weeks", () => {
    // Equal field, but `strong` carries every structural edge.
    const suitors: Suitor[] = [
      { heyaId: "strong", interestBand: "high", offerType: "standard", deadlineWeek: 99 },
      { heyaId: "weak", interestBand: "low", offerType: "standard", deadlineWeek: 99 },
    ];
    let strongWins = 0;
    const weeks = 24;
    for (let week = 0; week < weeks; week++) {
      const world = worldWith({
        week,
        strongRep: 95,
        weakRep: 20,
        strongDorm: true,
        scoutSkill: 10,
      });
      const result = resolveCandidateSuitor(world, inTalksCandidate(suitors));
      if (result.candidate.competingSuitors[0]?.heyaId === "strong") strongWins++;
    }
    expect(strongWins).toBeGreaterThan(weeks * 0.6);
  });

  it("W AB5 — slot-blocked suitors still compete: signing resolves normally", () => {
    // Pre-AB5 a slot-consuming candidate whose suitors were all foreign-blocked
    // returned to market unsigned. The trainee queue retired that hard block:
    // every suitor competes on the merits and a blocked winner materializes
    // as a trainee downstream.
    const world = worldWith({ week: 2 });
    const foreign = { ...inTalksCandidate(SUITORS), nationality: "Mongolia" };
    const strong = world.heyas.get("strong")!;
    const weak = world.heyas.get("weak")!;
    strong.rikishiIds = ["fs"];
    weak.rikishiIds = ["fw"];
    world.rikishi.set(
      "fs",
      createRikishiFixture("fs", { heyaId: "strong", nationality: "Mongolia" })
    );
    world.rikishi.set(
      "fw",
      createRikishiFixture("fw", { heyaId: "weak", nationality: "Mongolia" })
    );
    const result = resolveCandidateSuitor(world, foreign);
    expect(result.signed).toBe(true);
    expect(result.candidate.availabilityState).toBe("signed");
  });
});
