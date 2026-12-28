/**
 * seasonTurnPresser.test.ts — W AB14 committee pressers + season pledges.
 *
 * Real sumo: the season turn is when the wrestlers' committee speaks —
 * injury honesty before the basho, quantified resolves from the top
 * ranks, veterans reflecting on limited time, the newly salaried
 * welcomed. Council delegates provide honest attribution when the
 * council exists; the framing degrades to "wrestlers' committee"
 * otherwise.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { emitSeasonTurnPresser } from "@/engine/media/seasonTurnPresser";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { BardEngine } from "@/engine/bard/BardEngine";
import {
  createWorldFixture,
  createRikishiFixture,
  mockCareerSnapshot,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import { rikishiCodec } from "@/engine/persistence/codec/rikishiCodec";

interface FixtureSpec {
  id: string;
  overrides: Record<string, unknown>;
}

function presserWorld(
  specs: FixtureSpec[],
  opts: {
    cyclePhase?: string;
    withCouncil?: boolean;
    assessments?: Record<string, { withdrawalRecommended?: boolean; injuryRisk?: string }>;
  } = {}
): { world: WorldState; lines: { text: string; tags?: string[] }[]; impact: ReturnType<ReturnType<typeof createImpactBuilder>["build"]> } {
  const rikishi = new Map();
  const ids: string[] = [];
  for (const spec of specs) {
    const r = createRikishiFixture(spec.id, {
      heyaId: "h1",
      division: "makuuchi",
      rank: "maegashira",
      birthYear: 2000,
      ...spec.overrides,
    });
    rikishi.set(r.id, r);
    ids.push(r.id);
  }
  const world = createWorldFixture({
    year: 2032,
    week: 20,
    rikishi,
    activeRikishiIds: new Set(ids),
    cyclePhase: opts.cyclePhase ?? "pre_basho",
  } as never);
  world.calendar = { ...world.calendar, currentWeek: 20, month: 5 };
  if (opts.withCouncil) {
    world.economy.rikishiCouncil = {
      kaichoId: ids[0],
      delegates: [
        { rikishiId: ids[0], shikona: "Delegateyama", heyaId: "h1", division: "makuuchi", rank: "maegashira", role: "kaicho" },
      ],
      activePolicies: [],
      pendingMotions: [],
      history: [],
    } as never;
  }
  if (opts.assessments) {
    const map = new Map();
    for (const [rid, a] of Object.entries(opts.assessments)) {
      map.set(rid, {
        rikishiId: rid,
        healthScore: 60,
        injuryRisk: a.injuryRisk ?? "medium",
        recommendedFocus: "normal",
        withdrawalRecommended: a.withdrawalRecommended ?? false,
      });
    }
    world.runtime.preBashoAssessment = {
      assessedAtWeek: 20,
      rikishiAssessments: map,
      overallHealthScore: 60,
      withdrawalsThisAssessment: 0,
    } as never;
  }
  const builder = createImpactBuilder("test");
  emitSeasonTurnPresser(world, builder);
  const impact = builder.build();
  const lines: { text: string; tags?: string[] }[] = [];
  for (const event of impact.events ?? []) {
    const narrative = (event.data as { narrative?: { text: string; tags?: string[] }[] })?.narrative;
    if (Array.isArray(narrative)) lines.push(...narrative);
  }
  return { world, lines, impact };
}

function tagged(lines: { text: string; tags?: string[] }[], tag: string): string[] {
  return lines.filter((l) => l.tags?.includes(tag)).map((l) => l.text);
}

describe("W AB14 — injury transparency", () => {
  beforeAll(async () => {
    await BardEngine.ensureDomains(["media"]);
  });

  it("a withdrawal-recommended sekitori speaks honestly about his status", () => {
    const { lines } = presserWorld(
      [{ id: "r-hurt", overrides: { shikona: "Hurtanoumi" } }],
      { assessments: { "r-hurt": { withdrawalRecommended: true } } }
    );
    const injury = tagged(lines, "injury_transparency");
    expect(injury.length).toBe(1);
    expect(injury[0]).toContain("Hurtanoumi");
  });

  it("a healthy rikishi NEVER emits injury transparency", () => {
    const { lines } = presserWorld(
      [{ id: "r-fit", overrides: {} }],
      { assessments: { "r-fit": { withdrawalRecommended: false, injuryRisk: "low" } } }
    );
    expect(tagged(lines, "injury_transparency")).toHaveLength(0);
  });

  it("no injury line when no assessment exists at all", () => {
    const { lines } = presserWorld([{ id: "r-plain", overrides: {} }]);
    expect(tagged(lines, "injury_transparency")).toHaveLength(0);
  });
});

describe("W AB14 — resolve classes and attribution", () => {
  beforeAll(async () => {
    await BardEngine.ensureDomains(["media"]);
  });

  it("an active yokozuna emits a quantified-resolve line and the pledge is written", () => {
    const { lines, world, impact } = presserWorld([
      { id: "r-yoko", overrides: { rank: "yokozuna", shikona: "Yokozunaoka" } },
    ]);
    const resolve = tagged(lines, "season_resolve");
    expect(resolve.length).toBe(1);
    expect(resolve[0]).toContain("Yokozunaoka");
    // The quantified goal is stateful — the pledge records what he committed to.
    const resolved = resolveImpacts(world, [impact]);
    const pledge = (resolved.rikishi.get("r-yoko") as { pledge?: { goal: string } }).pledge;
    expect(pledge).toBeDefined();
    expect(["yusho", "perfect_score"]).toContain(pledge?.goal);
  });

  it("an ozeki also resolves; a maegashira does not", () => {
    const ozeki = presserWorld([{ id: "r-oz", overrides: { rank: "ozeki" } }]);
    expect(tagged(ozeki.lines, "season_resolve").length).toBe(1);
    const maku = presserWorld([{ id: "r-ma", overrides: { rank: "maegashira" } }]);
    expect(tagged(maku.lines, "season_resolve")).toHaveLength(0);
  });

  it("veteran reflection fires for age-33+ sekitori only", () => {
    const vet = presserWorld([
      { id: "r-vet", overrides: { birthYear: 1998, shikona: "Oldfuji" } }, // 34 in 2032
    ]);
    expect(tagged(vet.lines, "veteran_time").length).toBe(1);
    const young = presserWorld([{ id: "r-young", overrides: { birthYear: 2010 } }]);
    expect(tagged(young.lines, "veteran_time")).toHaveLength(0);
  });

  it("council attribution names a delegate when the council exists", () => {
    const { lines } = presserWorld(
      [{ id: "r-yoko", overrides: { rank: "yokozuna" } }],
      { withCouncil: true }
    );
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => l.text.includes("Delegateyama"))).toBe(true);
  });

  it("council absence degrades to generic committee framing — no fabricated names", () => {
    const { lines } = presserWorld([{ id: "r-yoko", overrides: { rank: "yokozuna" } }]);
    expect(lines.some((l) => l.text.includes("Delegateyama"))).toBe(false);
  });
});

describe("W AB14 — initiation texture", () => {
  beforeAll(async () => {
    await BardEngine.ensureDomains(["media"]);
  });

  it("a newly-salaried rikishi (debut basho == most recent) is welcomed", () => {
    const { lines } = presserWorld([
      {
        id: "r-new",
        overrides: {
          division: "juryo",
          rank: "juryo",
          shikona: "Newkidiyama",
          careerBashoCount: 8,
          sekitoriDebutBashoCount: 8,
        },
      },
    ]);
    const init = tagged(lines, "initiation");
    expect(init.length).toBe(1);
    expect(init[0]).toContain("Newkidiyama");
  });

  it("a second-basho sekitori is no longer initiation texture", () => {
    const { lines } = presserWorld([
      {
        id: "r-second",
        overrides: {
          division: "juryo",
          rank: "juryo",
          careerBashoCount: 9,
          sekitoriDebutBashoCount: 8,
        },
      },
    ]);
    expect(tagged(lines, "initiation")).toHaveLength(0);
  });

  it("a rikishi without debut counters never fabricates initiation", () => {
    const { lines } = presserWorld([
      { id: "r-nocount", overrides: { division: "juryo", rank: "juryo" } },
    ]);
    expect(tagged(lines, "initiation")).toHaveLength(0);
  });
});

describe("W AB14 — window gating and dismissal texture", () => {
  beforeAll(async () => {
    await BardEngine.ensureDomains(["media"]);
  });

  it("fires in post_basho as well as pre_basho; silent in interim", () => {
    const spec = [{ id: "r-yoko", overrides: { rank: "yokozuna" } }];
    expect(presserWorld(spec, { cyclePhase: "post_basho" }).lines.length).toBeGreaterThan(0);
    expect(presserWorld(spec, { cyclePhase: "interim" }).lines).toHaveLength(0);
  });

  it("media dismissal requires the firebrand persona — never from a neutral rikishi", () => {
    const neutral = presserWorld([
      { id: "r-n", overrides: { rank: "yokozuna", pressPersona: "neutral" } },
    ]);
    expect(tagged(neutral.lines, "media_dismissal")).toHaveLength(0);
  });

  it("lines never contain missing-token markers", () => {
    const { lines } = presserWorld(
      [
        { id: "r-yoko", overrides: { rank: "yokozuna", pressPersona: "firebrand" } },
        { id: "r-vet", overrides: { birthYear: 1997 } },
      ],
      { withCouncil: true }
    );
    for (const line of lines) expect(line.text).not.toContain("[MISSING");
  });
});

describe("W AB14 — pledge codec round-trip", () => {
  it("the extended goal union survives encode/decode", () => {
    for (const goal of ["sekitori", "yusho", "perfect_score"] as const) {
      const r = createRikishiFixture("r-codec", {
        pledge: { goal, madeYear: 2032, madeBasho: "natsu" },
      } as never);
      const decoded = rikishiCodec.decode(rikishiCodec.encode(r, "rikishi"), "rikishi") as {
        pledge?: { goal: string };
      };
      expect(decoded.pledge?.goal).toBe(goal);
    }
  });
});
