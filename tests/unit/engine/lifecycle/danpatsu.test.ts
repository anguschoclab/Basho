/**
 * danpatsu.test.ts — W AB9 retirement-ceremony scheduling + coverage.
 *
 * Real sumo: the danpatsu-shiki (hair-cutting ceremony) is not at retirement
 * — it is scheduled months later, and the scale of coverage tracks the
 * career. Yokozuna/ozeki get multi-line coverage; rank-and-file sekitori
 * one line; the lower-division journeyman gets none unless he was beloved
 * (200+ career wins).
 */
import { describe, it, expect } from "vitest";
import { processAllRetirements } from "@/engine/lifecycle/processRetirements";
import { fireDueDanpatsu, scheduleDanpatsuForRetiree } from "@/engine/lifecycle/danpatsu";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { narrativeCodec } from "@/engine/persistence/codec/segments";
import {
  createWorldFixture,
  createRikishiFixture,
  createHeyaFixture,
  mockCareerSnapshot,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

const sekitoriCareer = [
  mockCareerSnapshot({ division: "makuuchi", rank: "maegashira", wins: 8, losses: 7 }),
];

function retirementWorld(
  rikishiOverrides: Record<string, unknown>,
  worldOverrides: Record<string, unknown> = {}
): { world: WorldState; impact: ReturnType<typeof processAllRetirements>["impact"] } {
  const r = createRikishiFixture("r-ret", {
    heyaId: "heya-1",
    division: "makuuchi",
    rank: "maegashira",
    pendingIntaiReason: "age",
    careerWins: 250,
    careerLosses: 200,
    careerHistory: sekitoriCareer,
    ...rikishiOverrides,
  });
  const world = createWorldFixture({
    year: 2032,
    week: 5,
    rikishi: new Map([["r-ret", r]]),
    heyas: new Map([["heya-1", createHeyaFixture("heya-1", { rikishiIds: ["r-ret"] })]]),
    activeRikishiIds: new Set(["r-ret"]),
    ...worldOverrides,
  } as never);
  world.calendar = { ...world.calendar, currentWeek: 5, month: 3 };
  const { impact } = processAllRetirements(world);
  return { world, impact };
}

function scheduledEntries(impact: { narrativeUpdates?: { pendingDanpatsu?: Record<string, unknown> } }) {
  // Keyed by rikishiId — deep-merge composition makes multi-retirement
  // batches safe where a wholesale array would clobber intra-builder.
  return Object.values(impact.narrativeUpdates?.pendingDanpatsu ?? {}) as {
    rikishiId: string;
    scheduledYear: number;
    scheduledMonth: number;
    prestige: string;
  }[];
}

describe("W AB9 — scheduling eligibility", () => {
  it("a sekitori-career retiree is scheduled", () => {
    const { impact } = retirementWorld({});
    expect(scheduledEntries(impact)).toHaveLength(1);
  });

  it("a lower-division journeyman without distinction is NOT scheduled", () => {
    const { impact } = retirementWorld({
      division: "jonidan",
      rank: "jonidan",
      careerWins: 80,
      careerHistory: [
        mockCareerSnapshot({ division: "jonidan", rank: "jonidan", wins: 4, losses: 3 }),
      ],
    });
    expect(scheduledEntries(impact)).toHaveLength(0);
  });

  it("a 200+ win veteran without sekitori history IS scheduled as popular", () => {
    const { impact } = retirementWorld({
      division: "makushita",
      rank: "makushita",
      careerWins: 210,
      careerHistory: [
        mockCareerSnapshot({ division: "makushita", rank: "makushita", wins: 4, losses: 3 }),
      ],
    });
    const entries = scheduledEntries(impact);
    expect(entries).toHaveLength(1);
    expect(entries[0].prestige).toBe("popular");
  });

  it("prestige classification follows the rank held at retirement", () => {
    const { impact: yoko } = retirementWorld({ rank: "yokozuna" });
    expect(scheduledEntries(yoko)[0].prestige).toBe("yokozuna");
    const { impact: ozeki } = retirementWorld({ rank: "ozeki" });
    expect(scheduledEntries(ozeki)[0].prestige).toBe("ozeki");
    const { impact: maku } = retirementWorld({ rank: "maegashira" });
    expect(scheduledEntries(maku)[0].prestige).toBe("sekitori");
  });

  it("scheduling offset lands 2–6 months out, wrapping years correctly", () => {
    // March retirement (month 3) — offset window is months 5..9 same year.
    const { impact } = retirementWorld({});
    const entry = scheduledEntries(impact)[0];
    const retirementMonthIndex = 2032 * 12 + 3;
    const scheduledIndex = entry.scheduledYear * 12 + entry.scheduledMonth;
    const offset = scheduledIndex - retirementMonthIndex;
    expect(offset).toBeGreaterThanOrEqual(2);
    expect(offset).toBeLessThanOrEqual(6);
  });

  it("a November retirement wraps the scheduled month into the next year", () => {
    // The offset must cross the year boundary
    const r = createRikishiFixture("r-ret2", {
      heyaId: "heya-1",
      division: "makuuchi",
      rank: "maegashira",
      pendingIntaiReason: "age",
      careerWins: 250,
      careerHistory: sekitoriCareer,
    });
    const world = createWorldFixture({
      year: 2032,
      week: 45,
      rikishi: new Map([["r-ret2", r]]),
      heyas: new Map([["heya-1", createHeyaFixture("heya-1", { rikishiIds: ["r-ret2"] })]]),
      activeRikishiIds: new Set(["r-ret2"]),
    } as never);
    world.calendar = { ...world.calendar, currentWeek: 45, month: 11 };
    const { impact: novImpact } = processAllRetirements(world);
    const entry = scheduledEntries(novImpact)[0];
    // Nov + 2..6 months → earliest is month 1 of 2033 — never month 13.
    expect(entry.scheduledMonth).toBeGreaterThanOrEqual(1);
    expect(entry.scheduledMonth).toBeLessThanOrEqual(12);
    if (entry.scheduledMonth <= 5) {
      expect(entry.scheduledYear).toBe(2033);
    }
  });
});

describe("W AB9 — firing", () => {
  function worldWithPending(
    entry: { rikishiId: string; scheduledYear: number; scheduledMonth: number; prestige: string },
    month: number
  ): WorldState {
    const world = createWorldFixture({
      year: 2032,
      week: 20,
      rikishi: new Map(),
      heyas: new Map(),
      narrative: { events: { items: [] }, pendingDanpatsu: { [entry.rikishiId]: entry } } as never,
    } as never);
    world.calendar = { ...world.calendar, currentWeek: 20, month };
    return world;
  }

  const baseEntry = {
    rikishiId: "r-ret",
    personId: "p-ret",
    scheduledYear: 2032,
    scheduledMonth: 6,
    prestige: "sekitori" as const,
  };

  it("fires when the scheduled month arrives — entry removed", () => {
    const world = worldWithPending(baseEntry, 6);
    const impact = fireDueDanpatsu(world);
    const events = impact.events ?? [];
    expect(events.length).toBeGreaterThan(0);
    // Removal proven at apply time — the resolved world no longer carries the key.
    const resolved = resolveImpacts(world, [impact]);
    const remaining = (resolved.narrative.pendingDanpatsu ?? {}) as Record<string, unknown>;
    expect(remaining["r-ret"]).toBeUndefined();
  });

  it("does NOT fire before the scheduled month", () => {
    const world = worldWithPending(baseEntry, 5);
    const impact = fireDueDanpatsu(world);
    expect(impact.events ?? []).toHaveLength(0);
    // Untouched entries survive — nothing is even written for them.
    const resolved = resolveImpacts(world, [impact]);
    const remaining = (resolved.narrative.pendingDanpatsu ?? {}) as Record<string, unknown>;
    expect(remaining["r-ret"]).toBeDefined();
  });

  it("fires late rather than never — a missed month still fires when reached", () => {
    const world = worldWithPending(baseEntry, 8);
    const impact = fireDueDanpatsu(world);
    expect((impact.events ?? []).length).toBeGreaterThan(0);
  });

  it("sekitori prestige — exactly one coverage line", () => {
    const world = worldWithPending(baseEntry, 6);
    const impact = fireDueDanpatsu(world);
    const events = impact.events ?? [];
    const narrative = events[0]?.data?.narrative as { text: string }[];
    expect(narrative).toHaveLength(1);
  });

  it("yokozuna prestige — multi-line coverage", () => {
    const world = worldWithPending({ ...baseEntry, prestige: "yokozuna" }, 6);
    const impact = fireDueDanpatsu(world);
    const events = impact.events ?? [];
    const narrative = events[0]?.data?.narrative as { text: string }[];
    expect(narrative.length).toBeGreaterThan(1);
  });

  it("coverage names the retiree — resolved from the archive", () => {
    const retired = createRikishiFixture("r-ret", {
      shikona: "Retrozuna",
      isRetired: true,
    });
    const world = worldWithPending(baseEntry, 6);
    world.historicalRikishi = new Map([["r-ret", retired]]) as never;
    const impact = fireDueDanpatsu(world);
    const events = impact.events ?? [];
    const narrative = events[0]?.data?.narrative as { text: string }[];
    expect(narrative[0].text).toContain("Retrozuna");
  });
});

describe("W AB9 — codec round-trip", () => {
  it("pendingDanpatsu survives encode/decode intact", () => {
    const src = {
      events: { version: "1.0.0", log: [], dedupe: {} },
      pendingDanpatsu: {
        "r-1": {
          rikishiId: "r-1",
          personId: "p-1",
          scheduledYear: 2033,
          scheduledMonth: 2,
          prestige: "ozeki",
        },
      },
    } as never;
    const decoded = narrativeCodec.decode(narrativeCodec.encode(src, "narrative"), "narrative");
    const entry = (
      decoded as {
        pendingDanpatsu?: Record<
          string,
          { rikishiId: string; scheduledYear: number; scheduledMonth: number; prestige: string }
        >;
      }
    ).pendingDanpatsu?.["r-1"];
    expect(entry?.scheduledYear).toBe(2033);
    expect(entry?.scheduledMonth).toBe(2);
    expect(entry?.prestige).toBe("ozeki");
    expect(entry?.rikishiId).toBe("r-1");
  });
});

describe("W AB9 — segment-channel persistence regression (year-sim crash)", () => {
  it("entries scheduled in separate batches BOTH survive — wholesale-replace semantics", () => {
    // The narrative segment applies by one-level key merge: pendingDanpatsu
    // is wholesale-replaced by every write. A scheduling write that carries
    // only its own key silently destroys earlier entries — the exact defect
    // the year-horizon determinism run exposed. Both writes must carry the
    // full effective record.
    const world = createWorldFixture({ year: 2032 });
    const r1 = createRikishiFixture("r-one", { rank: "ozeki", division: "makuuchi" } as never);
    const r2 = createRikishiFixture("r-two", { rank: "ozeki", division: "makuuchi" } as never);

    const b1 = createImpactBuilder("test");
    scheduleDanpatsuForRetiree(world, r1, b1);
    const after1 = resolveImpacts(world, [b1.build()]);
    expect(Object.keys(after1.narrative?.pendingDanpatsu ?? {})).toContain("r-one");

    const b2 = createImpactBuilder("test");
    scheduleDanpatsuForRetiree(after1, r2, b2);
    const after2 = resolveImpacts(after1, [b2.build()]);
    const keys = Object.keys(after2.narrative?.pendingDanpatsu ?? {});
    expect(keys).toContain("r-one");
    expect(keys).toContain("r-two");
  });

  it("firing removes ONLY the due entries — survivors persist without tombstones", () => {
    // Seed the record directly: one due entry, one future entry.
    const world = createWorldFixture({ year: 2032, week: 10 });
    world.narrative = {
      ...(world.narrative ?? {}),
      pendingDanpatsu: {
        "r-due": { rikishiId: "r-due", scheduledYear: 2030, scheduledMonth: 1, prestige: "ozeki" },
        "r-later": { rikishiId: "r-later", scheduledYear: 2099, scheduledMonth: 1, prestige: "sekitori" },
      },
    } as never;
    const impact = fireDueDanpatsu(world);
    const after = resolveImpacts(world, [impact]);
    const record = after.narrative?.pendingDanpatsu ?? {};
    expect(Object.keys(record)).toEqual(["r-later"]);
    // No undefined tombstones — the crash class itself.
    for (const v of Object.values(record)) expect(v).toBeDefined();
  });
});
