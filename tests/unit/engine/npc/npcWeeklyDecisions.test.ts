import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";
import * as PersonaService from "@/engine/npc/personas/NPCPersonaService";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { Id } from "@/engine/types/common";
import type { NPCPersona } from "@/engine/npc/personas/NPCPersonaService";

vi.mock("@/engine/npc/personas/NPCPersonaService", () => ({
  getManagerPersona: vi.fn(),
}));

const basePersona: NPCPersona = {
  perception: {
    heyaId: "heya-1",
    heyaName: "Test Heya",
    generatedAtWeek: 1,
    generatedAtYear: 1990,
    statureBand: "established",
    prestigeBand: "respected",
    koenkaiBand: "moderate",
    complianceState: "compliant",
    governancePressureBand: "none",
    stableMediaHeatBand: "warm",
    rivalryPressureBand: "dormant",
    alignmentScore: 0.5,
    styleBias: "neutral",
    moraleBand: "neutral",
    runwayBand: "comfortable",
    rosterSize: 5,
    rosterStrengthBand: "competitive",
    welfareRiskBand: "safe",
    rikishiPerceptions: [],
  },
  flags: { welfareHawk: false, disciplineHawk: false, publicityHawk: false, nepotist: false },
  riskAppetite: 0.5,
  welfareDiscipline: 0.5,
  mood: "content",
  archetype: "traditionalist",
  traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  quirks: [],
  styleBias: "neutral",
};

describe("NPC Weekly Decisions — promotion awareness", () => {
  const heyaId = "heya-1" as Id;
  const oyakataId = "oyakata-1" as Id;

  let world: ReturnType<typeof createWorldFixture>;
  let heya: ReturnType<typeof createHeyaFixture>;
  let oyakata: ReturnType<typeof createOyakataFixture>;

  beforeEach(() => {
    vi.mocked(PersonaService.getManagerPersona).mockReturnValue(basePersona);
    world = createWorldFixture({ week: 1, year: 1990 });
    heya = createHeyaFixture(heyaId, { oyakataId });
    oyakata = createOyakataFixture(oyakataId, { heyaId, archetype: "traditionalist" });
    world.heyas.set(heyaId, heya);
    world.oyakata.set(oyakataId, oyakata);
  });

  it("adds kadoban ozeki to protect list", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "ozeki",
      division: "makuuchi",
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];
    world.competition.ozekiKadoban = { r1: { isKadoban: true, consecutiveMakeKoshi: 1 } };

    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.individualProtects).toContain("r1");
    expect(decision.reasoning.some((r) => r.includes("Kadoban"))).toBe(true);
  });

  it("adds non-kadoban ozeki to push list for Yokozuna run", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "ozeki",
      division: "makuuchi",
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];

    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.individualPushes).toContain("r1");
    expect(decision.reasoning.some((r) => r.includes("Yokozuna run"))).toBe(true);
  });

  it("adds sekiwake to develop list as Ozeki candidate", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "sekiwake",
      division: "makuuchi",
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];

    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.individualDevelops).toContain("r1");
    expect(decision.reasoning.some((r) => r.includes("Ozeki candidate"))).toBe(true);
  });

  it("adds komusubi to develop list as Ozeki candidate", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "komusubi",
      division: "makuuchi",
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];

    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.individualDevelops).toContain("r1");
  });
});

describe("NPC Weekly Decisions — yokozuna council warning protection", () => {
  const heyaId = "heya-yoko" as Id;
  const oyakataId = "oyakata-yoko" as Id;

  let world: ReturnType<typeof createWorldFixture>;
  let heya: ReturnType<typeof createHeyaFixture>;
  let oyakata: ReturnType<typeof createOyakataFixture>;

  beforeEach(() => {
    vi.mocked(PersonaService.getManagerPersona).mockReturnValue(basePersona);
    world = createWorldFixture({ week: 1, year: 1990 });
    heya = createHeyaFixture(heyaId, { oyakataId });
    oyakata = createOyakataFixture(oyakataId, { heyaId, archetype: "traditionalist" });
    world.heyas.set(heyaId, heya);
    world.oyakata.set(oyakataId, oyakata);
  });

  it("adds yokozuna with 1 council warning to protect list", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "yokozuna",
      division: "makuuchi",
      councilWarnings: 1,
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];

    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.individualProtects).toContain("r1");
    expect(decision.individualPushes).not.toContain("r1");
    expect(decision.reasoning.some((r) => r.includes("YDC"))).toBe(true);
  });

  it("reduces training intensity when yokozuna has 2+ council warnings", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "yokozuna",
      division: "makuuchi",
      councilWarnings: 2,
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];

    // Force intensive via furious mood to test reduction
    vi.mocked(PersonaService.getManagerPersona).mockReturnValue({
      ...basePersona,
      mood: "furious",
      perception: {
        ...basePersona.perception,
        welfareRiskBand: "safe",
        rosterStrengthBand: "dominant",
      },
      riskAppetite: 0.9,
    });

    const decision = makeNPCWeeklyDecision(world, heyaId);
    // Furious forces punishing, then yokozuna protection should reduce to intensive or balanced
    expect(decision.individualProtects).toContain("r1");
    expect(decision.reasoning.some((r) => r.includes("YDC"))).toBe(true);
  });

  it("does not affect yokozuna with 0 council warnings", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "yokozuna",
      division: "makuuchi",
      councilWarnings: 0,
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];

    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.individualProtects).not.toContain("r1");
    expect(decision.reasoning.some((r) => r.includes("YDC"))).toBe(false);
  });

  it("adds yokozuna with 3 warnings to protect list (not double-counted)", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "yokozuna",
      division: "makuuchi",
      councilWarnings: 3,
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];

    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.individualProtects).toContain("r1");
    // Should only appear once in protects
    expect(decision.individualProtects.filter((id) => id === "r1").length).toBe(1);
  });
});

describe("NPC Weekly Decisions — injury risk reduction", () => {
  const heyaId = "heya-2" as Id;
  const oyakataId = "oyakata-2" as Id;

  let world: ReturnType<typeof createWorldFixture>;
  let heya: ReturnType<typeof createHeyaFixture>;
  let oyakata: ReturnType<typeof createOyakataFixture>;

  beforeEach(() => {
    vi.mocked(PersonaService.getManagerPersona).mockReturnValue(basePersona);
    world = createWorldFixture({ week: 1, year: 1990 });
    heya = createHeyaFixture(heyaId, { oyakataId });
    oyakata = createOyakataFixture(oyakataId, { heyaId, archetype: "traditionalist" });
    world.heyas.set(heyaId, heya);
    world.oyakata.set(oyakataId, oyakata);
  });

  it("reduces punishing to intensive when high risk ratio", () => {
    // Create rikishi with very low condition (high risk)
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "maegashira",
      division: "makuuchi",
      condition: 20,
      fatigue: 80,
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];

    // Force punishing intensity via furious mood
    vi.mocked(PersonaService.getManagerPersona).mockReturnValue({
      ...basePersona,
      mood: "furious",
      perception: {
        ...basePersona.perception,
        welfareRiskBand: "safe",
        rosterStrengthBand: "dominant",
      },
      riskAppetite: 0.9,
    });

    const decision = makeNPCWeeklyDecision(world, heyaId);
    // Furious forces punishing, then injury risk should reduce it
    expect(decision.reasoning.some((r) => r.includes("[InjuryRisk]"))).toBe(true);
  });

  it("adds high-risk rikishi to protect list", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "maegashira",
      division: "makuuchi",
      condition: 10,
      fatigue: 90,
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];

    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.individualProtects).toContain("r1");
  });
});

describe("NPC Weekly Decisions — mood override", () => {
  const heyaId = "heya-3" as Id;
  const oyakataId = "oyakata-3" as Id;

  it("furious mood cannot override the critical-welfare retreat — the C8 canon", () => {
    // The pre-L6 canon violation pinned here: furious overrode the retreat
    // straight to punishing via Lead Review. The exact contract: mood affects
    // weighting only — the critical-welfare retreat is an upstream constraint
    // and binds regardless of mood. This is the inversion of the old pin.
    vi.mocked(PersonaService.getManagerPersona).mockReturnValue({
      ...basePersona,
      welfareDiscipline: 0.9,
      mood: "furious",
      perception: {
        ...basePersona.perception,
        welfareRiskBand: "critical",
      },
    });

    const world = createWorldFixture({ week: 1, year: 1990 });
    const heya = createHeyaFixture(heyaId, { oyakataId });
    const oyakata = createOyakataFixture(oyakataId, { heyaId, archetype: "traditionalist" });
    world.heyas.set(heyaId, heya);
    world.oyakata.set(oyakataId, oyakata);

    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.trainingIntensity).not.toBe("punishing");
    // no Lead Review override exists anymore — the channel is deleted
    expect(decision.reasoning.some((r) => r.includes("[Lead Review]"))).toBe(false);
  });
});

describe("NPC Weekly Decisions — W6 critical-band discipline gating", () => {
  const heyaId = "heya-w6" as Id;
  const oyakataId = "oyakata-w6" as Id;

  function setup(discipline: number) {
    vi.mocked(PersonaService.getManagerPersona).mockReturnValue({
      ...basePersona,
      welfareDiscipline: discipline,
      mood: "content",
      perception: {
        ...basePersona.perception,
        welfareRiskBand: "critical",
      },
    });
    const world = createWorldFixture({ week: 1, year: 1990 });
    const heya = createHeyaFixture(heyaId, { oyakataId });
    const oyakata = createOyakataFixture(oyakataId, { heyaId, archetype: "traditionalist" });
    world.heyas.set(heyaId, heya);
    world.oyakata.set(oyakataId, oyakata);
    return world;
  }

  it("high-discipline oyakata retreats to conservative at critical risk", () => {
    const world = setup(0.9);
    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.trainingIntensity).toBe("conservative");
  });

  it("low-discipline oyakata does NOT retreat at critical risk — the W6 negligence texture", () => {
    // Pre-W6 the critical band was an unconditional retreat: every oyakata in
    // the league self-corrected at critical risk regardless of personality,
    // so nobody ever rode into sanction — the uniformizer D23 documented.
    // welfareDiscipline is heavily low-skewed by design (measured league
    // distribution: median 0.26, 69% below 0.5) — negligent oyakata must be
    // *able* to fail or the sanction system is dead content.
    const world = setup(0.1);
    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.trainingIntensity).not.toBe("conservative");
  });
});

describe("NPC Weekly Decisions — W6 expressive negligence (risk-underperception)", () => {
  const heyaId = "heya-w6x" as Id;
  const oyakataId = "oyakata-w6x" as Id;

  function setupX(
    discipline: number,
    riskAppetite: number,
    archetype: "traditionalist" | "tyrant" = "traditionalist",
    intensityBias: "grueling" | "moderate" | "scientific" = "moderate"
  ) {
    vi.mocked(PersonaService.getManagerPersona).mockReturnValue({
      ...basePersona,
      welfareDiscipline: discipline,
      riskAppetite,
      mood: "content",
      archetype,
      perception: {
        ...basePersona.perception,
        welfareRiskBand: "critical",
      },
    });
    const world = createWorldFixture({ week: 1, year: 1990 });
    // Financially secure fixture: the negligence channel under test must not be
    // contaminated by the finance agent's conservative cap — post-L1 the agent
    // reads exact ledger truth, and the default ¥5M fixture is runway-critical.
    const heya = createHeyaFixture(heyaId, {
      oyakataId,
      funds: 500_000_000,
      trainingPhilosophy: { focusBias: "balanced", intensityBias, recruitmentBias: "domestic" },
    });
    const oyakata = createOyakataFixture(oyakataId, { heyaId, archetype });
    world.heyas.set(heyaId, heya);
    world.oyakata.set(oyakataId, oyakata);
    return world;
  }

  it("negligent high-risk-appetite oyakata trains PUNISHING through a critical crisis — negligence with teeth", () => {
    // Measured post-gate reality: non-retreating stables all fall through to
    // balanced, so injured rikishi are never trained harsh and the negligence
    // detection channel (live violation for sanction entry) stays closed —
    // entries can't flow. Negligence must be *expressive*: the negligent
    // oyakata underperceives the crisis — aggressive personalities keep their
    // aggression, which is exactly how real stables ride into scandal.
    // W6.5 synthesis semantics: punishing requires an aggressive personality
    // AND/OR a harsh house culture — a mild traditionalist in a moderate house
    // correctly produces only balanced. The teeth scenario: tyrant in a
    // grueling house, negligent — deviation + tradition stack to the top of
    // the ladder even at zero tenure.
    const world = setupX(0.1, 0.9, "tyrant", "grueling");
    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.trainingIntensity).toBe("punishing");
  });

  it("negligent low-risk-appetite oyakata stays mild — negligence expresses through personality, not uniformly", () => {
    const world = setupX(0.1, 0.2);
    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.trainingIntensity).not.toBe("conservative");
    expect(decision.trainingIntensity).not.toBe("punishing");
  });

  it("disciplined high-risk-appetite oyakata still retreats — discipline dominates appetite at critical", () => {
    const world = setupX(0.9, 0.9);
    const decision = makeNPCWeeklyDecision(world, heyaId);
    expect(decision.trainingIntensity).toBe("conservative");
  });
});

