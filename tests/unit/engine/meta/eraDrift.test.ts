import { createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { processYearlyEraDrift } from "@/engine/history/EraDriftService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { KIMARITE_REGISTRY } from "@/engine/bout/kimarite/kimariteRegistry";
import { buildMediaDigest } from "@/engine/media/MediaPreBashoService";
import { assertDefined } from "@tests/helpers/assertions";

describe("EraDriftService tactical-family grouping", () => {
  it("correctly groups kimarite stats by tactical family and shifts tone", () => {
    const world = createWorldFixture({
      globalKimariteStats: { oshidashi: 100, yorikiri: 80, hatakikomi: 40 },
    });
    const impact = processYearlyEraDrift(world);
    const after = resolveImpacts(world, [impact]);

    expect(after.meta?.tone).toBe("explosive");
    for (const k of KIMARITE_REGISTRY) {
      expect(typeof after.meta?.drift[k.id]).toBe("number");
    }
  });

  it("skips unknown kimarite IDs in stats without crashing", () => {
    const world = createWorldFixture({
      globalKimariteStats: { fake_move: 999, oshidashi: 100 },
    });
    const impact = processYearlyEraDrift(world);
    const after = resolveImpacts(world, [impact]);

    expect(after.meta?.tone).toBe("explosive");
    expect(typeof after.meta?.drift).toBe("object");
  });

  it("produces higher drift for dominant family vs non-dominant", () => {
    const world = createWorldFixture({
      globalKimariteStats: { oshidashi: 200, yorikiri: 10, hatakikomi: 5 },
    });
    const impact = processYearlyEraDrift(world);
    const after = resolveImpacts(world, [impact]);

    const drift = after.meta?.drift ?? {};
    const pushDrift = drift["oshidashi"] ?? 0;
    const beltDrift = drift["yorikiri"] ?? 0;
    expect(pushDrift).toBeGreaterThan(beltDrift);
  });

  it("returns early when total moves below threshold", () => {
    const world = createWorldFixture({
      globalKimariteStats: { oshidashi: 1 },
    });
    const impact = processYearlyEraDrift(world);
    const after = resolveImpacts(world, [impact]);

    expect(after.meta?.tone).toBe("classic");
  });

  it("WS7 — writes a gazette headline when the era tone changes", () => {
    const world = createWorldFixture({
      globalKimariteStats: { oshidashi: 100, yorikiri: 80, hatakikomi: 40 },
      // meta.tone starts undefined → resolved tone "explosive" is a change.
      economy: {
        mediaState: {
          version: "1.0.0",
          heyaPressure: {},
          mediaHeat: {},
          headlines: [],
          bashoStreaks: {},
          streakHeadlinesFired: {},
          promoWatchFired: {},
          retirementWatchFired: {},
          titleRaceDayFired: {},
          injuryWithdrawalFired: {},
          mediaHeatHistory: {},
          absenceAnnouncements: [],
        },
      },
    });
    const impact = processYearlyEraDrift(world);
    const after = resolveImpacts(world, [impact]);

    const metaHeadline = (after.economy.mediaState?.headlines ?? []).find((h) =>
      h.tags?.includes("meta")
    );
    expect(assertDefined(metaHeadline).title.length).toBeGreaterThan(0);

    // The headline must flow into the weekly gazette digest.
    const digest = buildMediaDigest(after);
    expect(digest.weeklyGazette).toContain(assertDefined(metaHeadline).title);
  });
});
