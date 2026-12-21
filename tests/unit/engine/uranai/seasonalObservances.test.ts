import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { upcomingSeasonalObservances } from "@/engine/uranai/seasonalObservances";
import { solarTermsForYear } from "@/engine/calendar/TraditionalCalendarService";

describe("seasonal observance calendar", () => {
  it("combines national observances, yakudoshi preparation, birthdays, Taian, and stable tradition", () => {
    const rikishi = mockRikishi("r1", {
      heyaId: "h1",
      shikona: "Yakuman",
      personId: "p1",
    });
    const world = MockFactory.createWorld({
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
    const world = MockFactory.createWorld({ seed: "seasonal" });
    const a = upcomingSeasonalObservances(world, "h1", { year: 2026, month: 1, day: 1 }, 45);
    const b = upcomingSeasonalObservances(world, "h1", { year: 2026, month: 1, day: 1 }, 45);
    expect(a).toEqual(b);
    const json = JSON.stringify(a);
    expect(json).not.toContain("birthTime");
    expect(json).not.toContain("ritualAffinity");
  });
});
