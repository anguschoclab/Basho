import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import {
  commitCulturalAction,
  executeScheduledCulturalActions,
  quoteCulturalAction,
} from "@/engine/uranai/culturalActions";

const day = { year: 2026, month: 1, day: 2 };

function worldWithPerson(funds = 5_000_000) {
  const world = MockFactory.createWorld({ seed: "culture-action-test" });
  world.heyas.set("h", mockHeya("h", { funds }));
  world.playerHeyaId = "h";
  world.personIdentities = new Map([
    ["p", createPersonIdentity({ id: "p", seed: "s", birthYear: 1990 })],
  ]);
  world.narrative.culture = {
    version: 1,
    heyas: { h: { ritualPolicy: { observance: "casual", weeklyBudgetYen: 500_000 } } },
  };
  return world;
}

describe("cultural action execution", () => {
  it("charges a consultation exactly once and records payment, receipt, cooldown, and effect atomically", () => {
    const world = worldWithPerson();
    const request = {
      kind: "consultation" as const,
      tradition: "nineStarKi" as const,
      actorHeyaId: "h",
      targetPersonId: "p",
      date: day,
    };
    const quote = quoteCulturalAction(request);
    const { result, impact } = commitCulturalAction(world, request);
    expect(result.status).toBe("applied");
    const next = resolveImpacts(world, [impact]);
    expect(next.heyas.get("h")?.funds).toBe(5_000_000 - quote.costYen);
    const culture = next.narrative.culture?.heyas.h;
    expect(Object.values(culture?.payments ?? {})).toHaveLength(1);
    expect(Object.values(culture?.payments ?? {})[0]?.amountYen).toBe(quote.costYen);
    expect(culture?.receipts?.[quote.actionKey]?.resultBand).toBe("accepted");
    expect(typeof culture?.cooldowns?.[quote.cooldownKey]).toBe("object");
    expect(typeof culture?.activeEffects?.p).toBe("object");
    expect(world.heyas.get("h")?.funds).toBe(5_000_000);
  });

  it("accumulates payments, readings, receipts, and cooldowns across different successful actions", () => {
    // Regression: the impact resolver used to replace (not merge) the nested
    // payments/readings/scheduledActions/cooldowns records, so each new
    // cultural action silently wiped the evidence of every prior one.
    const world = worldWithPerson();
    const first = commitCulturalAction(world, {
      kind: "consultation",
      tradition: "nineStarKi",
      actorHeyaId: "h",
      targetPersonId: "p",
      date: day,
    });
    const once = resolveImpacts(world, [first.impact]);
    const second = commitCulturalAction(once, {
      kind: "consultation",
      tradition: "western",
      actorHeyaId: "h",
      targetPersonId: "p",
      date: day,
    });
    expect(second.result.status).toBe("applied");
    const twice = resolveImpacts(once, [second.impact]);
    const culture = twice.narrative.culture?.heyas.h;
    expect(Object.keys(culture?.payments ?? {})).toHaveLength(2);
    expect(Object.keys(culture?.readings ?? {})).toHaveLength(2);
    expect(Object.keys(culture?.receipts ?? {})).toHaveLength(2);
    expect(Object.keys(culture?.cooldowns ?? {})).toHaveLength(2);
    expect(twice.heyas.get("h")?.funds).toBe(5_000_000 - 60_000);
  });

  it("rejects a same-period semantic retry without rerolling or charging again", () => {
    const world = worldWithPerson();
    const request = {
      kind: "consultation" as const,
      tradition: "nineStarKi" as const,
      actorHeyaId: "h",
      targetPersonId: "p",
      date: day,
    };
    const first = commitCulturalAction(world, request);
    const once = resolveImpacts(world, [first.impact]);
    const second = commitCulturalAction(once, {
      ...request,
      requestId: "different-client-request",
    });
    expect(second.result.status).toBe("rejected");
    expect(second.result.reason).toMatch(/duplicate|already/i);
    const twice = resolveImpacts(once, [second.impact]);
    expect(twice.heyas.get("h")?.funds).toBe(once.heyas.get("h")?.funds);
    expect(Object.values(twice.narrative.culture?.heyas.h?.payments ?? {})).toHaveLength(1);
  });

  it("leaves funds, receipts, and cooldowns untouched when funds are insufficient", () => {
    const world = worldWithPerson(1_000);
    const request = {
      kind: "ritual" as const,
      ritual: "yakubarai" as const,
      actorHeyaId: "h",
      targetPersonId: "p",
      date: day,
    };
    const { result, impact } = commitCulturalAction(world, request);
    expect(result.status).toBe("rejected");
    expect(result.reason).toMatch(/funds/i);
    const next = resolveImpacts(world, [impact]);
    expect(next.heyas.get("h")?.funds).toBe(1_000);
    expect(Object.keys(next.narrative.culture?.heyas.h?.payments ?? {})).toHaveLength(0);
    expect(Object.keys(next.narrative.culture?.heyas.h?.receipts ?? {})).toHaveLength(0);
  });

  it("scheduling is free and execution charges on the due date, not before", () => {
    const world = worldWithPerson();
    const due = { year: 2026, month: 1, day: 5 };
    const request = {
      kind: "scheduled_event" as const,
      eventKind: "omikuji" as const,
      actorHeyaId: "h",
      targetPersonId: "p",
      date: due,
    };
    const scheduled = commitCulturalAction(world, request);
    expect(scheduled.result.status).toBe("applied");
    const planned = resolveImpacts(world, [scheduled.impact]);
    expect(planned.heyas.get("h")?.funds).toBe(5_000_000);
    expect(Object.values(planned.narrative.culture?.heyas.h?.scheduledActions ?? {})).toHaveLength(
      1
    );

    const early = executeScheduledCulturalActions(planned, { year: 2026, month: 1, day: 4 });
    expect(early.impacts).toHaveLength(0);
    const dueRun = executeScheduledCulturalActions(planned, due);
    expect(dueRun.impacts.length).toBeGreaterThan(0);
    const executed = resolveImpacts(planned, dueRun.impacts);
    expect(executed.heyas.get("h")?.funds).toBeLessThan(5_000_000);
    expect(
      Object.values(executed.narrative.culture?.heyas.h?.scheduledActions ?? {})[0]?.status
    ).toBe("completed");
    expect(Object.values(executed.narrative.culture?.heyas.h?.payments ?? {})).toHaveLength(1);
  });

  it("enforces the weekly policy budget as an actual-spend cap", () => {
    const world = worldWithPerson();
    world.narrative.culture!.heyas.h!.ritualPolicy = {
      observance: "traditional",
      weeklyBudgetYen: 20_000,
    };
    const request = {
      kind: "consultation" as const,
      tradition: "western" as const,
      actorHeyaId: "h",
      targetPersonId: "p",
      date: day,
    };
    const { result } = commitCulturalAction(world, request);
    expect(result.status).toBe("rejected");
    expect(result.reason).toMatch(/budget/i);
  });
});
