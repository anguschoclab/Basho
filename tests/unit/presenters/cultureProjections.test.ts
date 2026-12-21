import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { projectStableCulture } from "@/presenters/projections/cultureProjections";
import { calculateRokuyo, horoscopeRankingForDate } from "@/engine/uranai/calculations";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";

describe("projectStableCulture", () => {
  it("projects calendar, policy, schedule, and readings without hidden person internals", () => {
    const rikishi = mockRikishi("r1", {
      heyaId: "h1",
      shikona: "Cultureman",
      personId: "p1",
    });
    const yakuRikishi = mockRikishi("r2", {
      heyaId: "h1",
      shikona: "Yakuman",
      personId: "p2",
    });
    const world = MockFactory.createWorld({
      seed: "culture-projection",
      rikishi: new Map([
        ["r1", rikishi],
        ["r2", yakuRikishi],
      ]),
      activeRikishiIds: new Set(["r1", "r2"]),
    });
    world.calendar = { year: 2026, month: 1, currentDay: 1, currentWeek: 1 };
    world.personIdentities = new Map([
      ["p1", createPersonIdentity({ id: "p1", seed: "s", birthYear: 1999 })],
      [
        "p2",
        createPersonIdentity({
          id: "p2",
          seed: "s",
          birthYear: 1985,
          birthDate: { year: 1985, month: 2, day: 2 },
          birthplaceContext: "active_rikishi",
        }),
      ],
    ]);
    world.narrative.culture = {
      version: 1,
      heyas: {
        h1: {
          ritualPolicy: { observance: "traditional", weeklyBudgetYen: 250_000 },
          scheduledActions: {
            s1: {
              id: "s1",
              heyaId: "h1",
              targetPersonId: "p1",
              eventKind: "omikuji",
              date: { year: 2026, month: 1, day: 4 },
              actionKey: "a",
              status: "scheduled",
            },
          },
          activeEffects: {
            p1: {
              personId: "p1",
              date: { year: 2026, month: 1, day: 1 },
              expiresOn: { year: 2026, month: 1, day: 8 },
              boutEfficiency: 1,
              trainingMultiplier: 1,
              socialResponse: 0,
            },
          },
          readings: {
            r1: {
              actionKey: "r1",
              personId: "p1",
              date: { year: 2026, month: 1, day: 1 },
              kind: "ritual",
              ritual: "omikuji",
              fortune: "kichi",
              sentiment: "auspicious",
              headline: "Omikuji: kichi",
              detail: "Blessing: steady effort attracts help.",
            },
          },
        },
      },
    };

    const dto = projectStableCulture(world, "h1");
    const today = { year: 2026, month: 1, day: 1 };
    expect(dto.rokuyo.kind).toBe(calculateRokuyo(today).kind);
    expect(dto.nextTaianLabel).toMatch(/2026-01-0[2-7]/);
    expect(dto.horoscopeTop[0]).toEqual(expect.objectContaining({ rank: 1 }));
    expect(
      horoscopeRankingForDate(today, world.seed).some((h) => h.sign === dto.horoscopeTop[0].sign)
    ).toBe(true);
    expect(dto.policy).toEqual({ observance: "traditional", weeklyBudgetYen: 250_000 });
    expect(dto.scheduled[0].targetName).toBe("Cultureman");
    expect(dto.activeEffectCount).toBe(1);
    expect(dto.recentReadings[0].headline).toBe("Omikuji: kichi");
    expect(dto.yakudoshiWatch).toEqual([
      expect.objectContaining({ targetName: "Yakuman", phase: "main", countedAge: 42 }),
    ]);
    expect(dto.upcomingObservances.some((row) => row.kind === "hatsumode")).toBe(true);
    expect(dto.upcomingObservances.some((row) => row.kind === "setsubun")).toBe(true);
    expect(
      dto.upcomingObservances.some(
        (row) => row.kind === "yakudoshi_preparation" && row.targetName === "Yakuman"
      )
    ).toBe(true);
    expect(dto.upcomingObservances.every((row) => row.recommendedRitual.length > 0)).toBe(true);
    expect(dto.aishoClimate.objectiveAbilityEffect).toBe(false);
    expect(dto.aishoClimate.summary).toContain("never changes talent");
    expect(JSON.stringify(dto)).not.toContain("omenSensitivity");
    expect(JSON.stringify(dto)).not.toContain("birthTime");
  });
});
