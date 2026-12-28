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
  /**
   * Strong pin shape: the observation must be OLD enough that the lag gate
   * passes (elapsed ≥ gambler lag of 9 weeks) — otherwise evaluation never
   * reaches the commit branch and the test passes vacuously through the
   * preserve path. Observation starts week 92; commitment was taken week
   * 101 with window to week 110 (commit week + 9-week gambler lag).
   */
  function buildCommittedGamblerWorld(week: number) {
    const world = createWorldFixture({ year: 2030, week });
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
        sinceWeek: 92,
        confirmations: 13,
        committedPosture: "counter_meta",
        committedFamily: "push",
        committedUntilWeek: 110,
      },
    } as never;
    world.oyakata.set("oya_A", oya);
    world.heyas.set("heya_A", createHeyaFixture("heya_A", { oyakataId: "oya_A" }));
    return world;
  }

  it("the committed posture holds across EVERY in-window week — the re-roll killer", () => {
    // Weeks 101–109 are all inside the window (week < 110) AND all pass the
    // lag gate (elapsed ≥ 9), so every one of them reaches the commit branch.
    // Pre-fix each week independently re-rolled the gambler coin — across 9
    // weeks a flip was near-certain. Post-fix the committed posture is reused
    // verbatim on every single in-window week.
    for (let week = 101; week <= 109; week++) {
      const world = buildCommittedGamblerWorld(week);
      const { adaptation } = evaluateAdaptation(world, "heya_A");
      expect(adaptation.posture, `week ${week} must hold the commitment`).toBe("counter_meta");
    }
  });

  it("an in-window reuse never extends the window — no ratchet-to-forever", () => {
    const world = buildCommittedGamblerWorld(105);
    const { state } = evaluateAdaptation(world, "heya_A");
    // The window stays at its committed value — reuse must not refresh it,
    // or the commitment would never expire.
    expect(state.committedUntilWeek).toBe(110);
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
