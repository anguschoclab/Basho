import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  daysUntilNextCultureBreakpoint,
  prepareCultureForDate,
} from "@/engine/uranai/datePreparation";
import type { WorldState } from "@/engine/types/world";

function worldWithBirthdayPerson(): WorldState {
  const world = MockFactory.createWorld({ seed: "annual-observances" });
  const rikishi = mockRikishi("r1", {
    heyaId: "h",
    personId: "p1",
    shikona: "Observed",
  });
  world.rikishi.set("r1", rikishi);
  world.heyas.set("h", mockHeya("h", { rikishiIds: ["r1"] }));
  world.playerHeyaId = "h";
  world.personIdentities = new Map([
    [
      "p1",
      createPersonIdentity({
        id: "p1",
        seed: "s",
        birthYear: 1990,
        birthDate: { year: 1990, month: 1, day: 3 },
        sex: "male",
      }),
    ],
  ]);
  world.narrative.culture = { version: 1, heyas: { h: {} } };
  return world;
}

describe("annual cultural observances", () => {
  it("makes a birthday a fast-advance breakpoint and records it exactly once", () => {
    const world = worldWithBirthdayPerson();
    expect(daysUntilNextCultureBreakpoint(world, { year: 2026, month: 1, day: 2 })).toBe(1);
    expect(daysUntilNextCultureBreakpoint(world, { year: 2026, month: 1, day: 3 })).toBe(0);

    const birthday = { year: 2026, month: 1, day: 3 };
    const impact = prepareCultureForDate(world, birthday);
    const once = resolveImpacts(world, [impact]);
    const receipts = once.narrative.culture?.heyas.h?.receipts ?? {};
    expect(receipts["auto:birthday:p1:2026"]?.kind).toBe("birthday");
    expect(impact.events?.some((event) => event.data?.observance === "birthday")).toBe(true);

    const repeat = prepareCultureForDate(once, birthday);
    expect(repeat.events ?? []).toHaveLength(0);
    expect(Object.keys(repeat.culturePatches?.get("h")?.receipts ?? {})).toHaveLength(0);
  });

  it("records New-Year yakudoshi preparation as advisory exactly once per person-year", () => {
    const world = worldWithBirthdayPerson();
    const person = world.personIdentities!.get("p1")!;
    person.birthDate = { year: 1985, month: 4, day: 8 };
    const newYear = { year: 2026, month: 1, day: 1 };
    const impact = prepareCultureForDate(world, newYear);
    const next = resolveImpacts(world, [impact]);
    expect(next.narrative.culture?.heyas.h?.receipts?.["auto:yakudoshi:p1:2026"]?.kind).toBe(
      "yakudoshi_preparation"
    );
    expect(impact.events?.some((event) => event.data?.observance === "yakudoshi_preparation")).toBe(
      true
    );
    expect(
      impact.events?.find((event) => event.data?.observance === "yakudoshi_preparation")?.data
        ?.summary
    ).toMatch(/advisory folklore/);

    const repeat = prepareCultureForDate(next, newYear);
    expect(
      repeat.events?.some((event) => event.data?.observance === "yakudoshi_preparation")
    ).not.toBe(true);
  });

  it("records rival-heya observances as receipts without flooding the news log", () => {
    // Stable-internal observances are not public news: rival heyas still
    // observe their own people (parity of the simulation), but only the
    // player heya's observances surface as events. A whole-world Jan-1
    // yakudoshi spike would otherwise flush the capped event log.
    const world = worldWithBirthdayPerson();
    world.playerHeyaId = "player-heya";
    const birthday = { year: 2026, month: 1, day: 3 };
    const impact = prepareCultureForDate(world, birthday);
    const once = resolveImpacts(world, [impact]);
    expect(once.narrative.culture?.heyas.h?.receipts?.["auto:birthday:p1:2026"]?.kind).toBe(
      "birthday"
    );
    expect(
      impact.events?.filter((event) => event.data?.observance === "birthday") ?? []
    ).toHaveLength(0);
  });

  it("observes Feb 29 birthdays on Feb 28 outside leap years", () => {
    const world = worldWithBirthdayPerson();
    world.personIdentities!.get("p1")!.birthDate = { year: 1992, month: 2, day: 29 };
    expect(daysUntilNextCultureBreakpoint(world, { year: 2027, month: 2, day: 27 })).toBe(1);
    const impact = prepareCultureForDate(world, { year: 2027, month: 2, day: 28 });
    expect(impact.events?.some((event) => event.data?.observance === "birthday")).toBe(true);
  });

  it("invalidates cached observance subjects when roster membership or retirement state changes", () => {
    const world = worldWithBirthdayPerson();
    const birthday = { year: 2026, month: 1, day: 3 };
    daysUntilNextCultureBreakpoint(world, { year: 2026, month: 1, day: 2 });

    const retired = {
      ...world,
      rikishi: new Map(world.rikishi),
    };
    retired.rikishi.set("r1", { ...world.rikishi.get("r1")!, isRetired: true });
    const retiredImpact = prepareCultureForDate(retired, birthday);
    expect(
      retiredImpact.events?.some((event) => event.data?.observance === "birthday") ?? false
    ).toBe(false);

    const expanded = {
      ...world,
      heyas: new Map(world.heyas),
      rikishi: new Map(world.rikishi),
      personIdentities: new Map(world.personIdentities),
    };
    expanded.heyas.set("h", { ...world.heyas.get("h")!, rikishiIds: ["r1", "r2"] });
    expanded.rikishi.set(
      "r2",
      mockRikishi("r2", { heyaId: "h", personId: "p2", shikona: "Added" })
    );
    expanded.personIdentities!.set(
      "p2",
      createPersonIdentity({
        id: "p2",
        seed: "s2",
        birthYear: 1991,
        birthDate: { year: 1991, month: 1, day: 3 },
        sex: "male",
      })
    );
    const expandedImpact = prepareCultureForDate(expanded, birthday);
    const once = resolveImpacts(expanded, [expandedImpact]);
    expect(once.narrative.culture?.heyas.h?.receipts?.["auto:birthday:p1:2026"]?.kind).toBe(
      "birthday"
    );
    expect(once.narrative.culture?.heyas.h?.receipts?.["auto:birthday:p2:2026"]?.kind).toBe(
      "birthday"
    );
  });

  it("characterization: birthday receipts fire on exactly the observance dates across full-year sweeps", () => {
    // Strict sweep parity pin for the birthday-index inversion refactor:
    // subjects scattered through the year plus a Feb-29 edge case — every
    // receipt must fire on exactly its observance date (Feb 29 observes on
    // Feb 28 in non-leap years, on Feb 29 in leap years) and nowhere else.
    const world = MockFactory.createWorld({ seed: "sweep-observances" });
    const specs: Array<[string, number, number]> = [
      ["p-jan", 1, 1],
      ["p-mar", 3, 14],
      ["p-jun", 6, 30],
      ["p-leap", 2, 29],
      ["p-nov", 11, 25],
      ["p-dec", 12, 31],
      ["p-feb28", 2, 28],
    ];
    const rikishiIds: string[] = [];
    const persons = new Map();
    for (const [pid, month, day] of specs) {
      const rid = `r-${pid}`;
      rikishiIds.push(rid);
      world.rikishi.set(rid, mockRikishi(rid, { heyaId: "h", personId: pid }));
      persons.set(
        pid,
        createPersonIdentity({
          id: pid,
          seed: "s",
          birthYear: 1992,
          birthDate: { year: 1992, month, day },
          sex: "male",
        })
      );
    }
    world.heyas.set("h", mockHeya("h", { rikishiIds }));
    world.playerHeyaId = "h";
    world.personIdentities = persons;
    world.narrative.culture = { version: 1, heyas: { h: {} } };

    const expected: Record<string, string[]> = {};
    const observed: Record<string, string[]> = {};
    const daysIn = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let current = world;
    for (let month = 1; month <= 12; month += 1) {
      for (let day = 1; day <= daysIn[month - 1]; day += 1) {
        const date = { year: 2026, month, day };
        const impact = prepareCultureForDate(current, date);
        const patch = impact.culturePatches?.get("h");
        const keys = Object.keys(patch?.receipts ?? {}).filter((k) => k.includes(":birthday:"));
        for (const key of keys) {
          const pid = key.split(":")[2];
          (observed[pid] ??= []).push(`${month}-${day}`);
        }
        if (keys.length > 0) current = resolveImpacts(current, [impact]);
      }
    }
    for (const [pid, month, day] of specs) {
      const expectedDay = month === 2 && day === 29 ? 28 : day; // 2026 is not a leap year
      expected[pid] = [`${month}-${expectedDay}`];
    }
    expect(observed).toEqual(expected);

    // Leap-year sweep across February only: Feb 29 observes on the 29th.
    let febObserved: string[] = [];
    const leapWorld = MockFactory.createWorld({ seed: "sweep-leap" });
    leapWorld.rikishi.set(
      "r-leap",
      mockRikishi("r-leap", { heyaId: "h", personId: "p-leap" })
    );
    leapWorld.heyas.set("h", mockHeya("h", { rikishiIds: ["r-leap"] }));
    leapWorld.playerHeyaId = "h";
    leapWorld.personIdentities = new Map([
      [
        "p-leap",
        createPersonIdentity({
          id: "p-leap",
          seed: "s",
          birthYear: 1992,
          birthDate: { year: 1992, month: 2, day: 29 },
          sex: "male",
        }),
      ],
    ]);
    leapWorld.narrative.culture = { version: 1, heyas: { h: {} } };
    let leapCurrent = leapWorld;
    for (let day = 26; day <= 29; day += 1) {
      const impact = prepareCultureForDate(leapCurrent, { year: 2028, month: 2, day });
      const keys = Object.keys(impact.culturePatches?.get("h")?.receipts ?? {}).filter((k) =>
        k.includes(":birthday:")
      );
      febObserved = febObserved.concat(keys.map(() => `2-${day}`));
      if (keys.length > 0) leapCurrent = resolveImpacts(leapCurrent, [impact]);
    }
    expect(febObserved).toEqual(["2-29"]);
  });
});
