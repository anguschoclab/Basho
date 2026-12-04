import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  daysUntilNextCultureBreakpoint,
  prepareCultureForDate,
} from "@/engine/uranai/datePreparation";
import type { WorldState } from "@/engine/types/world";

function worldWithBirthdayPerson(): WorldState {
  const world = MockFactory.createWorld({ seed: "annual-observances" });
  const rikishi = MockFactory.createRikishi("r1", { heyaId: "h", personId: "p1", shikona: "Observed" });
  world.rikishi.set("r1", rikishi);
  world.heyas.set("h", MockFactory.createHeya("h", { rikishiIds: ["r1"] }));
  world.playerHeyaId = "h";
  world.personIdentities = new Map([
    ["p1", createPersonIdentity({ id: "p1", seed: "s", birthYear: 1990, birthDate: { year: 1990, month: 1, day: 3 }, sex: "male" })],
  ]);
  world.culture = { version: 1, heyas: { h: {} } };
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
    const receipts = once.culture?.heyas.h?.receipts ?? {};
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
    expect(next.culture?.heyas.h?.receipts?.["auto:yakudoshi:p1:2026"]?.kind).toBe("yakudoshi_preparation");
    expect(impact.events?.some((event) => event.data?.observance === "yakudoshi_preparation")).toBe(true);
    expect(impact.events?.find((event) => event.data?.observance === "yakudoshi_preparation")?.data?.summary).toMatch(/advisory folklore/);

    const repeat = prepareCultureForDate(next, newYear);
    expect(repeat.events?.some((event) => event.data?.observance === "yakudoshi_preparation")).not.toBe(true);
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
    expect(once.culture?.heyas.h?.receipts?.["auto:birthday:p1:2026"]?.kind).toBe("birthday");
    expect(impact.events?.filter((event) => event.data?.observance === "birthday") ?? []).toHaveLength(0);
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
    expect(retiredImpact.events?.some((event) => event.data?.observance === "birthday") ?? false).toBe(false);

    const expanded = {
      ...world,
      heyas: new Map(world.heyas),
      rikishi: new Map(world.rikishi),
      personIdentities: new Map(world.personIdentities),
    };
    expanded.heyas.set("h", { ...world.heyas.get("h")!, rikishiIds: ["r1", "r2"] });
    expanded.rikishi.set("r2", MockFactory.createRikishi("r2", { heyaId: "h", personId: "p2", shikona: "Added" }));
    expanded.personIdentities!.set("p2", createPersonIdentity({
      id: "p2",
      seed: "s2",
      birthYear: 1991,
      birthDate: { year: 1991, month: 1, day: 3 },
      sex: "male",
    }));
    const expandedImpact = prepareCultureForDate(expanded, birthday);
    const once = resolveImpacts(expanded, [expandedImpact]);
    expect(once.culture?.heyas.h?.receipts?.["auto:birthday:p1:2026"]?.kind).toBe("birthday");
    expect(once.culture?.heyas.h?.receipts?.["auto:birthday:p2:2026"]?.kind).toBe("birthday");
  });
});
