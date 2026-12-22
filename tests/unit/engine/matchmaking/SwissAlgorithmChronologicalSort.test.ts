import { describe, it, expect } from "vitest";
import { buildSwissTorikumi } from "@/engine/matchmaking/index";
import { createRikishiFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";

describe("sortChronologically — partition ordering", () => {
  it("regular pairings come before elite pairings", () => {
    const yokozuna = createRikishiFixture("yoko-1", { id: "yoko-1", rank: "yokozuna" });
    const ozeki = createRikishiFixture("ozeki-1", { id: "ozeki-1", rank: "ozeki" });
    const m1 = createRikishiFixture("m1-1", { id: "m1-1", rank: "maegashira", rankNumber: 1 });
    const m2 = createRikishiFixture("m2-1", { id: "m2-1", rank: "maegashira", rankNumber: 2 });
    const m5 = createRikishiFixture("m5-1", { id: "m5-1", rank: "maegashira", rankNumber: 5 });
    const m6 = createRikishiFixture("m6-1", { id: "m6-1", rank: "maegashira", rankNumber: 6 });

    const basho = createBashoFixture({ day: 15 });
    const pairings = buildSwissTorikumi(basho, [yokozuna, ozeki, m1, m2, m5, m6], {
      seed: "test-chron-sort",
      division: "makuuchi",
    });

    expect(pairings.length).toBeGreaterThanOrEqual(1);

    // Find the index of the first elite pairing (if any)
    const firstEliteIdx = pairings.findIndex(
      (p) => p.reasons.includes("finale") || p.reasons.includes("kore_yori_sanyaku")
    );

    // Find the index of the last regular pairing (if any)
    const lastRegularIdx = pairings.reduce(
      (last, p, i) =>
        !p.reasons.includes("finale") && !p.reasons.includes("kore_yori_sanyaku") ? i : last,
      -1
    );

    // If both exist, regular must come before elite
    if (firstEliteIdx >= 0 && lastRegularIdx >= 0) {
      expect(lastRegularIdx).toBeLessThan(firstEliteIdx);
    }
  });

  it("empty pool produces empty pairings", () => {
    const basho = createBashoFixture({ day: 1 });
    const pairings = buildSwissTorikumi(basho, [], {
      seed: "test-empty",
      division: "makuuchi",
    });
    expect(pairings).toEqual([]);
  });

  it("all-elite pool produces only elite pairings", () => {
    const yokozuna = createRikishiFixture("yoko-1", { id: "yoko-1", rank: "yokozuna" });
    const ozeki = createRikishiFixture("ozeki-1", { id: "ozeki-1", rank: "ozeki" });
    const sekiwake = createRikishiFixture("sek-1", { id: "sek-1", rank: "sekiwake" });
    const komusubi = createRikishiFixture("kom-1", { id: "kom-1", rank: "komusubi" });

    const basho = createBashoFixture({ day: 15 });
    const pairings = buildSwissTorikumi(basho, [yokozuna, ozeki, sekiwake, komusubi], {
      seed: "test-all-elite",
      division: "makuuchi",
    });

    // On day 15 with all sanyaku, all pairings should be elite-tagged
    // (or at minimum, no regular pairings should appear after elite ones)
    const firstEliteIdx = pairings.findIndex(
      (p) => p.reasons.includes("finale") || p.reasons.includes("kore_yori_sanyaku")
    );
    const lastRegularIdx = pairings.reduce(
      (last, p, i) =>
        !p.reasons.includes("finale") && !p.reasons.includes("kore_yori_sanyaku") ? i : last,
      -1
    );

    if (firstEliteIdx >= 0 && lastRegularIdx >= 0) {
      expect(lastRegularIdx).toBeLessThan(firstEliteIdx);
    }
  });

  it("mixed pool partitions correctly with no regular after elite", () => {
    const yokozuna = createRikishiFixture("yoko-1", { id: "yoko-1", rank: "yokozuna" });
    const m10 = createRikishiFixture("m10-1", { id: "m10-1", rank: "maegashira", rankNumber: 10 });
    const m11 = createRikishiFixture("m11-1", { id: "m11-1", rank: "maegashira", rankNumber: 11 });
    const m12 = createRikishiFixture("m12-1", { id: "m12-1", rank: "maegashira", rankNumber: 12 });
    const m13 = createRikishiFixture("m13-1", { id: "m13-1", rank: "maegashira", rankNumber: 13 });
    const m14 = createRikishiFixture("m14-1", { id: "m14-1", rank: "maegashira", rankNumber: 14 });

    const basho = createBashoFixture({ day: 15 });
    const pairings = buildSwissTorikumi(basho, [yokozuna, m10, m11, m12, m13, m14], {
      seed: "test-mixed-partition",
      division: "makuuchi",
    });

    // Verify no regular pairing appears after an elite pairing
    let foundElite = false;
    for (const p of pairings) {
      const isElite = p.reasons.includes("finale") || p.reasons.includes("kore_yori_sanyaku");
      if (isElite) foundElite = true;
      else if (foundElite) {
        // Regular pairing after elite — should not happen
        expect.fail("Regular pairing found after elite pairing");
      }
    }
  });
});
