/**
 * practiceReports.test.ts — W AB6 keiko (practice) session simulator + media.
 *
 * The simulator is the honest substrate for practice reporting: scorelines
 * are RESOLVED by seeded sim and persisted — media then reports the actual
 * persisted numbers. The honesty invariant test asserts equality between
 * the emitted copy and the persisted record, not mere presence.
 */
import { describe, it, expect } from "vitest";
import {
  practiceWinProb,
  generateIntraHeyaKeiko,
  emitKeikoMedia,
} from "@/engine/training/practiceReports";
import { applyWeeklyDegeiko } from "@/engine/training/DegeikoService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  createWorldFixture,
  createRikishiFixture,
  createHeyaFixture,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

const sekitori = (id: string, heyaId: string, overrides: Record<string, unknown> = {}) =>
  createRikishiFixture(id, {
    heyaId,
    division: "makuuchi",
    rank: "sekiwake",
    stats: { power: 70, speed: 60, technique: 65, balance: 50, stamina: 55, mental: 50, experience: 40, adaptability: 45 },
    ...overrides,
  });

function worldWithSparringPair(): WorldState {
  const a = sekitori("r-a", "heya-1", { shikona: "Alphayama" });
  const b = sekitori("r-b", "heya-1", { shikona: "Betayama" });
  return createWorldFixture({
    year: 2032,
    week: 10,
    cyclePhase: "interim",
    heyas: new Map([["heya-1", createHeyaFixture("heya-1", { name: "Testgawa" })]]),
    rikishi: new Map([
      ["r-a", a],
      ["r-b", b],
    ]),
    training: {
      heyaStates: new Map(),
      sparringPairs: new Map([
        [
          "heya-1",
          {
            heyaId: "heya-1",
            pairs: {
              "r-a|r-b": {
                key: "r-a|r-b",
                aId: "r-a",
                bId: "r-b",
                chemistry: "friction",
                weeksActive: 3,
                establishedWeek: 7,
              },
            },
          } as never,
        ],
      ]),
    } as never,
  } as never);
}

describe("W AB6 — practiceWinProb contract", () => {
  it("equal strength → 0.5", () => {
    expect(practiceWinProb(180, 180)).toBe(0.5);
  });

  it("+200 strength diff clamps to 0.9 ceiling", () => {
    expect(practiceWinProb(380, 180)).toBe(0.9);
  });

  it("−200 strength diff clamps to 0.1 floor", () => {
    expect(practiceWinProb(180, 380)).toBeCloseTo(0.1, 10);
  });

  it("+40 diff → 0.6 linear mid-band", () => {
    expect(practiceWinProb(220, 180)).toBeCloseTo(0.6, 10);
  });
});

describe("W AB6 — intra-heya keiko generation", () => {
  it("a friction pair involving a sekitori produces a persisted report with resolved scoreline", () => {
    const world = worldWithSparringPair();
    const impact = generateIntraHeyaKeiko(world);
    const reports = impact.trainingUpdates?.keikoReports as
      | { pairings: { aId: string; bId: string; aWins: number; bouts: number }[] }[]
      | undefined;
    expect(reports).toBeDefined();
    expect(reports).toHaveLength(1);
    const pairing = reports![0].pairings[0];
    expect(pairing.bouts).toBeGreaterThanOrEqual(5);
    expect(pairing.bouts).toBeLessThanOrEqual(15);
    expect(pairing.aWins).toBeGreaterThanOrEqual(0);
    expect(pairing.aWins).toBeLessThanOrEqual(pairing.bouts);
  });

  it("determinism: identical worlds produce identical series", () => {
    const w1 = worldWithSparringPair();
    const w2 = worldWithSparringPair();
    const r1 = generateIntraHeyaKeiko(w1).trainingUpdates?.keikoReports;
    const r2 = generateIntraHeyaKeiko(w2).trainingUpdates?.keikoReports;
    expect(JSON.stringify(r1)).toBe(JSON.stringify(r2));
  });

  it("rut-chemistry pairs produce NO report — the heat gate is real", () => {
    const world = worldWithSparringPair();
    const state = world.training!.sparringPairs!.get("heya-1")!;
    state.pairs["r-a|r-b"].chemistry = "rut";
    const impact = generateIntraHeyaKeiko(world);
    const reports = impact.trainingUpdates?.keikoReports as unknown[] | undefined;
    expect(reports ?? []).toHaveLength(0);
  });

  it("pairs of lower-division nobodies produce NO report — sekitori involvement required", () => {
    const world = worldWithSparringPair();
    for (const r of world.rikishi.values()) {
      r.division = "jonokuchi";
      r.rank = "jonokuchi";
    }
    const impact = generateIntraHeyaKeiko(world);
    const reports = impact.trainingUpdates?.keikoReports as unknown[] | undefined;
    expect(reports ?? []).toHaveLength(0);
  });

  it("ring buffer caps at 40 sessions — oldest drop off", () => {
    const world = worldWithSparringPair();
    const existing = Array.from({ length: 40 }, (_, i) => ({
      week: i + 1,
      year: 2031,
      hostHeyaId: "heya-1",
      visitorHeyaId: null,
      pairings: [],
    }));
    world.training = { ...world.training, keikoReports: existing } as never;
    const impact = generateIntraHeyaKeiko(world);
    const reports = impact.trainingUpdates?.keikoReports as { week: number; pairings: unknown[] }[];
    expect(reports).toHaveLength(40);
    // The new report displaced the oldest entry.
    expect(reports.some((r) => r.week === 1)).toBe(false);
    expect(reports.some((r) => r.week === 10 && r.pairings.length > 0)).toBe(true);
  });
});

describe("W AB6 — degeiko session integration", () => {
  it("a completed degeiko session persists a visitor-tagged report", () => {
    const visitor = createRikishiFixture("r-vis", {
      heyaId: "heya-vis",
      division: "juryo",
      stats: { power: 60, speed: 60, technique: 60, balance: 50, stamina: 50, mental: 50, experience: 10, adaptability: 40 },
    });
    const host = sekitori("r-host", "heya-host", { shikona: "Hostyama" });
    const world = createWorldFixture({
      year: 2032,
      week: 10,
      cyclePhase: "interim",
      heyas: new Map([
        ["heya-vis", createHeyaFixture("heya-vis", { rikishiIds: ["r-vis"] })],
        ["heya-host", createHeyaFixture("heya-host", { rikishiIds: ["r-host"] })],
      ]),
      rikishi: new Map([
        ["r-vis", visitor],
        ["r-host", host],
      ]),
      training: {
        heyaStates: new Map([
          [
            "heya-vis",
            {
              pendingDegeiko: { targetHeyaId: "heya-host", rikishiIds: ["r-vis"] },
            } as never,
          ],
        ]),
        sparringPairs: new Map(),
      } as never,
    } as never);
    const impact = applyWeeklyDegeiko(world);
    const reports = impact.trainingUpdates?.keikoReports as
      | { hostHeyaId: string; visitorHeyaId: string | null; pairings: unknown[] }[]
      | undefined;
    expect(reports).toBeDefined();
    const degeikoReport = reports!.find((r) => r.visitorHeyaId === "heya-vis");
    expect(degeikoReport).toBeDefined();
    expect(degeikoReport!.hostHeyaId).toBe("heya-host");
    expect(degeikoReport!.pairings.length).toBeGreaterThan(0);
  });
});

describe("W AB6 — keiko media emitter", () => {
  function worldWithResolvedReport(cyclePhase: string): WorldState {
    const world = worldWithSparringPair();
    const generated = generateIntraHeyaKeiko(world);
    const resolved = resolveImpacts(world, [generated]);
    resolved.cyclePhase = cyclePhase as never;
    return resolved;
  }

  it("interim week — emits exactly one keiko note reporting the persisted scoreline verbatim", () => {
    const world = worldWithResolvedReport("interim");
    const impact = emitKeikoMedia(world);
    const events = impact.events ?? [];
    expect(events).toHaveLength(1);
    const report = (world.training!.keikoReports as { pairings: { aWins: number; bouts: number }[] }[])[0];
    const pairing = report.pairings[0];
    const narrative = events[0].data?.narrative as { text: string }[];
    // HONESTY INVARIANT: the printed scoreline IS the persisted scoreline.
    expect(narrative[0].text).toContain(`${pairing.aWins}-${pairing.bouts - pairing.aWins}`);
  });

  it("active_basho week — no emission (practice coverage is an inter-basho texture)", () => {
    const world = worldWithResolvedReport("active_basho");
    const impact = emitKeikoMedia(world);
    expect(impact.events ?? []).toHaveLength(0);
  });

  it("no elite involvement — no media (keiko notes follow the stars)", () => {
    const world = worldWithSparringPair();
    for (const r of world.rikishi.values()) {
      r.division = "juryo";
      r.rank = "juryo";
    }
    const generated = generateIntraHeyaKeiko(world);
    const resolved = resolveImpacts(world, [generated]);
    const impact = emitKeikoMedia(resolved);
    expect(impact.events ?? []).toHaveLength(0);
  });

  it("a dominant scoreline (≥75%) selects the dominant copy variant", () => {
    // Seed the persisted report directly — the emitter's variant selection
    // is the unit under test, not the sim's roll distribution.
    const world = worldWithSparringPair();
    world.training = {
      ...world.training,
      keikoReports: [
        {
          week: 10,
          year: 2032,
          hostHeyaId: "heya-1",
          visitorHeyaId: null,
          pairings: [{ aId: "r-a", bId: "r-b", aWins: 12, bouts: 15 }],
        },
      ],
    } as never;
    const impact = emitKeikoMedia(world);
    const events = impact.events ?? [];
    expect(events).toHaveLength(1);
    const narrative = events[0].data?.narrative as { text: string }[];
    expect(narrative[0].text).toContain("12-3");
    // Dominant copy is lexically distinct — the one-sided texture word.
    expect(narrative[0].text.toLowerCase()).toMatch(/one-sided|no answer|steamroll|rout/);
  });

  it("a competitive scoreline selects the base variant — no dominant texture", () => {
    const world = worldWithSparringPair();
    world.training = {
      ...world.training,
      keikoReports: [
        {
          week: 10,
          year: 2032,
          hostHeyaId: "heya-1",
          visitorHeyaId: null,
          pairings: [{ aId: "r-a", bId: "r-b", aWins: 8, bouts: 15 }],
        },
      ],
    } as never;
    const impact = emitKeikoMedia(world);
    const events = impact.events ?? [];
    expect(events).toHaveLength(1);
    const narrative = events[0].data?.narrative as { text: string }[];
    expect(narrative[0].text).toContain("8-7");
    expect(narrative[0].text.toLowerCase()).not.toMatch(/one-sided|no answer|steamroll|rout/);
  });
});

describe("keiko cross-writer composition invariant (DF1)", () => {
  /**
   * The degeiko session recorder and the intra-heya scanner each
   * read-modify-write `world.training.keikoReports` WHOLESALE. If both fire
   * in one weekly batch under flat merge semantics, array wholesale-replace
   * drops one writer's entries. The phase wiring prevents this by running
   * both inside `sequenceImpacts` (progressive resolution) — this test pins
   * that wiring: both writers' sessions MUST survive in the final array.
   */
  function worldWithBothWriters(): WorldState {
    const base = worldWithSparringPair();
    // Degeiko: guest heya with a pending session targeting host heya-h.
    const guest = createRikishiFixture("guest-a", { heyaId: "heya-g" });
    const host = createRikishiFixture("host-a", { heyaId: "heya-h" });
    base.rikishi.set("guest-a", guest);
    base.rikishi.set("host-a", host);
    base.heyas.set("heya-g", createHeyaFixture("heya-g", { name: "Guestbe", rikishiIds: ["guest-a"] }));
    base.heyas.set("heya-h", createHeyaFixture("heya-h", { name: "Hostbe", rikishiIds: ["host-a"] }));
    (base.training as { heyaStates: Map<string, unknown> }).heyaStates.set("heya-g", {
      heyaId: "heya-g",
      pendingDegeiko: { targetHeyaId: "heya-h", week: base.week, rikishiIds: ["guest-a"] },
    });
    return base;
  }

  it("both writers' session entries survive the weekly phase composition", async () => {
    const { phase01_week_training } = await import("@/engine/tick/phases/phase01_week_training");
    const world = worldWithBothWriters();
    const impact = phase01_week_training(world);
    const resolved = resolveImpacts(world, [impact]);
    const reports = resolved.training?.keikoReports ?? [];
    const hasDegeiko = reports.some(
      (r) => r.hostHeyaId === "heya-h" && r.visitorHeyaId === "heya-g"
    );
    const hasIntra = reports.some(
      (r) => r.hostHeyaId === "heya-1" && r.visitorHeyaId === null
    );
    expect(hasDegeiko).toBe(true);
    expect(hasIntra).toBe(true);
  });
});
