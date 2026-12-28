/**
 * L5 red-test gate — meta adaptation extension to all six canon levers.
 *
 * Canon §9 lists exactly six non-training adaptation levers: recruitment
 * bias, roster size contraction/expansion, facility investment priority,
 * foreign-slot usage strategy, focus slot allocation, release/retention
 * policy. Pre-L5 reality: only recruitment (bid family bias) and recovery
 * emphasis are wired; scoutingBoost is a dead field. This lane extends the
 * committed posture to measurable effects in ALL six channels, and fixes
 * the gambler commitment-window defect (posture re-rolling weekly instead
 * of persisting ≥ its lag window).
 */
import { describe, expect, it } from "vitest";
// RED — does not exist yet.
import {
  metaLeverDirectives,
  type MetaLeverDirectives,
} from "@/engine/npc/metaLeverDirectives";
import { evaluateAdaptation, type MetaAdaptationState } from "@/engine/npc/ArchetypeAdaptation";
import {
  createHeyaFixture,
  createOyakataFixture,
  createWorldFixture,
} from "../../../../helpers/utils/factoryCore";

describe("metaLeverDirectives — exact derivation per posture", () => {
  it("embrace_meta expands the roster target (+1); counter_meta contracts (−1)", () => {
    const embrace = metaLeverDirectives("embrace_meta", "push");
    expect(embrace.rosterTargetShift).toBe(1);
    const counter = metaLeverDirectives("counter_meta", "push");
    expect(counter.rosterTargetShift).toBe(-1);
  });

  it("facility priority ordering: embrace → training, counter → scouting", () => {
    expect(metaLeverDirectives("embrace_meta", "belt").facilityPriority).toBe("training");
    expect(metaLeverDirectives("counter_meta", "belt").facilityPriority).toBe("scouting");
  });

  it("foreign-slot usage strategy follows the committed family in both postures", () => {
    // embrace: foreign recruitment seeks the meta family itself.
    const embrace = metaLeverDirectives("embrace_meta", "push");
    expect(embrace.foreignStyleTarget).toBe("push");
    // counter: foreign recruitment seeks the counter family (belt counters push).
    const counter = metaLeverDirectives("counter_meta", "push");
    expect(counter.foreignStyleTarget).toBe("belt");
  });

  it("focus allocation bias narrows onto the committed family", () => {
    const embrace = metaLeverDirectives("embrace_meta", "speed");
    expect(embrace.focusFamilyBias).toEqual({ family: "speed", narrow: true });
    const counter = metaLeverDirectives("counter_meta", "speed");
    // counter-meta of speed is push per the canonical counter map.
    expect(counter.focusFamilyBias).toEqual({ family: "push", narrow: true });
  });

  it("release policy: embrace churns off-style veterans; counter retains for identity", () => {
    // releaseThresholdShift is signed on the release-ordering key — negative
    // means quicker to release (churn), positive means slower (loyalty).
    expect(metaLeverDirectives("embrace_meta", "trick").releaseThresholdShift).toBeLessThan(0);
    expect(metaLeverDirectives("counter_meta", "trick").releaseThresholdShift).toBeGreaterThan(0);
  });

  it("scouting style targets carry the committed family — the scoutingBoost resurrection", () => {
    const embrace = metaLeverDirectives("embrace_meta", "belt");
    expect(embrace.scoutingTargetFamily).toBe("belt");
    const counter = metaLeverDirectives("counter_meta", "belt");
    expect(counter.scoutingTargetFamily).toBe("trick");
  });

  it("no commitment yields a neutral directive set — zero shifts everywhere", () => {
    const neutral: MetaLeverDirectives = metaLeverDirectives(undefined, undefined);
    expect(neutral.rosterTargetShift).toBe(0);
    expect(neutral.releaseThresholdShift).toBe(0);
    expect(neutral.scoutingTargetFamily).toBeUndefined();
    expect(neutral.focusFamilyBias).toBeUndefined();
  });
});

describe("gambler commitment window — the flip-flop regression pin", () => {
  /**
   * A committed posture must persist for at least the archetype's lag window.
   * Pre-L5 defect: the gambler posture roll was seeded by the CURRENT week —
   * every fresh commit was an independent coin flip, so a gambler could hold
   * embrace one week and counter the next on the same uninterrupted signal.
   */
  it("a committed gambler posture is not re-rolled while within its commitment window", () => {
    // Behavioral pin: an oyakata whose memory carries a committed posture
    // inside its commitment window reads that SAME posture back from the
    // weekly evaluation — the evaluation never re-rolls inside the window.
    // Pre-L5 the gambler roll was seeded by the current week, so posture
    // flipped week to week on identical evidence.
    const world = createWorldFixture({ year: 2030, week: 104 });
    world.meta.history = [
      { year: 2028, tone: "explosive", familyShares: { push: 0.55, belt: 0.2, speed: 0.15, trick: 0.1 } },
      { year: 2029, tone: "explosive", familyShares: { push: 0.6, belt: 0.15, speed: 0.15, trick: 0.1 } },
    ];
    const oya = createOyakataFixture("oya_A", { archetype: "gambler" });
    oya.memory = {
      observations: [],
      coreDirectives: [],
      lastConsolidationTick: 0,
      metaAdaptation: {
        observedFamily: "push",
        sinceWeek: 100,
        confirmations: 4,
        committedPosture: "counter_meta",
        committedFamily: "push",
        committedUntilWeek: 109,
      },
    } as never;
    world.oyakata.set("oya_A", oya);
    const heya = createHeyaFixture("heya_A", { oyakataId: "oya_A" });
    world.heyas.set("heya_A", heya);

    const { adaptation } = evaluateAdaptation(world, "heya_A");
    // The committed counter-meta posture persists — identical inputs within
    // the window never produce a fresh coin flip.
    expect(adaptation.posture).toBe("counter_meta");

    // And deterministically: repeated evaluation of identical state is identical.
    const again = evaluateAdaptation(world, "heya_A");
    expect(again.adaptation.posture).toBe("counter_meta");
  });

  it("the commitment survives a week advance inside the window — no weekly re-roll", () => {
    const world = createWorldFixture({ year: 2030, week: 108 });
    world.meta.history = [
      { year: 2028, tone: "explosive", familyShares: { push: 0.55, belt: 0.2, speed: 0.15, trick: 0.1 } },
      { year: 2029, tone: "explosive", familyShares: { push: 0.6, belt: 0.15, speed: 0.15, trick: 0.1 } },
    ];
    const oya = createOyakataFixture("oya_A", { archetype: "gambler" });
    oya.memory = {
      observations: [],
      coreDirectives: [],
      lastConsolidationTick: 0,
      metaAdaptation: {
        observedFamily: "push",
        sinceWeek: 100,
        confirmations: 4,
        committedPosture: "counter_meta",
        committedFamily: "push",
        committedUntilWeek: 109,
      },
    } as never;
    world.oyakata.set("oya_A", oya);
    world.heyas.set("heya_A", createHeyaFixture("heya_A", { oyakataId: "oya_A" }));
    // Week 108 vs the commitment starting week 100 — inside the 9-week window.
    // Pre-fix this evaluation re-rolled because the seed included week 108.
    const { adaptation } = evaluateAdaptation(world, "heya_A");
    expect(adaptation.posture).toBe("counter_meta");
  });
});

describe("six-lever measurability — committed posture reaches every channel", () => {
  it("all six canon levers carry non-neutral directives under a committed posture", () => {
    const d = metaLeverDirectives("embrace_meta", "push");
    // Lever 1 — recruitment bias: the pre-existing family bid bias channel
    // (asserted here as the committed family alignment, exact weight pinned
    // by the consumer).
    expect(d.recruitFamilyBias).toBe("push");
    // Lever 2 — roster size.
    expect(d.rosterTargetShift).not.toBe(0);
    // Lever 3 — facility priority.
    expect(d.facilityPriority).toBeTruthy();
    // Lever 4 — foreign posture.
    expect(d.foreignStyleTarget).toBeTruthy();
    // Lever 5 — focus allocation.
    expect(d.focusFamilyBias).toBeTruthy();
    // Lever 6 — release policy + scouting targets.
    expect(d.releaseThresholdShift).not.toBe(0);
    expect(d.scoutingTargetFamily).toBeTruthy();
  });

  it("evaluateAdaptation exists and remains the weekly entry point", () => {
    expect(typeof evaluateAdaptation).toBe("function");
  });
});
