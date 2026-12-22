import { mockBoutResult } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { getNarrationLines } from "@/components/basho/boutReplay/boutCanvas/narration";
import type { BoutResult } from "@/engine/types/basho";
import type { UIRikishi } from "@/presenters/rikishi/types";
import { makeUIRikishi } from "@tests/helpers/utils/makeUIRikishi";


describe("getNarrationLines", () => {
  it("returns pbpLines text when pbpLines is populated", () => {
    const east = makeUIRikishi({ id: "r-east", shikona: "Asanoyama" });
    const west = makeUIRikishi({ id: "r-west", shikona: "Terunofuji" });
    const result = mockBoutResult({
      pbpLines: [
        { text: "Opening line", id: "1", phase: "opening" },
        { text: "Finish line", id: "2", phase: "finish" },
      ],
    });

    const lines = getNarrationLines(result, east, west);
    expect(lines).toEqual(["Opening line", "Finish line"]);
  });

  it("returns hardcoded fallback when pbpLines is undefined (fusensho)", () => {
    const east = makeUIRikishi({ id: "r-east", shikona: "Asanoyama" });
    const west = makeUIRikishi({ id: "r-west", shikona: "Terunofuji" });
    const result = mockBoutResult({
      pbpLines: undefined,
      kimarite: "fusensho",
      kimariteName: "Fusensho",
    });

    const lines = getNarrationLines(result, east, west);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => l.includes("Asanoyama"))).toBe(true);
  });

  it("does not reference result.narrative or result.pbp", () => {
    const east = makeUIRikishi({ id: "r-east", shikona: "Asanoyama" });
    const west = makeUIRikishi({ id: "r-west", shikona: "Terunofuji" });
    const result = mockBoutResult({
      pbpLines: [{ text: "Test line", id: "1", phase: "opening" }],
    });

    // These fields should not exist on BoutResult anymore
    expect(result).not.toHaveProperty("narrative");
    expect(result).not.toHaveProperty("pbp");

    const lines = getNarrationLines(result, east, west);
    expect(lines).toEqual(["Test line"]);
  });

  it("filters out pbpLines with empty or short text (length <= 2)", () => {
    const east = makeUIRikishi({ id: "r-east", shikona: "Asanoyama" });
    const west = makeUIRikishi({ id: "r-west", shikona: "Terunofuji" });
    const result = mockBoutResult({
      pbpLines: [
        { text: "Valid line", id: "1", phase: "opening" },
        { text: "", id: "2", phase: "opening" },
        { text: "ab", id: "3", phase: "opening" },
        { text: "Another valid line", id: "4", phase: "finish" },
      ],
    });

    const lines = getNarrationLines(result, east, west);
    expect(lines).toEqual(["Valid line", "Another valid line"]);
  });

  it("returns fallback when pbpLines is an empty array", () => {
    const east = makeUIRikishi({ id: "r-east", shikona: "Asanoyama" });
    const west = makeUIRikishi({ id: "r-west", shikona: "Terunofuji" });
    const result = mockBoutResult({ pbpLines: [] });

    const lines = getNarrationLines(result, east, west);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => l.includes("Asanoyama"))).toBe(true);
  });

  it("returns fallback when pbpLines is undefined (fusensho)", () => {
    const east = makeUIRikishi({ id: "r-east", shikona: "Asanoyama" });
    const west = makeUIRikishi({ id: "r-west", shikona: "Terunofuji" });
    const result = mockBoutResult({
      pbpLines: undefined,
      kimarite: "fusensho",
      kimariteName: "Fusensho",
    });

    const lines = getNarrationLines(result, east, west);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => l.includes("Asanoyama"))).toBe(true);
  });
});
