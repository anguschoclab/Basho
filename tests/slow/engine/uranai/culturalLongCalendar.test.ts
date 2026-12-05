import { describe, expect, it } from "vitest";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";

/** Long-calendar cultural proof: fast advancement must not skip birthdays or
 * New-Year yakudoshi preparation, and repeated chunked advancement must not
 * duplicate an observance. Slow tier because worldgen plus a year of engine
 * time is intentionally expensive. */
describe("cultural long-calendar fast advancement", () => {
  it("crosses birthdays and New-Year yakudoshi exactly once over a full year", () => {
    let world = generateInitialWorld("cultural-long-calendar-v1");
    let remaining = 370;
    while (remaining > 0) {
      const step = Math.min(90, remaining);
      world = advanceDaysFast(world, step, { autonomous: true });
      remaining -= step;
    }

    const receipts = Object.values(world.narrative.culture?.heyas ?? {}).flatMap((culture) =>
      Object.keys(culture.receipts ?? {})
    );
    const birthdayReceipts = receipts.filter((key) => key.startsWith("auto:birthday:"));
    const yakudoshiReceipts = receipts.filter((key) => key.startsWith("auto:yakudoshi:"));
    expect(birthdayReceipts.length).toBeGreaterThan(0);
    expect(yakudoshiReceipts.length).toBeGreaterThan(0);
    expect(new Set(receipts).size).toBe(receipts.length);

    const observanceKeys = (world.narrative.events?.log ?? [])
      .map((event) => event.data?.actionKey)
      .filter((key): key is string => typeof key === "string" && key.startsWith("auto:"));
    expect(observanceKeys.length).toBeGreaterThan(0);
    expect(new Set(observanceKeys).size).toBe(observanceKeys.length);
    expect(observanceKeys.some((key) => key.startsWith("auto:birthday:"))).toBe(true);
    expect(observanceKeys.some((key) => key.startsWith("auto:yakudoshi:"))).toBe(true);
  }, 120_000);
});
