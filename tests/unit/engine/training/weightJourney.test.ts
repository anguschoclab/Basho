import { describe, it, expect } from "vitest";
import { applyWeightJourneyTick, shouldEnterWeightJourney } from "@/engine/training/WeightJourney";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";

describe("Weight Journey System (B3)", () => {
  it("shouldEnterWeightJourney returns true when current weight is significantly below target", () => {
    const r = createRikishiFixture("wj-1", {
      stats: { weight: 100 },
      potential: { weightKg: 130 },
    });
    expect(shouldEnterWeightJourney(r)).toBe(true);
  });

  it("shouldEnterWeightJourney returns false when weight is close to target", () => {
    const r = createRikishiFixture("wj-2", {
      stats: { weight: 125 },
      potential: { weightKg: 130 },
    });
    expect(shouldEnterWeightJourney(r)).toBe(false);
  });

  it("shouldEnterWeightJourney returns false when no potential set", () => {
    const r = createRikishiFixture("wj-3", {
      stats: { weight: 100 },
    });
    expect(shouldEnterWeightJourney(r)).toBe(false);
  });

  it("applyWeightJourneyTick increases progressKg when nutrition adequate", () => {
    const r = createRikishiFixture("wj-4", {
      stats: { weight: 100, power: 50, balance: 50 },
      potential: { weightKg: 130 },
      weightJourney: { targetKg: 130, progressKg: 0, stalled: false, phases: ["bulking"] },
      injured: false,
    });
    const heya = createHeyaFixture("heya-1", { funds: 100000 });
    const world = createWorldFixture({ seed: "test-weight-journey" });

    const impact = applyWeightJourneyTick(r, heya, world);
    const updates = assertDefined(
      impact.entities?.rikishiUpdates?.get("wj-4"),
      "expected wj-4 update"
    );
    const journey = assertDefined(updates.weightJourney, "expected wj-4 journey");
    expect(journey.progressKg).toBeGreaterThan(0);
  });

  it("applyWeightJourneyTick stalls when heya funds below threshold", () => {
    const r = createRikishiFixture("wj-5", {
      stats: { weight: 100, power: 50, balance: 50 },
      potential: { weightKg: 130 },
      weightJourney: { targetKg: 130, progressKg: 5, stalled: false, phases: ["bulking"] },
      injured: false,
    });
    const heya = createHeyaFixture("heya-1", { funds: 100 }); // Very low funds
    const world = createWorldFixture({ seed: "test-weight-journey" });

    const impact = applyWeightJourneyTick(r, heya, world);
    const updates = assertDefined(
      impact.entities?.rikishiUpdates?.get("wj-5"),
      "expected wj-5 update"
    );
    const journey = assertDefined(updates.weightJourney, "expected wj-5 journey");
    expect(journey.stalled).toBe(true);
    expect(journey.progressKg).toBe(5); // No increase
  });

  it("applyWeightJourneyTick stalls when injured", () => {
    const r = createRikishiFixture("wj-6", {
      stats: { weight: 100, power: 50, balance: 50 },
      potential: { weightKg: 130 },
      weightJourney: { targetKg: 130, progressKg: 5, stalled: false, phases: ["bulking"] },
      injured: true,
    });
    const heya = createHeyaFixture("heya-1", { funds: 100000 });
    const world = createWorldFixture({ seed: "test-weight-journey" });

    const impact = applyWeightJourneyTick(r, heya, world);
    const updates = assertDefined(
      impact.entities?.rikishiUpdates?.get("wj-6"),
      "expected wj-6 update"
    );
    const journey = assertDefined(updates.weightJourney, "expected wj-6 journey");
    expect(journey.stalled).toBe(true);
  });

  it("applyWeightJourneyTick triggers breakthrough at targetKg — +3 power, +2 balance, weight_milestone event", () => {
    const r = createRikishiFixture("wj-7", {
      stats: { weight: 100, power: 50, balance: 50 },
      potential: { weightKg: 130 },
      weightJourney: { targetKg: 9.5, progressKg: 9, stalled: false, phases: ["bulking"] },
      injured: false,
    });
    const heya = createHeyaFixture("heya-1", { funds: 100000 });
    const world = createWorldFixture({ seed: "test-weight-journey" });

    const impact = applyWeightJourneyTick(r, heya, world);
    const updates = assertDefined(
      impact.entities?.rikishiUpdates?.get("wj-7"),
      "expected wj-7 update"
    );
    const journey = assertDefined(updates.weightJourney, "expected wj-7 journey");
    expect(journey.progressKg).toBeGreaterThanOrEqual(9.5);
    expect(updates.stats?.power).toBe(53); // +3
    expect(updates.stats?.balance).toBe(52); // +2
    // Check for weight_milestone event
    const events = impact.events ?? [];
    const milestoneEvent = assertDefined(
      events.find((e) => e.data?.eventId === "weight_milestone"),
      "expected weight milestone event"
    );
    expect(milestoneEvent.data.eventId).toBe("weight_milestone");
  });

  it("applyWeightJourneyTick does not re-fire the breakthrough once the journey is complete", () => {
    const r = createRikishiFixture("wj-10", {
      stats: { weight: 100, power: 90, balance: 80 },
      potential: { weightKg: 130 },
      weightJourney: {
        targetKg: 9.5,
        progressKg: 12,
        stalled: false,
        phases: ["bulking", "complete"],
      },
      injured: false,
    });
    const heya = createHeyaFixture("heya-1", { funds: 100000 });
    const world = createWorldFixture({ seed: "test-weight-journey" });

    const impact = applyWeightJourneyTick(r, heya, world);
    const updates = impact.entities?.rikishiUpdates?.get("wj-10");
    // A completed journey must not keep stacking the boost or re-log the milestone.
    expect(updates?.stats?.power).toBeUndefined();
    const events = impact.events ?? [];
    expect(events.some((e) => e.data?.eventId === "weight_milestone")).toBe(false);
  });

  it("applyWeightJourneyTick does nothing for rikishi without weightJourney and not eligible", () => {
    const r = createRikishiFixture("wj-8", {
      stats: { weight: 125 },
      potential: { weightKg: 130 },
    });
    const heya = createHeyaFixture("heya-1", { funds: 100000 });
    const world = createWorldFixture({ seed: "test-weight-journey" });

    const impact = applyWeightJourneyTick(r, heya, world);
    const updates = impact.entities?.rikishiUpdates?.get("wj-8");
    expect(updates).toBeUndefined();
  });

  it("applyWeightJourneyTick auto-enters bulking when eligible but no journey started", () => {
    const r = createRikishiFixture("wj-9", {
      stats: { weight: 100, power: 50, balance: 50 },
      potential: { weightKg: 130 },
      injured: false,
    });
    const heya = createHeyaFixture("heya-1", { funds: 100000 });
    const world = createWorldFixture({ seed: "test-weight-journey" });

    const impact = applyWeightJourneyTick(r, heya, world);
    const updates = assertDefined(
      impact.entities?.rikishiUpdates?.get("wj-9"),
      "expected wj-9 update"
    );
    const journey = assertDefined(updates.weightJourney, "expected wj-9 journey");
    expect(journey.targetKg).toBe(130);
    expect(journey.phases).toContain("bulking");
  });
});
