import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  prepareCultureForDate,
  daysUntilNextCultureBreakpoint,
} from "@/engine/uranai/datePreparation";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import type { CulturalScheduledAction } from "@/engine/types/uranai";

const date = { year: 2026, month: 1, day: 2 };

function worldWithSchedule(scheduledActions: Record<string, CulturalScheduledAction>) {
  const world = MockFactory.createWorld({ seed: "culture-daily" });
  world.heyas.set("h", mockHeya("h", { funds: 1_000_000 }));
  world.personIdentities = new Map([
    ["p", createPersonIdentity({ id: "p", seed: "s", birthYear: 1990 })],
  ]);
  world.narrative.culture = { version: 1, heyas: { h: { scheduledActions } } };
  return world;
}

describe("culture date preparation", () => {
  it("executes a due scheduled action once and marks it completed", () => {
    const action: CulturalScheduledAction = {
      id: "a1",
      heyaId: "h",
      targetPersonId: "p",
      eventKind: "omikuji",
      date,
      actionKey: "a1-key",
      status: "scheduled",
    };
    const world = worldWithSchedule({ a1: action });
    const first = prepareCultureForDate(world, date);
    const once = resolveImpacts(world, [first]);
    expect(Object.values(once.narrative.culture?.heyas.h?.scheduledActions ?? {})[0]?.status).toBe(
      "completed"
    );
    const second = prepareCultureForDate(once, date);
    const twice = resolveImpacts(once, [second]);
    expect(Object.values(twice.narrative.culture?.heyas.h?.payments ?? {})).toHaveLength(1);
  });

  it("does not execute future or cancelled actions", () => {
    const future: CulturalScheduledAction = {
      id: "future",
      heyaId: "h",
      targetPersonId: "p",
      eventKind: "omikuji",
      date: { year: 2026, month: 1, day: 3 },
      actionKey: "future-key",
      status: "scheduled",
    };
    const cancelled: CulturalScheduledAction = {
      ...future,
      id: "cancelled",
      actionKey: "cancelled-key",
      status: "cancelled",
      date,
    };
    const world = worldWithSchedule({ future, cancelled });
    const impact = prepareCultureForDate(world, date);
    const next = resolveImpacts(world, [impact]);
    expect(next.narrative.culture?.heyas.h?.scheduledActions?.future.status).toBe("scheduled");
    expect(next.narrative.culture?.heyas.h?.scheduledActions?.cancelled.status).toBe("cancelled");
    expect(Object.keys(next.narrative.culture?.heyas.h?.payments ?? {})).toHaveLength(0);
  });

  it("expires active effects by date comparison even if cleanup was delayed", () => {
    const world = worldWithSchedule({});
    world.narrative.culture!.heyas.h!.activeEffects = {
      p: {
        personId: "p",
        date,
        expiresOn: { year: 2026, month: 1, day: 3 },
        boutEfficiency: 1.002,
        trainingMultiplier: 1.004,
        socialResponse: 1,
      },
    };
    const impact = prepareCultureForDate(world, { year: 2026, month: 1, day: 4 });
    const next = resolveImpacts(world, [impact]);
    expect(next.narrative.culture?.heyas.h?.activeEffects?.p).toBeUndefined();
    expect(Object.keys(next.narrative.culture?.heyas.h?.activeEffects ?? {})).not.toContain("p");
    // The expired effect no longer gates advancement; the next breakpoint is
    // the New-Year yakudoshi boundary (2026-01-04 → 2027-01-01 = 362 days).
    expect(daysUntilNextCultureBreakpoint(next, { year: 2026, month: 1, day: 4 })).toBe(362);
  });

  it("reports the number of days to the next scheduled cultural breakpoint", () => {
    const future: CulturalScheduledAction = {
      id: "future",
      heyaId: "h",
      targetPersonId: "p",
      eventKind: "omikuji",
      date: { year: 2026, month: 1, day: 5 },
      actionKey: "future-key",
      status: "scheduled",
    };
    const world = worldWithSchedule({ future });
    expect(daysUntilNextCultureBreakpoint(world, date)).toBe(3);
    expect(daysUntilNextCultureBreakpoint(world, { year: 2026, month: 1, day: 5 })).toBe(0);
  });
});
