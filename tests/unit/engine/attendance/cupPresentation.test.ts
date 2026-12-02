import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { generateChampionLines } from "@/engine/narrative/postBashoPress/champion";
import { rngFromSeed } from "@/engine/core/rng";

function champion() {
  return MockFactory.createRikishi("champ1", {
    rank: "ozeki",
    division: "makuuchi",
    shikona: "Testyama",
  });
}

function cupText(lines: { text?: string; narrative?: string }[]): string {
  return lines.map((l) => l.text ?? l.narrative ?? "").join("\n");
}

describe("cup presentation crowd honesty", () => {
  it("never mentions a sellout crowd when no attendance status is supplied", () => {
    const rng = rngFromSeed("test-seed", "press", "cup-neutral");
    const lines = generateChampionLines(champion(), rng, "hatsu", 2026);
    const text = cupText(lines as never);
    expect(text).not.toMatch(/sellout crowd/i);
  });

  it("uses sellout wording only when the final day is a persisted sellout", () => {
    const rng = rngFromSeed("test-seed", "press", "cup-sellout");
    const lines = generateChampionLines(champion(), rng, "hatsu", 2026, {
      finalDayAttendance: { sellout: true, fullHouse: true },
    });
    const text = cupText(lines as never);
    expect(text).toMatch(/sellout|sold-out|packed house/i);
  });

  it("full-house-but-not-sellout wording never claims tickets were sold out", () => {
    const rng = rngFromSeed("test-seed", "press", "cup-fullhouse");
    const lines = generateChampionLines(champion(), rng, "hatsu", 2026, {
      finalDayAttendance: { sellout: false, fullHouse: true },
    });
    const text = cupText(lines as never);
    expect(text).not.toMatch(/sellout|sold out/i);
    expect(text).toMatch(/full house|capacity crowd|roaring crowd/i);
  });

  it("sparse crowd produces crowd-neutral presentation copy", () => {
    const rng = rngFromSeed("test-seed", "press", "cup-sparse");
    const lines = generateChampionLines(champion(), rng, "hatsu", 2026, {
      finalDayAttendance: { sellout: false, fullHouse: false },
    });
    const text = cupText(lines as never);
    expect(text).not.toMatch(/sellout|sold out|full house|packed/i);
  });
});
