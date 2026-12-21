/**
 * W AA — Henka backfire: a failed henka is now logged (henka_failed), and a
 * badly-read sidestep resolves the bout against the trickster (henka_backfire,
 * hatakikomi finish — "the tricky move backfired, down on his hands").
 */
import { describe, it, expect } from "vitest";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { resolveTachiaiV2 } from "@/engine/bout/physics/tachiai";
import { initEngineStateV2 } from "@/engine/bout/physics/initState";
import { applyBoutResult } from "@/engine/bout/boutResultApplier";
import { rngFromSeed } from "@/engine/core/rng";
import type { BashoState, BoutLogEntry, MatchSchedule } from "@/engine/types/basho";
import { makeBoutResult } from "@tests/helpers/boutTestHelpers";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

const SEEDS = Array.from({ length: 40 }, (_, i) => `hb-${i}`);

function runTachiai(
  east: ReturnType<typeof mockRikishi>,
  west: ReturnType<typeof mockRikishi>,
  seed: string
) {
  const bout = {
    id: `b-${seed}`,
    day: 11,
    rikishiEastId: east.id,
    rikishiWestId: west.id,
    eastTactic: "HENKA" as const,
  };
  const st = initEngineStateV2(bout, east, west);
  const log: BoutLogEntry[] = [];
  resolveTachiaiV2(rngFromSeed(seed, "bout", "t"), bout, east, west, st, log);
  return { st, log };
}

describe("resolveTachiaiV2 — henka backfire", () => {
  it("resolves the bout against the trickster on a badly-read henka", () => {
    // Low-technique trickster sidestepping a balanced, low-overcommit defender.
    const east = mockRikishi("e1", { stats: { technique: 15, speed: 70, power: 50, aggression: 50 },});
    const west = mockRikishi("w1", { stats: { balance: 165, speed: 30, aggression: 10, power: 25 },});

    let backfires = 0;
    for (const seed of SEEDS) {
      const { st, log } = runTachiai(east, west, seed);
      if (log.some((e) => e.data?.event === "henka_backfire")) {
        backfires++;
        expect(st.phase.tag).toBe("resolved");
        if (st.phase.tag === "resolved") {
          expect(st.phase.winner).toBe("west");
          // WS9 geometry-honest labeling: the defender slaps or shoves the
          // overextended trickster down — the pulldown family, no longer a
          // hardcoded single label.
          expect(["hatakikomi", "tsukiotoshi", "oshitaoshi"]).toContain(st.phase.technique);
        }
      }
    }
    expect(backfires).toBeGreaterThan(0);
  });

  it("logs henka_failed on an unsuccessful henka that is not a backfire", () => {
    // Closer scores — the trick fails but the trickster survives.
    const east = mockRikishi("e2", { stats: { technique: 45, speed: 70, power: 50, aggression: 50 },});
    const west = mockRikishi("w2", { stats: { balance: 95, speed: 30, aggression: 20, power: 45 },});

    let failed = 0;
    for (const seed of SEEDS) {
      const { st, log } = runTachiai(east, west, seed);
      const hasFailed = log.some((e) => e.data?.event === "henka_failed");
      const hasBackfire = log.some((e) => e.data?.event === "henka_backfire");
      const hasSuccess = log.some((e) => e.data?.event === "henka_success");
      if (hasFailed && !hasSuccess) {
        failed++;
        if (!hasBackfire) {
          expect(st.phase.tag).not.toBe("resolved");
        }
      }
    }
    expect(failed).toBeGreaterThan(0);
  });

  it("never logs a backfire on a successful henka", () => {
    const east = mockRikishi("e3", { stats: { technique: 160, speed: 90, power: 60, aggression: 60 },});
    const west = mockRikishi("w3", { stats: { balance: 20, speed: 25, aggression: 80, power: 120 },});
    for (const seed of SEEDS) {
      const { log } = runTachiai(east, west, seed);
      if (log.some((e) => e.data?.event === "henka_success")) {
        expect(log.some((e) => e.data?.event === "henka_backfire")).toBe(false);
        expect(log.some((e) => e.data?.event === "henka_failed")).toBe(false);
      }
    }
  });
});

describe("applyBoutResult — henka day metrics on failed attempts", () => {
  it("stamps lastHenkaDay for a failed henka (the trick was still shown)", () => {
    const east = mockRikishi("e4");
    const west = mockRikishi("w4");
    const basho = makeMockBasho({ day: 11, boutMetrics: {} }) as BashoState;
    const world = makeMockWorld({
      rikishi: new Map([
        [east.id, east],
        [west.id, west],
      ]),
      competition: {
        basho: basho,
      },
      cyclePhase: "active_basho",
    });
    const match = MockFactory.createMatchSchedule(11, east.id, west.id);
    const result = makeBoutResult({
      winner: "west",
      winnerRikishiId: west.id,
      loserRikishiId: east.id,
      log: [{ phase: "tachiai", clock: 0, data: { event: "henka_failed", attackerSide: "east" } }],
    });

    const impact = applyBoutResult(world, match, result);
    const metrics = impact.competitionUpdates?.basho?.boutMetrics?.[east.id];
    expect(metrics?.lastHenkaDay).toBe(11);
  });

  it("stamps lastHenkaDay for a backfired henka", () => {
    const east = mockRikishi("e5");
    const west = mockRikishi("w5");
    const basho = makeMockBasho({ day: 11, boutMetrics: {} }) as BashoState;
    const world = makeMockWorld({
      rikishi: new Map([
        [east.id, east],
        [west.id, west],
      ]),
      competition: {
        basho: basho,
      },
      cyclePhase: "active_basho",
    });
    const match = MockFactory.createMatchSchedule(11, east.id, west.id);
    const result = makeBoutResult({
      winner: "west",
      winnerRikishiId: west.id,
      loserRikishiId: east.id,
      log: [
        { phase: "tachiai", clock: 0, data: { event: "henka_backfire", attackerSide: "east" } },
      ],
    });

    const impact = applyBoutResult(world, match, result);
    const metrics = impact.competitionUpdates?.basho?.boutMetrics?.[east.id];
    expect(metrics?.lastHenkaDay).toBe(11);
  });
});
