import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import {
  commitCulturalAction,
  executeScheduledCulturalActions,
} from "@/engine/uranai/culturalActions";
import { buildCulturalReading, drawOmikuji } from "@/engine/uranai/readings";
import {
  calculateRokuyo,
  calculateWesternSign,
  horoscopeRankingForDate,
} from "@/engine/uranai/calculations";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { buildEventSections } from "@/engine/worker/digestProjections";

function fixture() {
  const person = createPersonIdentity({ id: "p-read", seed: "reading", birthYear: 1990 });
  const heya = MockFactory.createHeya("h-read", { funds: 10_000_000 });
  const world = MockFactory.createWorld({
    seed: "reading-world",
    heyas: new Map([["h-read", heya]]),
    personIdentities: new Map([["p-read", person]]),
    culture: {
      version: 1,
      heyas: {
        "h-read": { ritualPolicy: { observance: "traditional", weeklyBudgetYen: 1_000_000 } },
      },
    },
  });
  return { world, person, heya };
}

describe("cultural readings", () => {
  it("adds a real hōigaku direction board and geography-aware basho travel advisory", () => {
    const { world, person, heya } = fixture();
    heya.location = "Tokyo";
    const date = { year: 2026, month: 5, day: 20 };
    const request = {
      kind: "consultation" as const,
      tradition: "nineStarKi" as const,
      actorHeyaId: "h-read",
      targetPersonId: "p-read",
      date,
    };
    const built = buildCulturalReading({ world, request, person, actionKey: "test-hoigaku" });
    expect(built.reading.directional).toBeDefined();
    expect(built.reading.directional?.annualCenter).toBe(1);
    expect(built.reading.directional?.favorableDirections.length).toBeGreaterThanOrEqual(0);
    const osaka = built.reading.directional?.journeys.find((j) => j.destination === "Osaka");
    expect(osaka?.origin).toBe("Tokyo");
    expect(osaka?.direction).toBe("west");
    expect(osaka?.annualVerdict).toBeTruthy();
    expect(osaka?.monthlyVerdict).toBeTruthy();
    expect(built.reading.detail).toContain("Mandatory basho travel is never optional");
    expect(built.reading.detail).toContain("Tokyo → Osaka");
  });

  it("draws deterministic omikuji with both blessed and cautionary outcomes across seeds", () => {
    const date = { year: 2026, month: 1, day: 3 };
    const a = drawOmikuji("seed-a", "person-a", date);
    expect(drawOmikuji("seed-a", "person-a", date)).toEqual(a);
    const outcomes = new Set(
      Array.from({ length: 80 }, (_, i) => drawOmikuji(`seed-${i}`, "person-a", date).fortune)
    );
    expect(outcomes.has("daikichi") || outcomes.has("kichi")).toBe(true);
    expect(outcomes.has("kyo") || outcomes.has("daikyo")).toBe(true);
  });

  it("uses the real daily horoscope rank for western consultations", () => {
    const { world, person } = fixture();
    const date = { year: 2026, month: 3, day: 20 };
    const request = {
      kind: "consultation" as const,
      tradition: "western" as const,
      actorHeyaId: "h-read",
      targetPersonId: "p-read",
      date,
    };
    const built = buildCulturalReading({ world, request, person, actionKey: "test-reading" });
    const sign = calculateWesternSign(person.birthDate);
    const rank = horoscopeRankingForDate(date, world.seed).find((r) => r.sign === sign)?.rank;
    expect(built.reading.westernSign).toBe(sign);
    expect(built.reading.horoscopeRank).toBe(rank);
    expect(built.reading.luckyColor).toBeTruthy();
    expect(built.reading.detail).toContain(`#${rank}`);
  });

  it("uses the validated lunar rokuyō rather than a Gregorian modulo", () => {
    const { world, person } = fixture();
    const date = { year: 2026, month: 1, day: 1 };
    const request = {
      kind: "consultation" as const,
      tradition: "rokuyo" as const,
      actorHeyaId: "h-read",
      targetPersonId: "p-read",
      date,
    };
    const built = buildCulturalReading({ world, request, person, actionKey: "test-rokuyo" });
    const rokuyo = calculateRokuyo(date);
    expect(built.reading.rokuyo).toBe(rokuyo.kind);
    expect(built.reading.detail).toContain(rokuyo.kind);
  });

  it("persists the reading with the paid action and surfaces it in the cultural event", () => {
    const { world } = fixture();
    const date = { year: 2026, month: 1, day: 3 };
    const committed = commitCulturalAction(world, {
      kind: "ritual",
      ritual: "omikuji",
      actorHeyaId: "h-read",
      targetPersonId: "p-read",
      date,
      actor: "player",
    });
    expect(committed.result.status).toBe("applied");
    const next = resolveImpacts(world, [committed.impact]);
    const culture = next.narrative.culture?.heyas["h-read"];
    const reading = Object.values(culture?.readings ?? {})[0];
    expect(reading).toBeDefined();
    expect(reading.fortune).toBeTruthy();
    expect(reading.detail.length).toBeGreaterThan(20);
    const effect = culture?.activeEffects?.["p-read"];
    expect(effect?.trainingMultiplier).toBeGreaterThanOrEqual(0.99);
    expect(effect?.trainingMultiplier).toBeLessThanOrEqual(1.01);
    const event = committed.impact.events?.find((e) => e.type === "CULTURAL_ACTION");
    expect(String(event?.data?.readingHeadline)).toBe(reading.headline);
  });

  it("feeds cultural readings into the weekly digest as narrative-visible events", () => {
    const { world } = fixture();
    const committed = commitCulturalAction(world, {
      kind: "ritual",
      ritual: "omikuji",
      actorHeyaId: "h-read",
      targetPersonId: "p-read",
      date: { year: 2026, month: 1, day: 3 },
      actor: "player",
    });
    const next = resolveImpacts(world, [committed.impact]);
    const event = next.narrative.events?.log.find((e) => e.type === "CULTURAL_ACTION");
    expect(event?.title).toContain("Omikuji");
    expect(event?.summary).toContain("Blessing");
    const culture = buildEventSections(next).find((section) => section.id === "culture");
    expect(culture?.items.some((item) => item.id === event?.id)).toBe(true);
  });

  it("gives the expanded shrine practices distinct honest text and bounded strengths", () => {
    const { world, person } = fixture();
    const rituals = ["ema", "omamori", "hamaya", "goma", "ofuda"] as const;
    const details = new Set<string>();
    for (const ritual of rituals) {
      const built = buildCulturalReading({
        world,
        person,
        actionKey: `ritual-${ritual}`,
        request: {
          kind: "ritual",
          ritual,
          actorHeyaId: "h-read",
          targetPersonId: "p-read",
          date: { year: 2026, month: 1, day: 3 },
        },
      });
      expect(built.reading.ritual).toBe(ritual);
      expect(built.reading.detail).not.toContain("alter eligibility");
      expect(built.inputs[0].strength).toBeGreaterThan(0.4);
      expect(built.inputs[0].strength).toBeLessThanOrEqual(0.75);
      details.add(built.reading.detail);
    }
    expect(details.size).toBe(rituals.length);
  });

  it("executes scheduled seasonal observances through their matching ritual path", () => {
    const { world } = fixture();
    const date = { year: 2026, month: 2, day: 3 };
    const scheduled = commitCulturalAction(world, {
      kind: "scheduled_event",
      eventKind: "setsubun",
      actorHeyaId: "h-read",
      targetPersonId: "p-read",
      date,
      actor: "player",
    });
    expect(scheduled.result.status).toBe("applied");
    const withSchedule = resolveImpacts(world, [scheduled.impact]);
    const executed = executeScheduledCulturalActions(withSchedule, date);
    expect(executed.results[0]?.status).toBe("applied");
    const final = resolveImpacts(withSchedule, executed.impacts);
    const readings = Object.values(final.narrative.culture?.heyas["h-read"]?.readings ?? {});
    expect(
      readings.some(
        (reading) => reading.ritual === "goma" && reading.headline === "Goma fire ritual"
      )
    ).toBe(true);
  });
});
