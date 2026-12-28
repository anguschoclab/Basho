/**
 * yokozunaBelt.test.ts — W AB12 yokozuna belt renewal + shrine unveiling.
 *
 * Real sumo: before every Tokyo basho the yokozuna's white tsuna is
 * rewoven — the belt-making ceremony is pre-tournament press texture.
 * A yokozuna appearing at the rank for the first time gets the unveiling
 * framing; the incumbent gets renewal. Osaka/Nagoya/Fukuoka basho do not
 * generate the Kokugikan belt coverage.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { emitYokozunaBeltCoverage } from "@/engine/media/yokozunaBelt";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { BardEngine } from "@/engine/bard/BardEngine";
import {
  createWorldFixture,
  createRikishiFixture,
  mockCareerSnapshot,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function beltWorld(
  yokozunaFixtures: Record<string, unknown>[],
  bashoName: string,
  cyclePhase = "pre_basho"
): { world: WorldState; lines: { text: string }[] } {
  const rikishi = new Map();
  const ids: string[] = [];
  yokozunaFixtures.forEach((fx, i) => {
    const r = createRikishiFixture(`r-yoko-${i}`, {
      heyaId: "h1",
      division: "makuuchi",
      rank: "yokozuna",
      shikona: `Yokozuna${i}`,
      ...fx,
    });
    rikishi.set(r.id, r);
    ids.push(r.id);
  });
  const world = createWorldFixture({
    year: 2032,
    week: 4,
    rikishi,
    activeRikishiIds: new Set(ids),
    cyclePhase,
  } as never);
  world.competition = { ...world.competition, bashoName } as never;
  const builder = createImpactBuilder("test");
  emitYokozunaBeltCoverage(world, builder);
  const impact = builder.build();
  const lines: { text: string }[] = [];
  for (const event of impact.events ?? []) {
    const narrative = (event.data as { narrative?: { text: string }[] })?.narrative;
    if (Array.isArray(narrative)) lines.push(...narrative);
  }
  return { world, lines };
}

const incumbentHistory = [
  mockCareerSnapshot({ rank: "yokozuna", division: "makuuchi" }),
];

describe("W AB12 — Tokyo gating", () => {
  beforeAll(async () => {
    await BardEngine.ensureDomains(["media"]);
  });

  it("emits for a Tokyo basho (hatsu) with one line per yokozuna", () => {
    const { lines } = beltWorld([{ careerHistory: incumbentHistory }], "hatsu");
    expect(lines).toHaveLength(1);
  });

  it("silent for Nagoya — the belt coverage is Kokugikan texture", () => {
    const { lines } = beltWorld([{ careerHistory: incumbentHistory }], "nagoya");
    expect(lines).toHaveLength(0);
  });

  it("silent for Osaka (haru) and Kyushu", () => {
    expect(beltWorld([{ careerHistory: incumbentHistory }], "haru").lines).toHaveLength(0);
    expect(beltWorld([{ careerHistory: incumbentHistory }], "kyushu").lines).toHaveLength(0);
  });

  it("Tokyo coverage also fires for natsu and aki", () => {
    expect(beltWorld([{ careerHistory: incumbentHistory }], "natsu").lines).toHaveLength(1);
    expect(beltWorld([{ careerHistory: incumbentHistory }], "aki").lines).toHaveLength(1);
  });

  it("silent outside pre_basho even for a Tokyo basho", () => {
    const { lines } = beltWorld([{ careerHistory: incumbentHistory }], "hatsu", "interim");
    expect(lines).toHaveLength(0);
  });
});

describe("W AB12 — per-yokozuna scaling and variants", () => {
  beforeAll(async () => {
    await BardEngine.ensureDomains(["media"]);
  });

  it("one line per active yokozuna — two-yokozuna fixture emits two", () => {
    const { lines } = beltWorld(
      [{ careerHistory: incumbentHistory }, { careerHistory: incumbentHistory }],
      "hatsu"
    );
    expect(lines).toHaveLength(2);
    const texts = lines.map((l) => l.text);
    expect(texts.some((t) => t.includes("Yokozuna0"))).toBe(true);
    expect(texts.some((t) => t.includes("Yokozuna1"))).toBe(true);
  });

  it("silent when no active yokozuna exists", () => {
    const { lines } = beltWorld([], "hatsu");
    expect(lines).toHaveLength(0);
  });

  it("a maegashira is not a yokozuna — no line", () => {
    const { lines } = beltWorld([{ rank: "maegashira", careerHistory: [] }], "hatsu");
    expect(lines).toHaveLength(0);
  });

  it("incumbent yokozuna gets renewal framing", () => {
    const { lines } = beltWorld([{ careerHistory: incumbentHistory }], "hatsu");
    const text = lines[0].text.toLowerCase();
    expect(text.includes("renew") || text.includes("rewoven") || text.includes("rewoven") || text.includes("fresh")).toBe(true);
  });

  it("first-time yokozuna gets unveiling framing", () => {
    // No prior yokozuna snapshot — his first Tokyo basho at the rank.
    const { lines } = beltWorld([{ careerHistory: [] }], "hatsu");
    const text = lines[0].text.toLowerCase();
    expect(text.includes("unveil") || text.includes("new belt") || text.includes("first")).toBe(true);
  });

  it("never emits missing-token markers", () => {
    const { lines } = beltWorld([{ careerHistory: [] }], "hatsu");
    for (const line of lines) expect(line.text).not.toContain("[MISSING");
  });
});
