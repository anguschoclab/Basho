import { describe, expect, it } from "vitest";
import { createRikishiFixture, createWorldFixture, createHeyaFixture } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { upcomingSeasonalObservances } from "@/engine/uranai/seasonalObservances";
import { solarTermsForYear } from "@/engine/calendar/TraditionalCalendarService";
import { assertDefined } from "@tests/helpers/assertions";

describe("seasonal observance calendar", () => {
  it("combines national observances, yakudoshi preparation, birthdays, Taian, and stable tradition", () => {
    const rikishi = createRikishiFixture("r1", {
      heyaId: "h1",
      shikona: "Yakuman",
      personId: "p1",
    });
    const world = createWorldFixture({
      seed: "seasonal",
      rikishi: new Map([["r1", rikishi]]),
      activeRikishiIds: new Set(["r1"]),
    });
    world.calendar = { year: 2026, month: 1, currentDay: 1, currentWeek: 1 };
    world.heyas.set("h1", { ...world.heyas.get("h1")!, id: "h1", name: "Test Stable" });
    world.personIdentities = new Map([
      [
        "p1",
        createPersonIdentity({
          id: "p1",
          seed: "s",
          birthYear: 1985,
          birthDate: { year: 1985, month: 2, day: 2 },
          sex: "male",
        }),
      ],
    ]);

    const rows = upcomingSeasonalObservances(world, "h1", { year: 2026, month: 1, day: 1 }, 270);
    const kinds = rows.map((row) => row.kind);
    expect(kinds).toContain("hatsumode");
    expect(kinds).toContain("setsubun");
    expect(kinds).toContain("yakudoshi_preparation");
    expect(kinds).toContain("birthday");
    expect(kinds).toContain("taian_observance");
    expect(kinds).toContain("shrine_anniversary");

    const risshun = solarTermsForYear(2026).find(
      (term) => term.name === "Li Chun" || term.name === "Risshun" || term.longitude === 315
    )!;
    const setsubun = rows.find((row) => row.kind === "setsubun")!;
    expect(setsubun.date.month).toBe(2);
    expect(setsubun.date.day).toBe(Number(risshun.date.slice(8, 10)) - 1);
    expect(rows.find((row) => row.kind === "yakudoshi_preparation")).toMatchObject({
      targetName: "Yakuman",
      recommendedRitual: "yakubarai",
    });
    expect(rows.find((row) => row.kind === "shrine_anniversary")!.description).toContain(
      "stable tradition"
    );
  });

  it("is deterministic and does not expose hidden beliefs or exact birth time", () => {
    const world = createWorldFixture({ seed: "seasonal" });
    const a = upcomingSeasonalObservances(world, "h1", { year: 2026, month: 1, day: 1 }, 45);
    const b = upcomingSeasonalObservances(world, "h1", { year: 2026, month: 1, day: 1 }, 45);
    expect(a).toEqual(b);
    const json = JSON.stringify(a);
    expect(json).not.toContain("birthTime");
    expect(json).not.toContain("ritualAffinity");
  });
});

describe("D9 breadth observances", () => {
  it("includes ōmisoka, tanabata, and tōji with correct dates and ritual recommendations", () => {
    const world = createWorldFixture({ seed: "seasonal-d9" });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Test Stable" }));
    const rows = upcomingSeasonalObservances(world, "h1", { year: 2026, month: 1, day: 1 }, 400);
    const kinds = rows.map((row) => row.kind);

    expect(kinds).toContain("omisoka");
    expect(kinds).toContain("tanabata");
    expect(kinds).toContain("toji");

    const omisoka = assertDefined(
      rows.find((row) => row.kind === "omisoka"),
      "omisoka observance"
    );
    expect(omisoka.date).toEqual({ year: 2026, month: 12, day: 31 });
    expect(omisoka.recommendedRitual).toBe("oharai");

    const tanabata = assertDefined(
      rows.find((row) => row.kind === "tanabata"),
      "tanabata observance"
    );
    expect(tanabata.date).toEqual({ year: 2026, month: 7, day: 7 });
    expect(tanabata.recommendedRitual).toBe("ema");

    // Tōji is the winter solstice — computed through the same solar-terms
    // machinery as setsubun (longitude 270), never a hardcoded date.
    const toji = assertDefined(
      rows.find((row) => row.kind === "toji"),
      "toji observance"
    );
    const solstice = assertDefined(
      solarTermsForYear(2026).find((term) => term.longitude === 270),
      "winter solstice term"
    );
    const [sy, sm, sd] = solstice.date.slice(0, 10).split("-").map(Number);
    expect(toji.date).toEqual({ year: sy, month: sm, day: sd });
    expect(toji.date.month).toBe(12);
  });

  it("a scheduled tanabata observance executes through the real path with the ema ritual", async () => {
    // Seam test: schedule the observance into culture state, run the real
    // execution pass on the date, and observe the committed reading's ritual
    // — tanabata must map to ema (votive wishes), not the kito default.
    const { executeScheduledCulturalActions } = await import("@/engine/uranai/culturalActions");
    const { resolveImpacts } = await import("@/engine/core/ImpactResolver");
    const world = createWorldFixture({ seed: "seasonal-d9-exec" });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Test Stable", funds: 5_000_000 }));
    const date = { year: 2026, month: 7, day: 7 };
    world.personIdentities = new Map([
      ["p1", createPersonIdentity({ id: "p1", seed: "s", birthYear: 1990 })],
    ]);
    world.narrative.culture = {
      version: 1,
      heyas: {
        h1: {
          ritualPolicy: { observance: "casual", weeklyBudgetYen: 500_000 },
          scheduledActions: {
            "tanabata-test": {
              id: "tanabata-test",
              heyaId: "h1",
              targetPersonId: "p1",
              eventKind: "tanabata",
              date,
              actionKey: "ritual:h1:p1:tanabata-test",
              costYen: 20_000,
              status: "scheduled",
            },
          },
        },
      },
    };

    const { impacts, results } = executeScheduledCulturalActions(world, date);
    expect(results).toHaveLength(1);
    const executed = resolveImpacts(world, impacts);
    const readings = Object.values(executed.narrative.culture?.heyas.h1?.readings ?? {});
    expect(readings).toHaveLength(1);
    expect((readings[0] as { ritual?: string }).ritual).toBe("ema");
  });
});

describe("D9 regional breadth — basho-circuit shrine observances", () => {
  it("includes the Sumiyoshi, Atsuta, and Kushida observances in their pre-basho windows", () => {
    const world = createWorldFixture({ seed: "seasonal-d9-regional" });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Test Stable" }));
    const rows = upcomingSeasonalObservances(world, "h1", { year: 2026, month: 1, day: 1 }, 400);
    const kinds = rows.map((row) => row.kind);

    expect(kinds).toContain("sumiyoshi_pilgrimage");
    expect(kinds).toContain("atsuta_dedication");
    expect(kinds).toContain("kushida_observance");

    // Sumiyoshi Taisha — the documented pre-haru-basho dedication custom
    // (late February, ahead of the mid-March Osaka tournament).
    const sumiyoshi = assertDefined(
      rows.find((row) => row.kind === "sumiyoshi_pilgrimage"),
      "sumiyoshi observance"
    );
    expect(sumiyoshi.date).toEqual({ year: 2026, month: 2, day: 28 });
    expect(sumiyoshi.recommendedRitual).toBe("kito");
    expect(sumiyoshi.description).toContain("Sumiyoshi Taisha");

    // Atsuta Jingū — the documented annual pre-nagoya-basho dedication
    // ceremony (early July, ahead of the mid-July tournament).
    const atsuta = assertDefined(
      rows.find((row) => row.kind === "atsuta_dedication"),
      "atsuta observance"
    );
    expect(atsuta.date).toEqual({ year: 2026, month: 7, day: 5 });
    expect(atsuta.recommendedRitual).toBe("kito");
    expect(atsuta.description).toContain("Atsuta");

    // Kushida Shrine — the Fukuoka power-stone sumo heritage, in the
    // pre-basho weeks of the Kyushu tournament season.
    const kushida = assertDefined(
      rows.find((row) => row.kind === "kushida_observance"),
      "kushida observance"
    );
    expect(kushida.date.month).toBe(11);
    expect(kushida.date.day).toBeLessThanOrEqual(8);
    expect(kushida.recommendedRitual).toBe("kito");
    expect(kushida.description).toContain("Kushida");
  });

  it("regional observances are stable-wide texture — no individual targeting", () => {
    const world = createWorldFixture({ seed: "seasonal-d9-regional-wide" });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Test Stable" }));
    const rows = upcomingSeasonalObservances(world, "h1", { year: 2026, month: 1, day: 1 }, 400);
    for (const kind of ["sumiyoshi_pilgrimage", "atsuta_dedication", "kushida_observance"]) {
      const row = assertDefined(
        rows.find((r) => r.kind === kind),
        `${kind} observance`
      );
      expect(row.targetPersonId).toBeUndefined();
    }
  });

  it("regional observances recur across year boundaries like other annual observances", () => {
    const world = createWorldFixture({ seed: "seasonal-d9-regional-recur" });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Test Stable" }));
    // A lookahead starting in December must still find next year's sumiyoshi
    // observance — the regional circuit is annual, not one-shot.
    const rows = upcomingSeasonalObservances(world, "h1", { year: 2026, month: 12, day: 1 }, 120);
    const sumiyoshi = rows.filter((row) => row.kind === "sumiyoshi_pilgrimage");
    expect(sumiyoshi.length).toBeGreaterThanOrEqual(1);
    expect(sumiyoshi[0].date.year).toBe(2027);
  });
});
