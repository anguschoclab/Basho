import { describe, expect, it } from "vitest";
import { emitBanzukeDigest } from "@/engine/media/banzukeDigest";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { BanzukeEntry, RankPosition } from "@/engine/types/banzuke";
import type { CareerSnapshot } from "@/engine/types/history";
import type { WorldState } from "@/engine/types/world";

function snap(overrides: Partial<CareerSnapshot>): CareerSnapshot {
  return {
    id: "c1",
    bashoId: "kyushu-2026",
    month: 11,
    bashoName: "kyushu",
    year: 2026,
    isYusho: false,
    isJunYusho: false,
    division: "juryo",
    wins: 10,
    losses: 5,
    absences: 0,
    rank: "juryo",
    rankNumber: 4,
    side: "east",
    specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
    weight: 150,
    momentum: 0,
    ...overrides,
  };
}

const M15W: RankPosition = { rank: "maegashira", rankNumber: 15, side: "west" };

function debutant(id: string, shikona: string, heyaId: string, nationality: string) {
  return createRikishiFixture(id, {
    division: "makuuchi",
    rank: "maegashira",
    shikona,
    heyaId,
    nationality,
    careerBashoCount: 19,
    makuuchiBashoCount: 0,
    makuuchiDebutBashoCount: 20,
    weight: 150,
    careerHistory: [snap({})],
  });
}

function continuing(id: string, shikona: string, heyaId: string, nationality: string) {
  return createRikishiFixture(id, {
    division: "makuuchi",
    rank: "maegashira",
    shikona,
    heyaId,
    nationality,
    careerBashoCount: 30,
    makuuchiBashoCount: 8,
    weight: 150,
    careerHistory: [snap({ division: "makuuchi", rank: "maegashira", rankNumber: 12 })],
  });
}

function run(
  world: WorldState,
  banzuke: Map<string, BanzukeEntry>,
  bashoId = "hatsu-2027"
) {
  const builder = createImpactBuilder("test");
  emitBanzukeDigest(world, [], banzuke, builder, { bashoId });
  return builder.build();
}

function lines(impact: ReturnType<typeof run>): string[] {
  const evts = (impact.events ?? []).filter((e) => e.data?.status === "banzuke_digest");
  if (evts.length === 0) return [];
  return (evts[0].data!.narrative as { text: string }[]).map((l) => l.text);
}

function debutEntry(id: string): [string, BanzukeEntry] {
  return [id, { rikishiId: id, division: "makuuchi", position: M15W }];
}

describe("emitBanzukeDigest — W AB3 nationality milestones", () => {
  it("first-from-nation debutant gets the 1st milestone line", () => {
    const r = debutant("r1", "Newfuji", "h1", "Mongolia");
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const impact = run(world, new Map([debutEntry("r1")]));
    expect(lines(impact).some((t) => /1st/.test(t) && /Mongolia/.test(t) && /Newfuji/.test(t))).toBe(true);
  });

  it("counts active makuuchi rikishi of the same nationality — 2nd", () => {
    const d = debutant("r1", "Newfuji", "h1", "Mongolia");
    const senior = continuing("r2", "Seniorfuji", "h2", "Mongolia");
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", d],
        ["r2", senior],
      ]),
    });
    const banzuke = new Map<string, BanzukeEntry>([
      debutEntry("r1"),
      ["r2", { rikishiId: "r2", division: "makuuchi", position: { rank: "maegashira", rankNumber: 5, side: "east" } }],
    ]);
    const impact = run(world, banzuke);
    expect(lines(impact).some((t) => /2nd/.test(t) && /Mongolia/.test(t))).toBe(true);
  });

  it("counts retired rikishi via peakDivision makuuchi, skips juryo-peaked and nationality-absent", () => {
    const d = debutant("r1", "Newfuji", "h1", "Mongolia");
    const senior = continuing("r2", "Seniorfuji", "h2", "Mongolia");
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", d],
        ["r2", senior],
      ]),
      historicalRikishi: new Map([
        [
          "h_ret1",
          {
            id: "h_ret1",
            shikona: "Oldhorse",
            nationality: "Mongolia",
            peakDivision: "makuuchi",
            isRetired: true,
          } as never,
        ],
        [
          "h_ret2",
          {
            id: "h_ret2",
            shikona: "Juryolifer",
            nationality: "Mongolia",
            peakDivision: "juryo",
            isRetired: true,
          } as never,
        ],
        [
          "h_ret3",
          {
            id: "h_ret3",
            shikona: "Nameless",
            peakDivision: "makuuchi",
            isRetired: true,
          } as never,
        ],
      ]),
    });
    const banzuke = new Map<string, BanzukeEntry>([
      debutEntry("r1"),
      ["r2", { rikishiId: "r2", division: "makuuchi", position: { rank: "maegashira", rankNumber: 5, side: "east" } }],
    ]);
    const impact = run(world, banzuke);
    // countable priors: senior (active) + Oldhorse (retired, makuuchi) = 2 → 3rd.
    // Juryolifer (juryo peak) and Nameless (no nationality) excluded.
    expect(lines(impact).some((t) => /3rd/.test(t) && /Mongolia/.test(t))).toBe(true);
  });

  it("stays silent at 4th and beyond", () => {
    const d = debutant("r1", "Newfuji", "h1", "Mongolia");
    const s2 = continuing("r2", "Senior2", "h2", "Mongolia");
    const s3 = continuing("r3", "Senior3", "h2", "Mongolia");
    const s4 = continuing("r4", "Senior4", "h2", "Mongolia");
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", d],
        ["r2", s2],
        ["r3", s3],
        ["r4", s4],
      ]),
    });
    const banzuke = new Map<string, BanzukeEntry>([
      debutEntry("r1"),
      ["r2", { rikishiId: "r2", division: "makuuchi", position: M15W }],
      ["r3", { rikishiId: "r3", division: "makuuchi", position: M15W }],
      ["r4", { rikishiId: "r4", division: "makuuchi", position: M15W }],
    ]);
    const impact = run(world, banzuke);
    expect(lines(impact).some((t) => /Mongolia/.test(t) && /rikishi from|first from/.test(t))).toBe(false);
  });

  it("excludes the debutant himself from the count", () => {
    // Solo debutant — if self-inclusion leaked in he would read 2nd, not 1st.
    const r = debutant("r1", "Solohorse", "h1", "Georgia");
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]) });
    const impact = run(world, new Map([debutEntry("r1")]));
    expect(lines(impact).some((t) => /1st/.test(t) && /Georgia/.test(t))).toBe(true);
    expect(lines(impact).some((t) => /2nd/.test(t) && /Georgia/.test(t))).toBe(false);
  });
});

describe("emitBanzukeDigest — W AB3 stable-production streak", () => {
  it("increments the streak when the previous basho also produced a debutant, fires line at 2+", () => {
    const heya = createHeyaFixture("h1", {
      makuuchiDebutStreak: { count: 1, lastBashoId: "kyushu-2026" },
    });
    const r = debutant("r1", "Streakfuji", "h1", "Japan");
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      heyas: new Map([["h1", heya]]),
    });
    const impact = run(world, new Map([debutEntry("r1")]), "hatsu-2027");
    const patch = impact.entities?.heyaUpdates?.get("h1") as { makuuchiDebutStreak?: { count: number; lastBashoId: string } } | undefined;
    expect(patch?.makuuchiDebutStreak?.count).toBe(2);
    expect(patch?.makuuchiDebutStreak?.lastBashoId).toBe("hatsu-2027");
    expect(lines(impact).some((t) => /2nd consecutive|two straight|consecutive/i.test(t))).toBe(true);
  });

  it("starts the streak at 1 with no line on a first production", () => {
    const heya = createHeyaFixture("h1", {});
    const r = debutant("r1", "Firstfuji", "h1", "Japan");
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      heyas: new Map([["h1", heya]]),
    });
    const impact = run(world, new Map([debutEntry("r1")]), "hatsu-2027");
    const patch = impact.entities?.heyaUpdates?.get("h1") as { makuuchiDebutStreak?: { count: number } } | undefined;
    expect(patch?.makuuchiDebutStreak?.count).toBe(1);
    expect(lines(impact).some((t) => /consecutive/i.test(t))).toBe(false);
  });

  it("resets the streak when the previous production was two or more basho ago", () => {
    const heya = createHeyaFixture("h1", {
      makuuchiDebutStreak: { count: 3, lastBashoId: "aki-2026" },
    });
    const r = debutant("r1", "Gapfuji", "h1", "Japan");
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      heyas: new Map([["h1", heya]]),
    });
    const impact = run(world, new Map([debutEntry("r1")]), "hatsu-2027");
    const patch = impact.entities?.heyaUpdates?.get("h1") as { makuuchiDebutStreak?: { count: number } } | undefined;
    expect(patch?.makuuchiDebutStreak?.count).toBe(1);
    expect(lines(impact).some((t) => /consecutive/i.test(t))).toBe(false);
  });

  it("clears the streak for a heya with no debutant this publish", () => {
    const heya = createHeyaFixture("h1", {
      makuuchiDebutStreak: { count: 2, lastBashoId: "kyushu-2026" },
    });
    const r = continuing("r1", "Vetfuji", "h1", "Japan");
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      heyas: new Map([["h1", heya]]),
    });
    const banzuke = new Map<string, BanzukeEntry>([
      ["r1", { rikishiId: "r1", division: "makuuchi", position: M15W }],
    ]);
    const impact = run(world, banzuke, "hatsu-2027");
    const patch = impact.entities?.heyaUpdates?.get("h1") as { makuuchiDebutStreak?: unknown } | undefined;
    expect(patch).toBeDefined();
    expect(patch?.makuuchiDebutStreak).toBeUndefined();
    // Apply-time proof: the explicit-undefined write must actually clear the
    // field on the resolved heya — patch-shape assertions alone would pass
    // even if the key were silently dropped during build.
    const resolved = resolveImpacts(world, [impact]);
    expect(resolved.heyas.get("h1")?.makuuchiDebutStreak).toBeUndefined();
  });

  it("year-wrap continuity: kyushu-2026 → hatsu-2027 counts as consecutive", () => {
    const heya = createHeyaFixture("h1", {
      makuuchiDebutStreak: { count: 2, lastBashoId: "kyushu-2026" },
    });
    const r = debutant("r1", "Wrapfuji", "h1", "Japan");
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      heyas: new Map([["h1", heya]]),
    });
    const impact = run(world, new Map([debutEntry("r1")]), "hatsu-2027");
    const patch = impact.entities?.heyaUpdates?.get("h1") as { makuuchiDebutStreak?: { count: number } } | undefined;
    expect(patch?.makuuchiDebutStreak?.count).toBe(3);
  });
});
