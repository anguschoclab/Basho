import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { buildPersonGeographyFacts } from "@/engine/bout/narrative/personGeography";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { makeBoutResult, makeBoutWorld } from "@tests/helpers/boutTestHelpers";
import type { BashoName } from "@/engine/types/basho";

function hawaiiPerson(id: string) {
  const person = createPersonIdentity({ id, seed: "geo-test", birthYear: 1994 });
  return {
    ...person,
    birthPlace: {
      country: "United States",
      region: "Hawaii",
      city: "Honolulu",
      latitude: 21.3099,
      longitude: -157.8581,
      timeZoneOffsetMinutes: -600,
      precision: "city" as const,
    },
  };
}

describe("person geography narrative facts", () => {
  it("resolves public city/region/country facts without exposing hidden birth time", () => {
    const rikishi = createRikishiFixture("r-hawaii", {
      shikona: "AkebonoTest",
      origin: "United States",
      nationality: "USA",
      personId: "p-hawaii",
    });
    const world = makeBoutWorld(rikishi, createRikishiFixture("r-japan"), {
      personIdentities: new Map([["p-hawaii", hawaiiPerson("p-hawaii")]]),
    });
    const facts = buildPersonGeographyFacts(world, rikishi, "Tokyo");
    expect(facts.country).toBe("United States");
    expect(facts.region).toBe("Hawaii");
    expect(facts.city).toBe("Honolulu");
    expect(facts.birthplaceLabel).toBe("Honolulu, Hawaii");
    expect(facts.isHawaiian).toBe(true);
    expect(JSON.stringify(facts)).not.toContain("birthTime");
    expect(JSON.stringify(facts)).not.toContain("hour");
  });
});

describe("expandable geography narrative templates", () => {
  it("ships meaningful variety for hometown, shared-origin, birthday, and homeland families", () => {
    const pre = JSON.parse(readFileSync("src/engine/bard/domains/pre_bout.json", "utf8"));
    const post = JSON.parse(readFileSync("src/engine/bard/domains/post_bout.json", "utf8"));
    for (const key of [
      "hometown",
      "hometown_region",
      "shared_origin",
      "birthday_exact",
      "foreign_homeland",
      "hawaii_legacy",
    ]) {
      expect(pre[key]?.length ?? 0, key).toBeGreaterThanOrEqual(7);
    }
    for (const key of [
      "hometown_win",
      "hometown_region_win",
      "shared_origin_win",
      "belated_birthday",
      "foreign_homeland_win",
      "hawaii_win",
    ]) {
      expect(post[key]?.length ?? 0, key).toBeGreaterThanOrEqual(6);
    }
  });

  it("uses canonical Hawaiian birthplace facts in pre-bout homeland commentary", () => {
    const east = createRikishiFixture("r-hawaii", {
      shikona: "AkebonoTest",
      origin: "United States",
      nationality: "USA",
      personId: "p-hawaii",
    });
    const west = createRikishiFixture("r-japan", {
      shikona: "TokyoTest",
      origin: "Tokyo",
      nationality: "Japan",
    });
    const world = makeBoutWorld(east, west, {
      personIdentities: new Map([["p-hawaii", hawaiiPerson("p-hawaii")]]),
    });
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, "hatsu" as BashoName, 1, "geo-narrative-pre", world);
    const lines = (result.pbpLines ?? []).filter((l) => l.tags?.includes("homeland"));
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => l.text.includes("Hawaii") || l.text.includes("Honolulu"))).toBe(true);
    expect(lines.every((l) => !l.text.includes("[MISSING:"))).toBe(true);
  });

  it("uses geography-aware post-bout commentary for a Hawaiian winner", () => {
    const east = createRikishiFixture("r-hawaii", {
      shikona: "MusashimaruTest",
      origin: "United States",
      nationality: "USA",
      personId: "p-hawaii",
    });
    const west = createRikishiFixture("r-japan", {
      shikona: "OsakaTest",
      origin: "Osaka",
      nationality: "Japan",
    });
    const world = makeBoutWorld(east, west, {
      personIdentities: new Map([["p-hawaii", hawaiiPerson("p-hawaii")]]),
    });
    const result = makeBoutResult({
      winner: "east",
      winnerRikishiId: east.id,
      loserRikishiId: west.id,
    });
    generateBoutNarrative(result, east, west, "hatsu" as BashoName, 1, "geo-narrative-post", world);
    const lines = (result.pbpLines ?? []).filter(
      (l) => l.phase === "post_bout" && l.tags?.includes("homeland")
    );
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => l.text.includes("Hawaii") || l.text.includes("Honolulu"))).toBe(true);
  });
});
