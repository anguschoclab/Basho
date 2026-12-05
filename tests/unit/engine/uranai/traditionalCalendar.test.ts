import { describe, expect, it } from "vitest";
import {
  getTraditionalCalendarInfo,
  solarTermsForYear,
} from "@/engine/calendar/TraditionalCalendarService";
import { calculateSukuyo } from "@/engine/uranai/calculations";

describe("traditional calendar provider", () => {
  it("uses the Japan calendar and exposes lunar leap metadata", () => {
    const info = getTraditionalCalendarInfo({ year: 2027, month: 2, day: 7 });
    expect(info.country).toBe("JP");
    expect(info.timeZone).toBe(9);
    expect(info.lunar.year).toBe(2027);
    expect(info.lunar.month).toBe(1);
    expect(info.lunar.day).toBe(1);
    expect(typeof info.lunar.leap).toBe("boolean");
  });

  it("provides independently known Start of Spring timing for Japan", () => {
    const terms = solarTermsForYear(2027);
    const risshun = terms.find((t) => t.name === "Start of Spring");
    expect(risshun?.date).toBe("2027-02-04");
    expect(risshun?.timeZone).toBe(9);
  });

  it("returns stable equivalent lunar and Sukuyō results across repeated calls and year edges", () => {
    for (let month = 1; month <= 12; month += 1) {
      for (const day of [1, 15, 28]) {
        const date = { year: 2026, month, day };
        expect(getTraditionalCalendarInfo(date)).toEqual(getTraditionalCalendarInfo(date));
        expect(calculateSukuyo(date)).toEqual(calculateSukuyo(date));
      }
    }
    expect(getTraditionalCalendarInfo({ year: 2026, month: 1, day: 1 })).not.toEqual(
      getTraditionalCalendarInfo({ year: 2027, month: 1, day: 1 })
    );
  });

  it("rejects impossible or unsupported dates explicitly", () => {
    expect(() => getTraditionalCalendarInfo({ year: 2026, month: 2, day: 30 })).toThrow();
  });
});
