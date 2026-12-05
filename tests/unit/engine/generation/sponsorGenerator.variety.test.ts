import { describe, it, expect } from "vitest";
import { generateInitialSponsorPool, generateSponsor } from "@/engine/generation/SponsorGenerator";
import { rngFromSeed } from "@/engine/core/rng";

describe("sponsor generator variety", () => {
  const pool = generateInitialSponsorPool("variety-test-seed", 1);
  const sponsors = [...pool.sponsors.values()];

  it("produces no duplicate display names — one company, one entry", () => {
    const names = sponsors.map((s) => s.displayName);
    expect(new Set(names).size).toBe(names.length);
  });

  it("spans the real sumo sponsorship ecosystem — local trades, regional corps, national brands", () => {
    const categories = new Set(sponsors.map((s) => s.category));
    expect(categories.has("local_business")).toBe(true);
    expect(categories.has("regional_corporation")).toBe(true);
    expect(categories.has("national_brand")).toBe(true);
    // industry diversity — the ecosystem is not three generic buckets
    expect(new Set(sponsors.map((s) => s.industryTag)).size).toBeGreaterThanOrEqual(6);
  });

  it("includes the real press outlets that define sumo media culture", () => {
    const names = new Set(sponsors.map((s) => s.displayName));
    const realMedia = [
      "Nikkan Sports",
      "Sports Nippon",
      "Tokyo Sports",
      "Daily Sports",
      "Sankei Sports",
      "Sports Hochi",
      "Yomiuri Shimbun",
      "Asahi Shimbun",
      "Nippon TV",
      "TBS",
      "Fuji TV",
      "TV Asahi",
      "TV Tokyo",
    ];
    expect(realMedia.some((n) => names.has(n))).toBe(true);
  });

  it("never includes NHK — a public broadcaster does not buy sponsorships", () => {
    expect(sponsors.some((s) => s.displayName === "NHK")).toBe(false);
  });

  it("keeps name/industry coherent — a chanko-ya is never a finance house", () => {
    for (const s of sponsors) {
      if (/Chanko|Izakaya|Ryokan|Suisan|Shuzo|Natto|Shoyu|Bakery|Meats/.test(s.displayName)) {
        expect(["foods", "hospitality"]).toContain(s.industryTag);
      }
      if (/Bank|Securities|Insurance|Shinkin/.test(s.displayName)) {
        expect(s.industryTag).toBe("finance");
      }
      if (
        /Shimbun|Sports Nippon|Nikkan Sports|Television|Broadcasting|TV|Publishing/.test(
          s.displayName
        )
      ) {
        expect(s.industryTag).toBe("media");
      }
    }
  });

  it("non-corporate categories carry non-corporate naming", () => {
    const alumni = sponsors.filter((s) => s.category === "alumni_association");
    for (const s of alumni) expect(s.displayName).toMatch(/-kai/);
  });

  it("is deterministic for a fixed seed", () => {
    const again = generateInitialSponsorPool("variety-test-seed", 1);
    expect([...again.sponsors.values()].map((s) => s.displayName)).toEqual(
      sponsors.map((s) => s.displayName)
    );
  });

  it("mid-campaign entrants use the same coherent generation", () => {
    const rng = rngFromSeed("entrant-test", "sponsors", "check");
    const entrant = generateSponsor(rng, "T1", 100, new Set());
    expect(entrant.displayName.length).toBeGreaterThan(3);
    expect(entrant.active).toBe(true);
    expect(entrant.tier).toBe("T1");
  });
});
