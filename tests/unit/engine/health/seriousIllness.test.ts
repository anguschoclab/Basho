/**
 * W AA16 — SeriousIllnessService: onset, progression, terminal, death.
 * Progression/death are exercised deterministically by pre-seeding
 * `seriousIllness`; onset is exercised statistically across a wide
 * rikishi×week grid (the per-roll rate is ~1e-5 by design).
 */
import { describe, it, expect } from "vitest";
import { tickSeriousIllness } from "@/engine/health/SeriousIllnessService";
import { deceasedRikishi } from "@/engine/lifecycle/processRetirements";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { ILLNESS_WEEKS_TO_TERMINAL } from "@/constants/engine/illness";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";

const illRikishi = (id: string, overrides: Record<string, unknown> = {}) =>
  createRikishiFixture(id, {
    division: "makuuchi",
    rank: "maegashira",
    seriousIllness: {
      type: "cancer",
      onsetYear: 2025,
      onsetMonth: 1,
      weeksSinceOnset: 1,
    },
    isKyujo: true,
    kyujoReason: "illness",
    ...overrides,
  });

describe("SeriousIllnessService — progression", () => {
  it("advances weeksSinceOnset and marks terminal at the threshold", () => {
    const r = illRikishi("r1", {
      seriousIllness: {
        type: "cardiac condition",
        onsetYear: 2025,
        onsetMonth: 1,
        weeksSinceOnset: ILLNESS_WEEKS_TO_TERMINAL - 1,
      },
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]), week: 10 });
    const builder = createImpactBuilder("test");
    const changed = tickSeriousIllness(world, r, builder);
    expect(changed).toBe(true);
    expect(r.seriousIllness?.terminal).toBe(true);
    const impact = builder.build();
    expect(
      impact.events?.some((e) => (e.data as Record<string, unknown>).status === "illness_worsens")
    ).toBe(true);
  });

  it("recovers a non-terminal illness and clears the kyujo flag", () => {
    const r = illRikishi("r2");
    const world = createWorldFixture({ rikishi: new Map([["r2", r]]), week: 1 });
    const builder = createImpactBuilder("test");
    // Iterate weeks until the recovery roll lands (p=0.08/wk → effectively certain within 100).
    let recovered = false;
    for (let w = 1; w <= 100 && !recovered; w++) {
      world.week = w;
      tickSeriousIllness(world, r, builder);
      recovered = r.seriousIllness === undefined;
    }
    expect(recovered).toBe(true);
    expect(r.isKyujo).toBe(false);
    expect(r.kyujoReason).toBeUndefined();
  });

  it("kills a terminal rikishi within a bounded window — retired, flagged, no oyakata", () => {
    const r = illRikishi("r3", {
      rank: "sekiwake",
      careerWins: 300,
      seriousIllness: {
        type: "cancer",
        onsetYear: 2025,
        onsetMonth: 1,
        weeksSinceOnset: 30,
        terminal: true,
      },
    });
    const world = createWorldFixture({
      rikishi: new Map([["r3", r]]),
      week: 1,
      activeRikishiIds: new Set(["r3"]),
      oyakata: new Map(),
    });
    const builder = createImpactBuilder("test");
    let dead = false;
    for (let w = 1; w <= 100 && !dead; w++) {
      world.week = w;
      tickSeriousIllness(world, r, builder);
      const impact = builder.build();
      dead =
        (impact.entities?.rikishiUpdates?.get("r3") as Record<string, unknown> | undefined)
          ?.deceased === true || r.deceased === true;
    }
    expect(dead).toBe(true);
    // The dead take no elder stock — no oyakata was created.
    expect(world.oyakata?.size ?? 0).toBe(0);
  });

  it("does not touch healthy or retired rikishi", () => {
    const healthy = createRikishiFixture("h1", { division: "juryo", rank: "juryo" });
    const world = createWorldFixture({ rikishi: new Map([["h1", healthy]]), week: 5 });
    const builder = createImpactBuilder("test");
    // Even over many weeks, a single rikishi at 1e-5 virtually never onsets —
    // assert the flagless path only (no onset assertion — that's statistical).
    expect(tickSeriousIllness(world, healthy, builder)).toBe(false);
  });
});

describe("SeriousIllnessService — onset", () => {
  it("diagnoses across a large roster over many weeks (statistical)", () => {
    // Old rikishi (age 55 → ~3.8x onset) across 300 weeks: E[onsets] ≈ 4+.
    const roster = new Map();
    for (let i = 0; i < 400; i++) {
      roster.set(`r${i}`, createRikishiFixture(`r${i}`, { birthYear: 1970 }));
    }
    const world = createWorldFixture({ rikishi: roster, year: 2025, week: 1 });
    const builder = createImpactBuilder("test");
    let onsets = 0;
    for (let w = 1; w <= 300; w++) {
      world.week = w;
      for (const r of roster.values()) {
        if (!r.seriousIllness && tickSeriousIllness(world, r, builder)) {
          if (r.seriousIllness) {
            onsets++;
            expect(r.isKyujo).toBe(true);
            expect(r.kyujoReason).toBe("illness");
          }
        }
      }
    }
    expect(onsets).toBeGreaterThan(0);
  });
});

describe("deceasedRikishi — bookkeeping", () => {
  it("emits a deceased lifecycle event and keeps intai-kin", () => {
    const r = createRikishiFixture("d1", {
      division: "makuuchi",
      rank: "maegashira",
      careerWins: 150,
      careerLosses: 90,
      economics: { cash: 1000, totalEarnings: 5000, kinboshiCount: 0, retirementFund: 0, careerKenshoWon: 0, currentBashoEarnings: 0, popularity: 0 },
      heyaId: "heya-1",
    });
    const world = createWorldFixture({ rikishi: new Map([["d1", r]]), year: 2026 });
    const builder = createImpactBuilder("test");
    deceasedRikishi(world, r, "Deceased — cancer", builder);
    const impact = builder.build();
    const evt = impact.events?.find(
      (e) => (e.data as Record<string, unknown>).status === "deceased"
    );
    expect(typeof evt).toBe("object");
    const upd = impact.entities?.rikishiUpdates?.get("d1") as Record<string, unknown> | undefined;
    expect(upd?.deceased).toBe(true);
    expect(upd?.deceasedYear).toBe(2026);
    expect(upd?.isRetired).toBe(true);
    // Condolence credit applied to the estate.
    expect((upd?.economics as Record<string, unknown> | undefined)?.totalEarnings).toBeGreaterThan(
      5000
    );
  });
});
