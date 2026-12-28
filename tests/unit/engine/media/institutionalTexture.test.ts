/**
 * institutionalTexture.test.ts — DF9–DF13 texture seeds.
 *
 * DF9 trainee departures to other sports; DF10 trophy presentation;
 * DF11 museum exhibitions; DF12 memorial anniversaries; DF13 revenge-visit
 * keiko. Every line is grounded in real state — no fabrication.
 */
import { describe, it, expect } from "vitest";
import { emitTrophyPresentation, emitYearTurnTexture, emitRevengeKeiko } from "@/engine/media/interimTexture";
import { processTraineeDepartures } from "@/engine/recruitment/foreignTrainees";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import {
  createWorldFixture,
  createRikishiFixture,
  createHeyaFixture,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function eventsOf(builder: ReturnType<typeof createImpactBuilder>) {
  return builder.build().events ?? [];
}

function linesOf(builder: ReturnType<typeof createImpactBuilder>): string[] {
  const impact = builder.build();
  const out: string[] = [];
  for (const ev of impact.events ?? []) {
    const narrative = (ev.data as { narrative?: Array<{ text: string }> })?.narrative ?? [];
    for (const line of narrative) out.push(line.text);
  }
  return out;
}

describe("DF9 — trainee departure to other sports", () => {
  function departureWorld(seed: string): WorldState {
    const trainee = createRikishiFixture("trainee-x", {
      heyaId: "heya-1",
      shikona: "Mongolzor",
      nationality: "Mongolia",
      citizenshipStatus: "foreign",
      isTrainee: true,
      traineeSinceYear: 2027,
      isMaezumo: true,
    } as never);
    return createWorldFixture({
      year: 2032,
      week: 50,
      seed,
      heyas: new Map([["heya-1", createHeyaFixture("heya-1", { rikishiIds: ["trainee-x"] })]]),
      rikishi: new Map([["trainee-x", trainee]]),
      activeRikishiIds: new Set(["trainee-x"]) as never,
    } as never);
  }

  it("a departure can leave for another sport (pinned seed dep-seed-49)", () => {
    const world = departureWorld("dep-seed-49");
    const builder = createImpactBuilder("test");
    processTraineeDepartures(world, builder);
    const lines = linesOf(builder);
    expect(lines.some((l) => /wrestling|MMA|judo|football/i.test(l))).toBe(true);
  });

  it("a departure can be a plain exit (pinned seed dep-seed-13)", () => {
    const world = departureWorld("dep-seed-13");
    const builder = createImpactBuilder("test");
    processTraineeDepartures(world, builder);
    const lines = linesOf(builder);
    expect(lines.some((l) => /gave up waiting/.test(l))).toBe(true);
    expect(lines.some((l) => /wrestling|MMA|judo|football/i.test(l))).toBe(false);
  });

});

describe("DF10 — trophy presentation texture", () => {
  function bashoEndWorld(bashoName: string, seed = "trophy-seed"): WorldState {
    const winner = createRikishiFixture("r-win", {
      heyaId: "heya-1",
      division: "makuuchi",
      rank: "ozeki",
      shikona: "Championyama",
    } as never);
    return createWorldFixture({
      year: 2032,
      week: 20,
      seed,
      cyclePhase: "post_basho" as never,
      heyas: new Map([["heya-1", createHeyaFixture("heya-1")]]),
      rikishi: new Map([["r-win", winner]]),
      activeRikishiIds: new Set(["r-win"]) as never,
      history: {
        awardLog: [{ bashoName, year: 2032, type: "yusho", winnerId: "r-win" }],
        ledger: [],
        records: {},
      } as never,
    } as never);
  }

  it("Tokyo basho champions always get the presentation line", () => {
    const world = bashoEndWorld("hatsu");
    const builder = createImpactBuilder("test");
    emitTrophyPresentation(world, builder);
    const lines = linesOf(builder);
    expect(lines.some((l) => /Championyama/.test(l))).toBe(true);
  });

  it("never fabricates a presentation without a yusho winner", () => {
    const world = bashoEndWorld("hatsu");
    (world.history as { awardLog: unknown[] }).awardLog = [];
    const builder = createImpactBuilder("test");
    emitTrophyPresentation(world, builder);
    expect(linesOf(builder).some((l) => /Championyama/.test(l))).toBe(false);
  });
});

describe("DF11 — museum exhibitions + DF12 — memorial anniversaries", () => {
  function yearTurnWorld(opts: {
    retiredPeak?: string;
    retiredYear?: number;
    deceasedDeathYear?: number;
  }): WorldState {
    const historicalRikishi = new Map();
    if (opts.retiredPeak) {
      historicalRikishi.set("ret-1", {
        id: "ret-1",
        shikona: "Legendaryama",
        peakRank: opts.retiredPeak,
        retirementYear: opts.retiredYear ?? 2030,
        isRetired: true,
        isSummary: true,
      });
    }
    if (opts.deceasedDeathYear !== undefined) {
      historicalRikishi.set("dec-1", {
        id: "dec-1",
        shikona: "Fallenyama",
        peakRank: "maegashira",
        retirementYear: opts.deceasedDeathYear,
        isRetired: true,
        isSummary: true,
        deceased: true,
        deathYear: opts.deceasedDeathYear,
      });
    }
    return createWorldFixture({
      year: 2032,
      week: 1,
      heyas: new Map([["heya-1", createHeyaFixture("heya-1")]]),
      rikishi: new Map(),
      activeRikishiIds: new Set() as never,
      historicalRikishi,
    } as never);
  }

  it("a recently-retired yokozuna earns exhibition coverage at the year turn", () => {
    const world = yearTurnWorld({ retiredPeak: "yokozuna", retiredYear: 2030 });
    const builder = createImpactBuilder("test");
    emitYearTurnTexture(world, builder);
    expect(linesOf(builder).some((l) => /Legendaryama/.test(l) && /museum|exhibition/i.test(l))).toBe(true);
  });

  it("obscure retirees get no exhibition fabrication", () => {
    const world = yearTurnWorld({ retiredPeak: "maegashira", retiredYear: 2030 });
    const builder = createImpactBuilder("test");
    emitYearTurnTexture(world, builder);
    expect(linesOf(builder).some((l) => /museum|exhibition/i.test(l))).toBe(false);
  });

  it("memorial lines fire on Buddhist cadence anniversaries (1/3/7/13)", () => {
    for (const gap of [1, 3, 7, 13]) {
      const world = yearTurnWorld({ deceasedDeathYear: 2032 - gap });
      const builder = createImpactBuilder("test");
      emitYearTurnTexture(world, builder);
      expect(linesOf(builder).some((l) => /Fallenyama/.test(l) && /memorial|anniversary|memory/i.test(l))).toBe(true);
    }
  });

  it("off-cadence years stay silent", () => {
    const world = yearTurnWorld({ deceasedDeathYear: 2032 - 5 });
    const builder = createImpactBuilder("test");
    emitYearTurnTexture(world, builder);
    expect(linesOf(builder).some((l) => /Fallenyama/.test(l))).toBe(false);
  });
});

describe("DF13 — revenge-visit keiko", () => {
  it("notes when a visitor's practice pairing is a revenge spot", () => {
    const visitor = createRikishiFixture("r-vis", {
      heyaId: "heya-1",
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Vengefulyama",
      h2h: {
        "r-host": {
          wins: 2,
          losses: 5,
          streak: -3,
          lastMatch: { winnerId: "r-host", kimarite: "yorikiri", bashoId: "b-last", day: 10, year: 2032 },
        },
      },
    } as never);
    const host = createRikishiFixture("r-host", {
      heyaId: "heya-2",
      division: "makuuchi",
      rank: "sekiwake",
      shikona: "Hostile-yama",
    } as never);
    const world = createWorldFixture({
      year: 2032,
      week: 22,
      cyclePhase: "interim" as never,
      heyas: new Map([
        ["heya-1", createHeyaFixture("heya-1")],
        ["heya-2", createHeyaFixture("heya-2")],
      ]),
      rikishi: new Map([
        ["r-vis", visitor],
        ["r-host", host],
      ]),
      activeRikishiIds: new Set(["r-vis", "r-host"]) as never,
      training: {
        heyaStates: new Map(),
        keikoReports: [
          {
            week: 22,
            year: 2032,
            hostHeyaId: "heya-2",
            visitorHeyaId: "heya-1",
            pairings: [{ aId: "r-vis", bId: "r-host", aWins: 2, bWins: 5 }],
          },
        ],
      } as never,
    } as never);
    const builder = createImpactBuilder("test");
    emitRevengeKeiko(world, builder);
    const revengeEvents = eventsOf(builder).filter(
      (ev) => (ev.data as { status?: string })?.status === "revenge_keiko"
    );
    expect(revengeEvents.length).toBe(1);
    const lines = linesOf(builder);
    expect(lines.some((l) => /Vengefulyama/.test(l))).toBe(true);
  });

  it("no revenge framing when the pairing carries no losing streak", () => {
    const visitor = createRikishiFixture("r-vis", {
      heyaId: "heya-1",
      division: "makuuchi",
      rank: "maegashira",
      shikona: "Neutralyama",
      h2h: {},
    } as never);
    const host = createRikishiFixture("r-host", { heyaId: "heya-2", division: "makuuchi", rank: "sekiwake" } as never);
    const world = createWorldFixture({
      year: 2032,
      week: 22,
      cyclePhase: "interim" as never,
      heyas: new Map([["heya-1", createHeyaFixture("heya-1")], ["heya-2", createHeyaFixture("heya-2")]]),
      rikishi: new Map([["r-vis", visitor], ["r-host", host]]),
      activeRikishiIds: new Set(["r-vis", "r-host"]) as never,
      training: {
        heyaStates: new Map(),
        keikoReports: [
          { week: 22, year: 2032, hostHeyaId: "heya-2", visitorHeyaId: "heya-1", pairings: [{ aId: "r-vis", bId: "r-host", aWins: 3, bWins: 3 }] },
        ],
      } as never,
    } as never);
    const builder = createImpactBuilder("test");
    emitRevengeKeiko(world, builder);
    expect(linesOf(builder).some((l) => /Neutralyama/.test(l))).toBe(false);
  });
});

describe("DF15 — where-are-they-now tracking", () => {
  function worldWithRetiree(opts: {
    personId?: string;
    peakDivision?: string;
    retiredAgo?: number;
    oyakataWithPerson?: { personId: string; heyaId: string; isMaster: boolean };
  }): WorldState {
    const historicalRikishi = new Map();
    historicalRikishi.set("ret-1", {
      id: "ret-1",
      shikona: "Goneyama",
      peakRank: "maegashira",
      peakDivision: opts.peakDivision ?? "makuuchi",
      retirementYear: 2032 - (opts.retiredAgo ?? 2),
      personId: opts.personId,
      isRetired: true,
      isSummary: true,
    });
    const oyakata = new Map();
    const heyas = new Map([["heya-1", createHeyaFixture("heya-1")]]);
    if (opts.oyakataWithPerson) {
      oyakata.set("oya-1", {
        id: "oya-1",
        heyaId: opts.oyakataWithPerson.heyaId,
        name: "Elderlyama",
        shikona: "Goneyama",
        personId: opts.oyakataWithPerson.personId,
      });
      if (opts.oyakataWithPerson.isMaster) {
        heyas.set(opts.oyakataWithPerson.heyaId, createHeyaFixture(opts.oyakataWithPerson.heyaId, { oyakataId: "oya-1", name: "Testbeya" }));
      }
    }
    return createWorldFixture({
      year: 2032,
      week: 1,
      heyas,
      oyakata,
      rikishi: new Map(),
      activeRikishiIds: new Set() as never,
      historicalRikishi,
    } as never);
  }

  it("a retiree who now runs a stable gets the stablemaster note", () => {
    const world = worldWithRetiree({
      personId: "person-1",
      oyakataWithPerson: { personId: "person-1", heyaId: "heya-1", isMaster: true },
    });
    const builder = createImpactBuilder("test");
    emitYearTurnTexture(world, builder);
    const lines = linesOf(builder);
    expect(lines.some((l) => /Goneyama/.test(l) && /stablemaster|master|runs|in charge/i.test(l))).toBe(true);
  });

  it("a retiree coaching as an elder gets the coaching note", () => {
    const world = worldWithRetiree({
      personId: "person-1",
      oyakataWithPerson: { personId: "person-1", heyaId: "heya-2", isMaster: false },
    });
    const builder = createImpactBuilder("test");
    emitYearTurnTexture(world, builder);
    const lines = linesOf(builder);
    expect(lines.some((l) => /Goneyama/.test(l) && /coach|elder/i.test(l))).toBe(true);
  });

  it("a retiree with no sumo-world presence gets the departure note", () => {
    const world = worldWithRetiree({ personId: "person-1" });
    const builder = createImpactBuilder("test");
    emitYearTurnTexture(world, builder);
    const lines = linesOf(builder);
    expect(lines.some((l) => /Goneyama/.test(l) && /left|departed|outside/i.test(l))).toBe(true);
  });

  it("obscure lower-division retirees never get a column", () => {
    const world = worldWithRetiree({ personId: "person-1", peakDivision: "makushita" });
    const builder = createImpactBuilder("test");
    emitYearTurnTexture(world, builder);
    expect(linesOf(builder).some((l) => /Goneyama/.test(l))).toBe(false);
  });
});
