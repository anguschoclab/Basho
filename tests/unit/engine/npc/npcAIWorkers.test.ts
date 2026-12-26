import { describe, it, expect } from "vitest";
import {
  spawnTrainingWorker,
  spawnScoutingWorker,
  spawnPersonnelWorker,
  spawnGlobalWorker,
  type TrainingWorkerContext,
  type ScoutingWorkerContext,
  type PersonnelWorkerContext,
  type GlobalWorkerContext,
} from "@/engine/npc/npcAIWorkers";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { PerceptionSnapshot, RikishiPerception } from "@/engine/npc/perception";
import type { OyakataStyleProfile } from "@/engine/npc/personas/oyakataStylePreferences";

function makePerception(overrides: Partial<PerceptionSnapshot> = {}): PerceptionSnapshot {
  return {
    heyaId: "h1",
    heyaName: "Test Heya",
    generatedAtWeek: 1,
    generatedAtYear: 2025,
    statureBand: "established",
    prestigeBand: "respected",
    runwayBand: "comfortable",
    koenkaiBand: "moderate",
    welfareRiskBand: "safe",
    complianceState: "compliant",
    governancePressureBand: "none",
    stableMediaHeatBand: "cold",
    rivalryPressureBand: "dormant",
    rosterStrengthBand: "competitive",
    rosterSize: 5,
    moraleBand: "neutral",
    rikishiPerceptions: [],
    alignmentScore: 100,
    styleBias: "neutral",
    ...overrides,
  };
}

function makeRikishiPerception(overrides: Partial<RikishiPerception> = {}): RikishiPerception {
  return {
    rikishiId: "r1",
    shikona: "Test Rikishi",
    rank: "maegashira",
    style: "oshi",
    healthBand: "good",
    mediaHeatBand: "cold",
    momentum: "steady",
    ageBand: "prime",
    experienceBand: "veteran",
    weightBand: "solid",
    heightBand: "average",
    ...overrides,
  };
}

/** W6.5: synthesis-input fixture defaults. NOTE the corrected scales —
 *  riskAppetite/welfareDiscipline are 0-1 in production (persona-derived);
 *  this file's legacy fixtures used a 0-100 scale that passed vacuously
 *  because every value exceeded every threshold. */
const SYNTH_DEFAULTS = {
  archetype: "strategist" as const,
  trainingPhilosophy: { focusBias: "balanced" as const, intensityBias: "moderate" as const, recruitmentBias: "domestic" as const },
  yearsInCharge: 0,
};

// ── spawnTrainingWorker ────────────────────────────────────────────────────

describe("spawnTrainingWorker", () => {
  it("returns conservative intensity when welfare risk is critical", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ welfareRiskBand: "critical" }),
      riskAppetite: 0.8,
      welfareDiscipline: 0.9,
      mood: "content",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.trainingIntensity).toBe("conservative");
    expect(result.reasoning.length).toBe(3);
  });

  it("returns conservative when fragile ratio is high", () => {
    const perceptions = [
      makeRikishiPerception({ rikishiId: "r1", healthBand: "fragile" }),
      makeRikishiPerception({ rikishiId: "r2", healthBand: "worn" }),
      makeRikishiPerception({ rikishiId: "r3", healthBand: "good" }),
    ];
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ rikishiPerceptions: perceptions, rosterSize: 3 }),
      riskAppetite: 0.8,
      welfareDiscipline: 0.9,
      mood: "content",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.trainingIntensity).toBe("conservative");
  });

  it("returns balanced when morale is mutinous", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ moraleBand: "mutinous" }),
      riskAppetite: 0.5,
      welfareDiscipline: 0.9,
      mood: "content",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.trainingIntensity).toBe("balanced");
  });

  it("returns punishing for a hard-driving master with high risk appetite and safe welfare", () => {
    // W6.5 synthesis semantics: intensity = tradition baseline + personality
    // deviation × imprint weight. riskAppetite alone cannot reach punishing —
    // the deviation must be archetype-led (tyrant +2) and imprint-weighted by
    // tenure. tyrant(dev 2) + appetite(0.9→+0.4) × imprint(10yr→0.7) = 1.68
    // → round 2 rungs above the balanced baseline = punishing.
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ welfareRiskBand: "safe" }),
      riskAppetite: 0.9,
      welfareDiscipline: 0.5,
      mood: "content",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
      archetype: "tyrant",
      yearsInCharge: 10,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.trainingIntensity).toBe("punishing");
  });

  it("returns punishing when mood is furious", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ welfareRiskBand: "safe", rosterStrengthBand: "weak" }),
      riskAppetite: 0.3,
      welfareDiscipline: 0.5,
      mood: "furious",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.trainingIntensity).toBe("punishing");
  });

  it("caps intensity at complianceCap when set", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ welfareRiskBand: "safe" }),
      riskAppetite: 0.9,
      welfareDiscipline: 0.5,
      mood: "content",
      complianceCap: "balanced",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.trainingIntensity).toBe("balanced");
  });

  it("returns focus 'power' for size_matters philosophy", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ welfareRiskBand: "safe" }),
      riskAppetite: 0.3,
      welfareDiscipline: 0.5,
      mood: "content",
      philosophy: "size_matters",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.trainingFocus).toBe("power");
  });

  it("returns focus 'speed' for innovator philosophy", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ welfareRiskBand: "safe" }),
      riskAppetite: 0.3,
      welfareDiscipline: 0.5,
      mood: "content",
      philosophy: "innovator",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.trainingFocus).toBe("speed");
  });

  it("returns focus 'technique' for weak roster", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ rosterStrengthBand: "weak" }),
      riskAppetite: 0.3,
      welfareDiscipline: 0.5,
      mood: "content",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.trainingFocus).toBe("technique");
  });

  it("returns recovery 'high' when welfare risk is critical", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ welfareRiskBand: "critical" }),
      riskAppetite: 0.5,
      welfareDiscipline: 0.9,
      mood: "content",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.recovery).toBe("high");
  });

  it("returns recovery 'low' when welfare is safe and no fragile rikishi", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception({ welfareRiskBand: "safe", rosterSize: 5 }),
      riskAppetite: 0.5,
      welfareDiscipline: 0.1,
      mood: "content",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.recovery).toBe("low");
  });

  it("always returns 3 reasoning strings", () => {
    const ctx: TrainingWorkerContext = {
      perception: makePerception(),
      riskAppetite: 0.5,
      welfareDiscipline: 0.9,
      mood: "content",
      tradition: 0.5,
      ...SYNTH_DEFAULTS,
    };
    const result = spawnTrainingWorker(ctx);
    expect(result.reasoning).toHaveLength(3);
    expect(result.reasoning[0]).toContain("[Training Worker]");
    expect(result.reasoning[1]).toContain("[Focus Worker]");
    expect(result.reasoning[2]).toContain("[Recovery Worker]");
  });
});

// ── spawnScoutingWorker ────────────────────────────────────────────────────

describe("spawnScoutingWorker", () => {
  it("returns 'none' priority when runway is desperate", () => {
    const ctx: ScoutingWorkerContext = {
      runwayBand: "desperate",
      rosterSize: 10,
      rosterStrengthBand: "competitive",
      ambition: 0.8,
      hasSleeperScout: false,
    };
    const result = spawnScoutingWorker(ctx);
    expect(result.priority).toBe("none");
    expect(result.reason).toContain("[Scouting Worker]");
  });

  it("returns 'none' priority when runway is critical", () => {
    const ctx: ScoutingWorkerContext = {
      runwayBand: "critical",
      rosterSize: 10,
      rosterStrengthBand: "competitive",
      ambition: 0.8,
      hasSleeperScout: false,
    };
    const result = spawnScoutingWorker(ctx);
    expect(result.priority).toBe("none");
  });

  it("returns 'aggressive' when roster is small", () => {
    const ctx: ScoutingWorkerContext = {
      runwayBand: "comfortable",
      rosterSize: 3,
      rosterStrengthBand: "competitive",
      ambition: 0.5,
      hasSleeperScout: false,
    };
    const result = spawnScoutingWorker(ctx);
    expect(result.priority).toBe("aggressive");
  });

  it("returns 'aggressive' when roster strength is weak", () => {
    const ctx: ScoutingWorkerContext = {
      runwayBand: "comfortable",
      rosterSize: 10,
      rosterStrengthBand: "weak",
      ambition: 0.5,
      hasSleeperScout: false,
    };
    const result = spawnScoutingWorker(ctx);
    expect(result.priority).toBe("aggressive");
  });

  it("returns 'active' when hasSleeperScout is true", () => {
    const ctx: ScoutingWorkerContext = {
      runwayBand: "comfortable",
      rosterSize: 10,
      rosterStrengthBand: "competitive",
      ambition: 0.5,
      hasSleeperScout: true,
    };
    const result = spawnScoutingWorker(ctx);
    expect(result.priority).toBe("active");
  });

  it("returns 'active' when ambition >= 75 and roster not dominant", () => {
    const ctx: ScoutingWorkerContext = {
      runwayBand: "comfortable",
      rosterSize: 10,
      rosterStrengthBand: "strong",
      ambition: 0.8,
      hasSleeperScout: false,
    };
    const result = spawnScoutingWorker(ctx);
    expect(result.priority).toBe("active");
  });

  it("returns 'passive' when roster is dominant", () => {
    const ctx: ScoutingWorkerContext = {
      runwayBand: "comfortable",
      rosterSize: 15,
      rosterStrengthBand: "dominant",
      ambition: 0.5,
      hasSleeperScout: false,
    };
    const result = spawnScoutingWorker(ctx);
    expect(result.priority).toBe("passive");
  });
});

// ── spawnPersonnelWorker ───────────────────────────────────────────────────

describe("spawnPersonnelWorker", () => {
  it("protects fragile rikishi", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1" });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: PersonnelWorkerContext = {
      rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1", healthBand: "fragile" })],
      welfareDiscipline: 0.9,
      world,
    };
    const result = spawnPersonnelWorker(ctx);
    expect(result.protectIds).toContain("r1");
  });

  it("protects worn high-rank rikishi", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", rank: "ozeki" });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: PersonnelWorkerContext = {
      rikishiPerceptions: [
        makeRikishiPerception({ rikishiId: "r1", healthBand: "worn", rank: "ozeki" }),
      ],
      welfareDiscipline: 0.5,
      world,
    };
    const result = spawnPersonnelWorker(ctx);
    expect(result.protectIds).toContain("r1");
  });

  it("withdraws seriously injured rikishi", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      isKyujo: false,
      injuryWeeksRemaining: 4,
      injuryStatus: { type: "tear", severity: "serious", weeksRemaining: 4 },
    });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: PersonnelWorkerContext = {
      rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1" })],
      welfareDiscipline: 0.9,
      world,
    };
    const result = spawnPersonnelWorker(ctx);
    expect(result.withdrawalIds).toContain("r1");
  });

  it("does not withdraw already kyujo rikishi", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      isKyujo: true,
      injuryWeeksRemaining: 4,
      injuryStatus: { type: "tear", severity: "serious", weeksRemaining: 4 },
    });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: PersonnelWorkerContext = {
      rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1" })],
      welfareDiscipline: 0.9,
      world,
    };
    const result = spawnPersonnelWorker(ctx);
    expect(result.withdrawalIds).not.toContain("r1");
  });

  it("assigns individualPushes for style-matched healthy rikishi with style_purist philosophy", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId: "h1",
      style: "oshi",
      combatProfile: {
        archetype: "oshi",
        familyPreferences: { push: 25, belt: 25, trick: 25, speed: 25 },
        preferredGrip: "none",
        preferredGripDepth: "standard",
        statModifiers: {},
        counterFamily: "push",
        archetypeBehavior: {
          tachiaiSpeedBonus: 0,
          lateralMovementBonus: 0,
          edgeEscapeBonus: 0,
          beltTorqueBonus: 0,
          pushVelocityBonus: 0,
        },
      },
    });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const styleProfile: OyakataStyleProfile = {
      philosophy: "style_purist",
      preferredArchetypes: ["oshi"],
      preferredStyle: "oshi",
      statWeights: { power: 1, speed: 1, technique: 1, size: 1, potential: 1 },
      description: "test",
    };
    const ctx: PersonnelWorkerContext = {
      rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1", healthBand: "peak" })],
      welfareDiscipline: 0.9,
      styleProfile,
      world,
    };
    const result = spawnPersonnelWorker(ctx);
    expect(result.individualPushes).toContain("r1");
  });

  it("assigns individualDevelops for partial style match", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId: "h1",
      style: "oshi",
      combatProfile: {
        archetype: "yotsu",
        familyPreferences: { push: 25, belt: 25, trick: 25, speed: 25 },
        preferredGrip: "none",
        preferredGripDepth: "standard",
        statModifiers: {},
        counterFamily: "push",
        archetypeBehavior: {
          tachiaiSpeedBonus: 0,
          lateralMovementBonus: 0,
          edgeEscapeBonus: 0,
          beltTorqueBonus: 0,
          pushVelocityBonus: 0,
        },
      },
    });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const styleProfile: OyakataStyleProfile = {
      philosophy: "balanced",
      preferredArchetypes: ["oshi"],
      preferredStyle: "oshi",
      statWeights: { power: 1, speed: 1, technique: 1, size: 1, potential: 1 },
      description: "test",
    };
    const ctx: PersonnelWorkerContext = {
      rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1", healthBand: "good" })],
      welfareDiscipline: 0.5,
      styleProfile,
      world,
    };
    const result = spawnPersonnelWorker(ctx);
    expect(result.individualDevelops).toContain("r1");
  });

  it("limits individualPushes to 3", () => {
    const perceptions: RikishiPerception[] = [];
    const rikishiMap = new Map();
    for (let i = 0; i < 5; i++) {
      const id = `r${i}`;
      const r = createRikishiFixture(id, { heyaId: "h1", style: "oshi" });
      rikishiMap.set(id, r);
      perceptions.push(makeRikishiPerception({ rikishiId: id, healthBand: "peak" }));
    }
    const heya = createHeyaFixture("h1", { rikishiIds: perceptions.map((p) => p.rikishiId) });
    const world = createWorldFixture({ rikishi: rikishiMap, heyas: new Map([["h1", heya]]) });
    const styleProfile: OyakataStyleProfile = {
      philosophy: "style_purist",
      preferredArchetypes: ["oshi"],
      preferredStyle: "oshi",
      statWeights: { power: 1, speed: 1, technique: 1, size: 1, potential: 1 },
      description: "test",
    };
    const ctx: PersonnelWorkerContext = {
      rikishiPerceptions: perceptions,
      welfareDiscipline: 0.9,
      styleProfile,
      world,
    };
    const result = spawnPersonnelWorker(ctx);
    expect(result.individualPushes.length).toBeLessThanOrEqual(3);
  });
});

// ── spawnGlobalWorker ──────────────────────────────────────────────────────

describe("spawnGlobalWorker", () => {
  it("returns empty reasoning when no invitations for heya", () => {
    const world = createWorldFixture();
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.6,
      riskAppetite: 0.5,
      perception: makePerception(),
      pendingExhibitions: [],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.acceptedExhibitionId).toBeUndefined();
    expect(result.reasoning).toEqual([]);
  });

  it("declines when no healthy rikishi available", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", injured: true });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.8,
      riskAppetite: 0.5,
      perception: makePerception({
        rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1" })],
      }),
      pendingExhibitions: [
        {
          id: "e1",
          heyaId: "h1",
          prestige: 80,
          region: "Mongolia",
          dominantStyle: "oshi",
          expiresAtWeek: 10,
        },
      ],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.acceptedExhibitionId).toBeUndefined();
    expect(result.reasoning.some((r) => r.includes("No healthy"))).toBe(true);
  });

  it("accepts exhibition when ambition > 40 and rank met", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", rank: "maegashira", stats: { power: 80 },});
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.6,
      riskAppetite: 0.5,
      perception: makePerception({
        rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1" })],
      }),
      pendingExhibitions: [
        {
          id: "e1",
          heyaId: "h1",
          prestige: 60,
          region: "Mongolia",
          dominantStyle: "oshi",
          requiresRank: "maegashira",
          expiresAtWeek: 10,
        },
      ],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.acceptedExhibitionId).toBe("e1");
    expect(result.rikishiId).toBe("r1");
  });

  it("accepts when prestige > 50 even with low ambition", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", rank: "maegashira", stats: { power: 80 },});
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.2,
      riskAppetite: 0.5,
      perception: makePerception({
        rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1" })],
      }),
      pendingExhibitions: [
        {
          id: "e1",
          heyaId: "h1",
          prestige: 70,
          region: "East_Asia",
          dominantStyle: "yotsu",
          expiresAtWeek: 10,
        },
      ],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.acceptedExhibitionId).toBe("e1");
  });

  it("picks the highest-power healthy rikishi among several candidates", () => {
    const rWeak = createRikishiFixture("weak", { heyaId: "h1", stats: { power: 40 },});
    const rStrong = createRikishiFixture("strong", { heyaId: "h1", stats: { power: 90 },});
    const rMid = createRikishiFixture("mid", { heyaId: "h1", stats: { power: 70 },});
    const heya = createHeyaFixture("h1", { rikishiIds: ["weak", "strong", "mid"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["weak", rWeak],
        ["strong", rStrong],
        ["mid", rMid],
      ]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.6,
      riskAppetite: 0.5,
      perception: makePerception({
        rikishiPerceptions: [
          makeRikishiPerception({ rikishiId: "weak" }),
          makeRikishiPerception({ rikishiId: "strong" }),
          makeRikishiPerception({ rikishiId: "mid" }),
        ],
      }),
      pendingExhibitions: [
        {
          id: "e1",
          heyaId: "h1",
          prestige: 60,
          region: "Mongolia",
          dominantStyle: "oshi",
          expiresAtWeek: 10,
        },
      ],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.acceptedExhibitionId).toBe("e1");
    expect(result.rikishiId).toBe("strong");
  });

  it("breaks power ties by first rikishiPerceptions order (first-max wins)", () => {
    const rA = createRikishiFixture("a", { heyaId: "h1", stats: { power: 90 },});
    const rB = createRikishiFixture("b", { heyaId: "h1", stats: { power: 90 },});
    const heya = createHeyaFixture("h1", { rikishiIds: ["a", "b"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["a", rA],
        ["b", rB],
      ]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.6,
      riskAppetite: 0.5,
      perception: makePerception({
        rikishiPerceptions: [
          makeRikishiPerception({ rikishiId: "a" }),
          makeRikishiPerception({ rikishiId: "b" }),
        ],
      }),
      pendingExhibitions: [
        {
          id: "e1",
          heyaId: "h1",
          prestige: 60,
          region: "Mongolia",
          dominantStyle: "oshi",
          expiresAtWeek: 10,
        },
      ],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.rikishiId).toBe("a");
  });

  it("skips retired, injured, kyujo, and missing-from-world candidates", () => {
    const rRet = createRikishiFixture("ret", { heyaId: "h1", isRetired: true, stats: { power: 99 },});
    const rInj = createRikishiFixture("inj", { heyaId: "h1", injured: true, stats: { power: 95 },});
    const rKyu = createRikishiFixture("kyu", { heyaId: "h1", isKyujo: true, stats: { power: 93 },});
    const rOk = createRikishiFixture("ok", { heyaId: "h1", stats: { power: 10 },});
    const heya = createHeyaFixture("h1", { rikishiIds: ["ret", "inj", "kyu", "ok"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["ret", rRet],
        ["inj", rInj],
        ["kyu", rKyu],
        ["ok", rOk],
        // "ghost" intentionally absent — perception references a nonexistent rikishi
      ]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.6,
      riskAppetite: 0.5,
      perception: makePerception({
        rikishiPerceptions: [
          makeRikishiPerception({ rikishiId: "ret" }),
          makeRikishiPerception({ rikishiId: "ghost" }),
          makeRikishiPerception({ rikishiId: "inj" }),
          makeRikishiPerception({ rikishiId: "kyu" }),
          makeRikishiPerception({ rikishiId: "ok" }),
        ],
      }),
      pendingExhibitions: [
        {
          id: "e1",
          heyaId: "h1",
          prestige: 60,
          region: "Mongolia",
          dominantStyle: "oshi",
          expiresAtWeek: 10,
        },
      ],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.rikishiId).toBe("ok");
  });

  it("declines when rank requirement not met", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", rank: "makushita", stats: { power: 80 },});
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.8,
      riskAppetite: 0.5,
      perception: makePerception({
        rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1" })],
      }),
      pendingExhibitions: [
        {
          id: "e1",
          heyaId: "h1",
          prestige: 80,
          region: "Mongolia",
          dominantStyle: "oshi",
          requiresRank: "juryo",
          expiresAtWeek: 10,
        },
      ],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.acceptedExhibitionId).toBeUndefined();
  });

  it("handles exhibitions with only required fields (no optional fields)", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", rank: "maegashira", stats: { power: 80 },});
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.6,
      riskAppetite: 0.5,
      perception: makePerception({
        rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1" })],
      }),
      pendingExhibitions: [
        { id: "e1", heyaId: "h1", prestige: 60, region: "Mongolia", expiresAtWeek: 10 },
      ],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.acceptedExhibitionId).toBe("e1");
  });

  it("does not match exhibitions with different heyaId", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", rank: "maegashira", stats: { power: 80 },});
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const ctx: GlobalWorkerContext = {
      heyaId: "h1",
      ambition: 0.6,
      riskAppetite: 0.5,
      perception: makePerception({
        rikishiPerceptions: [makeRikishiPerception({ rikishiId: "r1" })],
      }),
      pendingExhibitions: [
        { id: "e1", heyaId: "h2", prestige: 60, region: "Mongolia", expiresAtWeek: 10 },
      ],
      world,
    };
    const result = spawnGlobalWorker(ctx);
    expect(result.acceptedExhibitionId).toBeUndefined();
    expect(result.reasoning).toEqual([]);
  });
});
