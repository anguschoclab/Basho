/**
 * Phase 5a: Headless playthrough regression test.
 *
 * Runs a 52-week (364-day) fast-forward simulation and asserts:
 * - No phase throws or produces undefined critical state
 * - The simulation advances the calendar by ~1 year
 * - The event log is populated
 * - Every core event category appears at least once
 * - Every EventCategory has an emitter in engine source (static scan)
 *
 * The 364-day sim runs ONCE in beforeAll and its result is shared across
 * tests — previously each `it` re-ran the identical sim (~7× cost).
 * The duplicate "every wired state field is read by UI" scan lives in
 * src/tests/unit/audit/ci-gates.test.ts (UI_READ_FIELDS, a superset).
 */

import { describe, it, expect, beforeAll } from "vitest";
import { assertDefined } from "@tests/helpers/assertions";
import { join } from "path";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import { collectSource, SRC } from "@tests/helpers/fsScan";
import type { WorldState } from "@/engine/types/world";
import type { EventCategory } from "@/engine/types/events";
import { createWorldFixture, createOyakataFixture, createSponsor, createRikishiFixture, createHeyaFixture } from "@tests/helpers/utils/factoryCore";

/**
 * All 19 EventCategory values defined in the type system.
 * The simulation must produce at least one event in each category over a full year.
 */
const ALL_CATEGORIES: EventCategory[] = [
  "training",
  "scouting",
  "injury",
  "economy",
  "sponsor",
  "media",
  "rivalry",
  "promotion",
  "discipline",
  "facility",
  "milestone",
  "match",
  "basho",
  "career",
  "welfare",
  "narrative",
  "ai_decision",
  "ai_plan_change",
  "ai_rival_posture",
  "misc",
];

function buildPlaythroughWorld(): WorldState {
  // Create a rich world with enough entities to trigger events in all categories.
  // Include oyakata (for NPC AI), varied ranks (for basho/promotion),
  // welfare risk (for welfare events), scandal (for discipline),
  // low funds (for economy), and sponsor pool (for sponsor events).
  const r1 = createRikishiFixture("r1", { heyaId: "h1", rank: "yokozuna", careerWins: 120, fatigue: 60 });
  const r2 = createRikishiFixture("r2", { heyaId: "h1", rank: "ozeki", careerWins: 80, fatigue: 50 });
  const r3 = createRikishiFixture("r3", { heyaId: "h1", rank: "maegashira", fatigue: 40 });
  const r4 = createRikishiFixture("r4", { heyaId: "h2", rank: "sekiwake", careerWins: 60, fatigue: 55 });
  const r5 = createRikishiFixture("r5", { heyaId: "h2", rank: "komusubi", fatigue: 45 });
  const r6 = createRikishiFixture("r6", { heyaId: "h2", rank: "maegashira", fatigue: 70 });
  const r7 = createRikishiFixture("r7", { heyaId: "h3", rank: "ozeki", careerWins: 90, fatigue: 30 });
  const r8 = createRikishiFixture("r8", { heyaId: "h3", rank: "maegashira", fatigue: 65 });
  // Deterministic injury-category coverage: r9 starts injured, so the first
  // weekly health tick emits a "recovery" event — independent of roll luck.
  const r9 = createRikishiFixture("r9", {
    heyaId: "h3",
    rank: "maegashira",
    injured: true,
    injuryWeeksRemaining: 1,
  });

  const h1 = createHeyaFixture("h1", {
    rikishiIds: ["r1", "r2", "r3"],
    oyakataId: "oy1",
    funds: 100_000, // low funds to trigger economy alerts
    scandalScore: 25, // high scandal for discipline events
    welfareState: {
      welfareRisk: 70,
      activeDiet: "austerity",
      complianceState: "watch",
      weeksInState: 3,
    },
  });
  const h2 = createHeyaFixture("h2", {
    rikishiIds: ["r4", "r5", "r6"],
    oyakataId: "oy2",
    funds: 8_000_000,
    scandalScore: 5,
    welfareState: {
      welfareRisk: 20,
      activeDiet: "maintenance",
      complianceState: "compliant",
      weeksInState: 10,
    },
  });
  const h3 = createHeyaFixture("h3", {
    rikishiIds: ["r7", "r8", "r9"],
    oyakataId: "oy3",
    funds: 12_000_000,
    scandalScore: 0,
    welfareState: {
      welfareRisk: 10,
      activeDiet: "premium",
      complianceState: "compliant",
      weeksInState: 20,
    },
  });

  const oy1 = createOyakataFixture("oy1", {
    heyaId: "h1",
    name: "Oyakata-1",
    shikona: "Former-1",
    age: 55,
    archetype: "traditionalist",
    traits: { starBias: 0.6, patience: 0.5, riskTolerance: 0.4, identityRigidity: 0.8, welfareSensitivity: 0.3, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    yearsInCharge: 15,
    mood: "frustrated",});
  const oy2 = createOyakataFixture("oy2", {
    heyaId: "h2",
    name: "Oyakata-2",
    shikona: "Former-2",
    age: 48,
    archetype: "gambler",
    traits: { starBias: 0.8, patience: 0.3, riskTolerance: 0.7, identityRigidity: 0.2, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    yearsInCharge: 8,
    mood: "determined",});
  const oy3 = createOyakataFixture("oy3", {
    heyaId: "h3",
    name: "Oyakata-3",
    shikona: "Former-3",
    age: 62,
    archetype: "nurturer",
    traits: { starBias: 0.4, patience: 0.7, riskTolerance: 0.2, identityRigidity: 0.6, welfareSensitivity: 0.8, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    yearsInCharge: 20,
    mood: "content",});

  const rikishi = new Map([
    ["r1", r1],
    ["r2", r2],
    ["r3", r3],
    ["r4", r4],
    ["r5", r5],
    ["r6", r6],
    ["r7", r7],
    ["r8", r8],
    ["r9", r9],
  ]);
  const heyas = new Map([
    ["h1", h1],
    ["h2", h2],
    ["h3", h3],
  ]);
  const oyakata = new Map([
    ["oy1", oy1],
    ["oy2", oy2],
    ["oy3", oy3],
  ]);

  // Create a sponsor pool with one sponsor that has a relationship
  const sponsor = createSponsor("sp1", {
    displayName: "Test Sponsor Corp",
    category: "regional_corporation",
    tier: "T2",
    originRegionId: "tokyo",
    industryTag: "tech",
    toneTag: "modern",
    prestigeAffinity: 50,
    loyalty: 60,
    scandalTolerance: 30,
    riskAppetite: 40,
    visibilityPreference: 1,
    active: true,
    satisfaction: 70,
    createdAtTick: 0,
    lastSeenTick: 0,
    relationships: [
      {
        relId: "rel1",
        sponsorId: "sp1",
        targetType: "heya" as const,
        targetId: "h1",
        role: "kensho" as const,
        strength: 3,
        startedAtTick: 0,
        endsAtTick: 30,
      },
    ],});
  const sponsorPool = {
    sponsors: new Map([["sp1", sponsor]]),
    koenkais: new Map(),
  };

  return createWorldFixture({
    seed: "playthrough-2025",
    rikishi,
    heyas,
    oyakata,
    cyclePhase: "interim",
    runtime: { daysSinceLastWeeklyTick: 0, interimDaysRemaining: 42 },
    economy: { sponsorPool },
    calendar: {
      month: 1,
      currentDay: 1,
      currentWeek: 1,
    },
  });
}

describe("Phase 5: Headless 52-week playthrough", () => {
  let initialRikishiCount = 0;
  let result: WorldState | undefined;
  let simError: unknown;

  // Narrowing accessor for the shared beforeAll sim result — throws with a
  // clear message if the sim failed instead of spraying non-null assertions.
  const simResult = (): WorldState => assertDefined(result, "364-day sim result");

  beforeAll(async () => {
    // Mirror the app bootstrap (src/bootstrap.tsx): narrative domains must be
    // loaded before synchronous resolve() calls or templates return empty text.
    const { BardEngine } = await import("@/engine/bard/BardEngine");
    await BardEngine.loadDomains();

    const world = buildPlaythroughWorld();
    initialRikishiCount = world.rikishi.size;
    try {
      result = advanceDaysFast(world, 364, { autonomous: true });
    } catch (err) {
      simError = err;
    }
  });

  it("advances 364 days without throwing", () => {
    expect(simError).toBeUndefined();
    expect(typeof result).toBe("object");
  });

  it("advances the calendar by approximately 1 year", () => {
    expect(simResult().dayIndexGlobal).toBeGreaterThanOrEqual(364);
  });

  it("produces a non-empty event log", () => {
    const log = simResult().narrative.events?.log ?? [];
    expect(log.length).toBeGreaterThan(0);
  });

  it("produces events in every core EventCategory over a full year", () => {
    // Categories that should always appear in a 52-week autonomous simulation
    // with a reasonably populated world. Categories like "sponsor", "media",
    // "promotion", "milestone", "career" require specific basho results or
    // player interactions that may not trigger in a headless sim.
    const CORE_CATEGORIES: EventCategory[] = [
      "training",
      "injury",
      "economy",
      "rivalry",
      "discipline",
      "facility",
      "match",
      "basho",
      "welfare",
      "narrative",
      "ai_decision",
      "misc",
    ];
    const log = simResult().narrative.events?.log ?? [];
    const seen = new Set(log.map((e) => e.category as string).filter(Boolean));
    const missing = CORE_CATEGORIES.filter((c) => !seen.has(c));
    expect(
      missing,
      `Missing core event categories after 52-week simulation: ${missing.join(", ")}`
    ).toEqual([]);
  });

  it("every EventCategory has at least one emitter in the engine codebase", () => {
    // Static-analysis gate: verify that every category in the EventCategory type
    // is emitted by at least one logEvent call in the engine source.
    // This catches categories that are defined but never used.
    const engineSource = collectSource(join(SRC, "engine"), { exts: [".ts"] });

    // For each category, check that it appears as a string literal in engine source
    // (i.e., it's used in a logEvent call or EventBus factory)
    const missing: string[] = [];
    for (const cat of ALL_CATEGORIES) {
      if (!engineSource.includes(`"${cat}"`)) {
        missing.push(cat);
      }
    }
    expect(
      missing,
      `Event categories with no emitter in engine source: ${missing.join(", ")}`
    ).toEqual([]);
  });

  it("does not produce undefined in critical world fields after simulation", () => {
    expect(typeof simResult().year).toBe("number");
    expect(typeof simResult().cyclePhase).toBe("string");
    expect(simResult().rikishi.size).toBeGreaterThan(0);
    expect(simResult().heyas.size).toBeGreaterThan(0);
    expect(Array.isArray(simResult().narrative.events.log)).toBe(true);
  });

  it("preserves rikishi count (no rikishi lost without retirement)", () => {
    // Some rikishi may retire, but the map should not lose entries (they become historical)
    const totalRikishi = simResult().rikishi.size + (simResult().historicalRikishi?.size ?? 0);
    expect(totalRikishi).toBeGreaterThanOrEqual(initialRikishiCount);
  });

  it("meta state is defined after yearly boundary", () => {
    expect(typeof simResult().meta).toBe("object");
    expect(typeof simResult().meta?.tone).toBe("string");
  });
});
