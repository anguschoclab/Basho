/**
 * interimTexture.test.ts — DF6/DF7/DF8 performance-cluster media texture.
 *
 * Sophomore adjustment, unofficial press-corps awards, and the sansho-sweep
 * board — all post_basho reflection texture grounded in real records: the
 * emitter never fabricates a comparison, a performance, or a prize.
 */
import { describe, it, expect } from "vitest";
import { emitInterimTexture } from "@/engine/media/interimTexture";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import {
  createWorldFixture,
  createRikishiFixture,
  createHeyaFixture,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { CareerSnapshot } from "@/engine/types/history";

function snap(bashoId: string, bashoName: string, rank: string, wins: number): CareerSnapshot {
  return {
    bashoId,
    bashoName,
    rank: rank as never,
    rankNumber: 1,
    side: "east",
    wins,
    losses: 15 - wins,
    momentumAtEnd: 0,
  } as never;
}

function worldWith(opts: {
  rikishi: ReturnType<typeof createRikishiFixture>[];
  awardLog?: unknown[];
  year?: number;
  week?: number;
  cyclePhase?: string;
}): WorldState {
  const rikishiMap = new Map(opts.rikishi.map((r) => [r.id, r]));
  return createWorldFixture({
    year: opts.year ?? 2032,
    week: opts.week ?? 20,
    cyclePhase: (opts.cyclePhase ?? "post_basho") as never,
    heyas: new Map([["heya-1", createHeyaFixture("heya-1")]]),
    rikishi: rikishiMap,
    activeRikishiIds: new Set(rikishiMap.keys()) as never,
    history: {
      awardLog: (opts.awardLog ?? []) as never,
      ledger: [],
      records: {},
    } as never,
  } as never);
}

function emitLines(world: WorldState): string[] {
  const builder = createImpactBuilder("test");
  emitInterimTexture(world, builder);
  const impact = builder.build();
  const out: string[] = [];
  for (const ev of impact.events ?? []) {
    const narrative = (ev.data as { narrative?: Array<{ text: string }> })?.narrative ?? [];
    for (const line of narrative) out.push(line.text);
  }
  return out;
}

describe("DF6 — sophomore adjustment media", () => {
  function sophomore(lastWins: number, debutMean: number) {
    return createRikishiFixture("r-soph", {
      heyaId: "heya-1",
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Sophomoriyama",
      joinedHeyaDate: "2030",
      careerHistory: [
        snap("b1", "hatsu", "maegashira", debutMean),
        snap("b2", "haru", "maegashira", debutMean),
        snap("b3", "natsu", "maegashira", debutMean),
        snap("b4", "hatsu", "maegashira", lastWins),
      ],
    } as never);
  }

  it("notes the sophomore slump when the second-year record collapses vs debut-year baseline", () => {
    const world = worldWith({ rikishi: [sophomore(3, 10)], year: 2031 });
    const lines = emitLines(world);
    expect(lines.some((l) => /Sophomoriyama/.test(l) && /second|sophomore/i.test(l))).toBe(true);
  });

  it("notes the sophomore surge when the second-year record jumps", () => {
    const world = worldWith({ rikishi: [sophomore(12, 6)], year: 2031 });
    const lines = emitLines(world);
    expect(lines.some((l) => /Sophomoriyama/.test(l))).toBe(true);
  });

  it("silent when the sophomore year tracks the debut baseline", () => {
    const world = worldWith({ rikishi: [sophomore(10, 10)], year: 2031 });
    const lines = emitLines(world);
    expect(lines.some((l) => /Sophomoriyama/.test(l))).toBe(false);
  });

  it("never fires for veterans — the comparison is meaningless past year two", () => {
    const vet = sophomore(3, 10);
    (vet as { joinedHeyaDate: string }).joinedHeyaDate = "2024";
    const world = worldWith({ rikishi: [vet], year: 2031 });
    const lines = emitLines(world);
    expect(lines.some((l) => /Sophomoriyama/.test(l))).toBe(false);
  });
});

describe("DF7 — unofficial press-corps awards", () => {
  it("honors a double-digit maegashira performance the official prizes passed over", () => {
    const overachiever = createRikishiFixture("r-over", {
      heyaId: "heya-1",
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Overachieveryama",
      careerHistory: [snap("b-last", "natsu", "maegashira", 12)],
    } as never);
    const world = worldWith({
      rikishi: [overachiever],
      awardLog: [
        { bashoName: "natsu", year: 2032, type: "yusho", winnerId: "someone-else" },
        { bashoName: "natsu", year: 2032, type: "kantosho", winnerId: "someone-else2" },
      ],
    });
    const lines = emitLines(world);
    expect(lines.some((l) => /Overachieveryama/.test(l) && /press|corps|writers/i.test(l))).toBe(true);
  });

  it("stays silent when the strong performance already took an official prize", () => {
    const awarded = createRikishiFixture("r-aw", {
      heyaId: "heya-1",
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Awardedyama",
      careerHistory: [snap("b-last", "natsu", "maegashira", 12)],
    } as never);
    const world = worldWith({
      rikishi: [awarded],
      awardLog: [{ bashoName: "natsu", year: 2032, type: "kantosho", winnerId: "r-aw" }],
    });
    const lines = emitLines(world);
    expect(lines.some((l) => /Awardedyama/.test(l) && /press|corps/i.test(l))).toBe(false);
  });
});

describe("DF8 — sansho sweep board", () => {
  it("notes a multi-sansho sweep with the season tally", () => {
    const sweeper = createRikishiFixture("r-sweep", {
      heyaId: "heya-1",
      division: "makuuchi",
      rank: "sekiwake",
      shikona: "Sweeptyama",
      careerHistory: [snap("b-last", "natsu", "sekiwake", 11)],
    } as never);
    const world = worldWith({
      rikishi: [sweeper],
      awardLog: [
        { bashoName: "hatsu", year: 2032, type: "kantosho", winnerId: "r-sweep" },
        { bashoName: "natsu", year: 2032, type: "ginoSho", winnerId: "r-sweep" },
        { bashoName: "natsu", year: 2032, type: "shukunsho", winnerId: "r-sweep" },
      ],
    });
    const lines = emitLines(world);
    const sweepLine = lines.find((l) => /Sweeptyama/.test(l) && /sweep|prizes|both/i.test(l));
    expect(sweepLine).toBeTruthy();
  });

  it("silent when prizes scatter across different winners", () => {
    const world = worldWith({
      rikishi: [
        createRikishiFixture("r-x", {
          heyaId: "heya-1",
          division: "makuuchi",
          rank: "sekiwake",
          careerHistory: [snap("b-last", "natsu", "sekiwake", 11)],
        } as never),
      ],
      awardLog: [
        { bashoName: "natsu", year: 2032, type: "ginoSho", winnerId: "r-x" },
        { bashoName: "natsu", year: 2032, type: "shukunsho", winnerId: "other" },
      ],
    });
    const lines = emitLines(world);
    expect(lines.some((l) => /sweep/i.test(l))).toBe(false);
  });
});
