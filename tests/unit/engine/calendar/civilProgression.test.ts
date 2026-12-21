import { describe, expect, it } from "vitest";
import { advanceDaysFast, advanceOneDay } from "@/engine/tick/tickDaily";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import type { CulturalScheduledAction } from "@/engine/types/uranai";

describe("civil calendar progression", () => {
  it("exposes a complete civil date separate from the institutional reporting year", () => {
    const world = MockFactory.createWorld({
      year: 2026,
      calendar: { year: 2027, month: 2, currentDay: 3, currentWeek: 5 },
    });
    expect(getWorldCivilDate(world)).toEqual({ year: 2027, month: 2, day: 3 });
  });

  it("advances December 31 into January 1 without double-incrementing the reporting year", () => {
    const world = MockFactory.createWorld({
      year: 2026,
      cyclePhase: "interim",
      runtime: { daysSinceLastWeeklyTick: 6, interimDaysRemaining: 80 },
      calendar: { year: 2026, month: 12, currentDay: 31, currentWeek: 52 },
    });
    const next = advanceOneDay(world);
    expect(getWorldCivilDate(next)).toEqual({ year: 2027, month: 1, day: 1 });
    expect(next.year).toBe(2027);
  });

  it("batch advance does not mutate the reporting year before the annual boundary phase", () => {
    const world = MockFactory.createWorld({
      year: 2026,
      cyclePhase: "interim",
      runtime: { interimDaysRemaining: 90 },
      calendar: { year: 2026, month: 12, currentDay: 29, currentWeek: 52 },
    });
    const next = advanceDaysFast(world, 1);
    expect(next.year).toBe(2026);
    expect(getWorldCivilDate(next)).toEqual({ year: 2026, month: 12, day: 30 });
  });

  it("fast advance stops at a cultural due date and executes it exactly once", () => {
    const world = MockFactory.createWorld({
      year: 2026,
      cyclePhase: "interim",
      runtime: { interimDaysRemaining: 80 },
      calendar: { year: 2026, month: 1, currentDay: 2, currentWeek: 1 },
    });
    world.heyas.set("h", mockHeya("h", { funds: 1_000_000 }));
    world.personIdentities = new Map([
      ["p", createPersonIdentity({ id: "p", seed: "s", birthYear: 1990 })],
    ]);
    const action: CulturalScheduledAction = {
      id: "a1",
      heyaId: "h",
      targetPersonId: "p",
      eventKind: "omikuji",
      date: { year: 2026, month: 1, day: 5 },
      actionKey: "a1-key",
      status: "scheduled",
    };
    world.narrative.culture = { version: 1, heyas: { h: { scheduledActions: { a1: action } } } };
    const next = advanceDaysFast(world, 8);
    expect(next.narrative.culture?.heyas.h?.scheduledActions?.a1?.status).toBe("completed");
    expect(Object.values(next.narrative.culture?.heyas.h?.payments ?? {})).toHaveLength(1);
  });
});
