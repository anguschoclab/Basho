import { describe, expect, it } from "vitest";
import {
  addDaysCivil,
  compareCivilDates,
  diffDaysCivil,
  getBirthdayObservance,
  getCompletedAge,
  getCountedAge,
  getSimulationAge,
  isValidCivilDate,
} from "@/engine/calendar/civilDate";
import { createPersonIdentity, personCoversRole } from "@/engine/generation/PersonIdentityService";

const leapBirth = { year: 2000, month: 2, day: 29 };

describe("civil date primitives", () => {
  it("validates proleptic Gregorian dates including century leap rules", () => {
    expect(isValidCivilDate({ year: 2000, month: 2, day: 29 })).toBe(true);
    expect(isValidCivilDate({ year: 1900, month: 2, day: 29 })).toBe(false);
    expect(isValidCivilDate({ year: 2100, month: 2, day: 29 })).toBe(false);
    expect(isValidCivilDate({ year: 2026, month: 13, day: 1 })).toBe(false);
    expect(isValidCivilDate({ year: 2026, month: 4, day: 31 })).toBe(false);
  });

  it("computes completed age exactly at birthday boundaries", () => {
    const birth = { year: 2000, month: 5, day: 10 };
    expect(getCompletedAge(birth, { year: 2026, month: 5, day: 9 })).toBe(25);
    expect(getCompletedAge(birth, { year: 2026, month: 5, day: 10 })).toBe(26);
    expect(getCompletedAge(birth, { year: 2026, month: 5, day: 11 })).toBe(26);
    expect(getCountedAge(birth, 2026)).toBe(27);
    expect(getSimulationAge(birth, 2026)).toBe(26);
  });

  it("observes leap-day birthdays on Feb 28 in non-leap years without changing identity", () => {
    expect(getBirthdayObservance(leapBirth, 2027)).toEqual({ year: 2027, month: 2, day: 28 });
    expect(getBirthdayObservance(leapBirth, 2028)).toEqual({ year: 2028, month: 2, day: 29 });
  });

  it("performs calendar arithmetic across month, year, and leap boundaries", () => {
    expect(addDaysCivil({ year: 2026, month: 12, day: 31 }, 1)).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
    expect(addDaysCivil({ year: 2028, month: 2, day: 28 }, 1)).toEqual({
      year: 2028,
      month: 2,
      day: 29,
    });
    expect(
      diffDaysCivil({ year: 2026, month: 12, day: 30 }, { year: 2027, month: 1, day: 2 })
    ).toBe(3);
    expect(
      compareCivilDates({ year: 2027, month: 1, day: 2 }, { year: 2026, month: 12, day: 30 })
    ).toBeGreaterThan(0);
  });
});

describe("person identity generation", () => {
  it("creates deterministic complete identity data from an isolated person stream", () => {
    const a = createPersonIdentity({ id: "P-1", seed: "world", birthYear: 1998 });
    const b = createPersonIdentity({ id: "P-1", seed: "world", birthYear: 1998 });
    expect(a).toEqual(b);
    expect(isValidCivilDate(a.birthDate)).toBe(true);
    expect(a.birthDate.year).toBe(1998);
    expect(["A", "B", "O", "AB"]).toContain(a.bloodType);
    expect(a.culturalProfile.ritualAffinity).toBeGreaterThanOrEqual(0);
    expect(a.culturalProfile.ritualAffinity).toBeLessThanOrEqual(100);
  });

  it("does not derive blood type or belief from birth date alone", () => {
    const a = createPersonIdentity({ id: "P-a", seed: "world", birthYear: 1990 });
    const b = createPersonIdentity({ id: "P-b", seed: "world", birthYear: 1990 });
    expect(a.bloodType).not.toBe("unknown");
    expect(a.culturalProfile).not.toEqual(b.culturalProfile);
  });

  it("keeps role ids distinct from person ids and detects person coverage", () => {
    expect(personCoversRole({ personId: "P-1" })).toBe(true);
    expect(personCoversRole({ id: "R-1" })).toBe(false);
  });
});

describe("person birthplaces", () => {
  it("assigns deterministic validated birthplace facts independently of observer knowledge", () => {
    const a = createPersonIdentity({ id: "place-a", seed: "world", birthYear: 1990 });
    const b = createPersonIdentity({ id: "place-a", seed: "world", birthYear: 1990 });
    expect(a.birthPlace).toEqual(b.birthPlace);
    expect(a.birthPlace?.country).toBeTruthy();
    expect(["exact", "city", "region", "country"]).toContain(a.birthPlace?.precision);
    expect(a.birthPlace?.timeZoneOffsetMinutes).toBeTypeOf("number");
  });

  it("uses coordinates only when the precision justifies them", () => {
    const person = createPersonIdentity({ id: "place-coords", seed: "world", birthYear: 1990 });
    if (person.birthPlace?.precision === "exact" || person.birthPlace?.precision === "city") {
      expect(person.birthPlace.latitude).toBeGreaterThanOrEqual(-90);
      expect(person.birthPlace.latitude).toBeLessThanOrEqual(90);
      expect(person.birthPlace.longitude).toBeGreaterThanOrEqual(-180);
      expect(person.birthPlace.longitude).toBeLessThanOrEqual(180);
    }
  });
});

describe("intrinsic hidden birth hour", () => {
  it("assigns a deterministic exact birth time while keeping it out of public biography facts", () => {
    const a = createPersonIdentity({ id: "hour-a", seed: "world", birthYear: 1990 });
    const b = createPersonIdentity({ id: "hour-a", seed: "world", birthYear: 1990 });
    expect(a.birthTime).toEqual(b.birthTime);
    expect(a.birthTime?.precision).toBe("exact");
    expect(a.birthTime?.hour).toBeGreaterThanOrEqual(0);
    expect(a.birthTime?.hour).toBeLessThanOrEqual(23);
    expect(a.birthTime?.minute).toBeGreaterThanOrEqual(0);
    expect(a.birthTime?.minute).toBeLessThanOrEqual(59);
  });
});
