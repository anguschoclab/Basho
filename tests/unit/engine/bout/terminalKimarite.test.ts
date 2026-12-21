import { describe, it, expect } from "vitest";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { Kimarite } from "@/engine/types/kimarite";
import { SeededRNG } from "@/engine/core/rng";
import {
  pickTerminalKimarite,
  classifyPushExitKimarite,
  classifyBeltExitKimarite,
  classifyPushFallKimarite,
  classifyBeltFallKimariteV2,
} from "@/engine/bout/terminalKimarite";
import { getKimarite } from "@/engine/bout/kimarite/kimariteRegistry";
import type { KimariteId } from "@/engine/types/combat";

/**
 * Terminal kimarite classification draws a technique label within the
 * ending type (push/belt × exit/fall) using weights proportional to real
 * makuuchi frequency shares. These tests pin the invariants: seeded
 * determinism, registry-valid output, dominant-head distributions, and
 * the contextual gates (grip, desperation, overcommitment).
 */

const N = 2000;

function drawN(fn: (rng: SeededRNG) => string, seed: string, n = N): Map<string, number> {
  const rng = new SeededRNG(seed);
  const counts = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const id = fn(rng);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

const share = (counts: Map<string, number>, id: string, n = N) => (counts.get(id) ?? 0) / n;

describe("terminalKimarite", () => {
  it("is deterministic — same seed produces the same sequence", () => {
    const a = new SeededRNG("bout-determinism");
    const b = new SeededRNG("bout-determinism");
    for (let i = 0; i < 100; i++) {
      expect(classifyBeltFallKimariteV2(a, "uwate", {})).toBe(
        classifyBeltFallKimariteV2(b, "uwate", {})
      );
    }
  });

  it("every returned id resolves to a real registered kimarite", () => {
    const seen = new Set<string>();
    for (const [fn, seed] of [
      [classifyPushExitKimarite, "pe"],
      [classifyBeltExitKimarite, "be"],
      [(r: SeededRNG) => classifyPushFallKimarite(r), "pf"],
      [(r: SeededRNG) => classifyBeltFallKimariteV2(r, "morozashi", { edgeDesperate: true, postureDesperate: true }), "bf"],
    ] as const) {
      const rng = new SeededRNG(seed);
      for (let i = 0; i < 500; i++) seen.add(fn(rng));
    }
    for (const id of seen) expect(typeof getKimarite(id), `unregistered: ${id}`).toBe("object");
  });

  it("push exits are dominated by oshidashi (the real-world head of distribution)", () => {
    const counts = drawN(classifyPushExitKimarite, "push-exit-dist");
    // oshidashi real share (0.168) dwarfs the boosted runners-up
    // (tsukidashi 0.023×2.4). Expect a clear majority.
    expect(share(counts, "oshidashi")).toBeGreaterThan(0.5);
  });

  it("belt exits are dominated by yorikiri", () => {
    const counts = drawN(classifyBeltExitKimarite, "belt-exit-dist");
    expect(share(counts, "yorikiri")).toBeGreaterThan(0.4);
  });

  it("belt falls produce throw-family endings, not push techniques", () => {
    const counts = drawN((r) => classifyBeltFallKimariteV2(r, "uwate", {}), "belt-fall-dist");
    const throws =
      share(counts, "uwatenage") +
      share(counts, "shitatenage") +
      share(counts, "kotenage") +
      share(counts, "sukuinage") +
      share(counts, "uwatedashinage") +
      share(counts, "shitatedashinage");
    expect(throws).toBeGreaterThan(0.5);
    expect(counts.get("oshidashi") ?? 0).toBe(0);
    expect(counts.get("tsukidashi") ?? 0).toBe(0);
  });

  it("uwate grip boosts uwatenage relative to shitate grip", () => {
    const uwate = drawN((r) => classifyBeltFallKimariteV2(r, "uwate", {}), "grip-u");
    const shitate = drawN((r) => classifyBeltFallKimariteV2(r, "shitate", {}), "grip-s");
    expect(share(uwate, "uwatenage")).toBeGreaterThan(share(shitate, "uwatenage"));
    expect(share(shitate, "shitatenage")).toBeGreaterThan(share(uwate, "shitatenage"));
  });

  it("kimedashi terminal classification is suppressed under uwate grip and boosted under morozashi (T-KD3)", () => {
    // kimedashi is the arm-LOCK force-out: the attacker immobilizes the
    // victim's arms against their torso — a position requiring inside arm
    // control (morozashi double-inside canonical, shitate inside viable).
    // An overarm uwate grip attacks the belt/back, not the arms — the lock
    // is geometrically unavailable. In-vivo attribution showed kimedashi at
    // 2.3x target with half the volume terminal-classified flat regardless
    // of grip — the grip-blind draw is the defect.
    const uwate = drawN((r) => classifyBeltFallKimariteV2(r, "uwate", {}), "kd-u");
    const shitate = drawN((r) => classifyBeltFallKimariteV2(r, "shitate", {}), "kd-s");
    const morozashi = drawN((r) => classifyBeltFallKimariteV2(r, "morozashi", {}), "kd-m");
    expect(share(uwate, "kimedashi")).toBeLessThan(share(morozashi, "kimedashi"));
    expect(share(uwate, "kimedashi")).toBeLessThan(share(shitate, "kimedashi"));
  });

  // D13 — desperation is split into two physically distinct inputs:
  //  - postureDesperate: the winner is off-balance/bending — unlocks the
  //    sorite (backward-bending throw) tail, which is a posture phenomenon
  //    and happens mid-ring;
  //  - edgeDesperate: the winner is backing over the rope themselves —
  //    unlocks the reversal tail (utchari, yobimodoshi, ushiromotare),
  //    which is physically edge-bound. Mid-ring posture desperation must
  //    NEVER admit reversal techniques.
  it("the reversal tail requires edge desperation specifically", () => {
    const reversalTail = (m: Map<string, number>) =>
      (m.get("utchari") ?? 0) + (m.get("yobimodoshi") ?? 0) + (m.get("ushiromotare") ?? 0);
    const calm = drawN((r) => classifyBeltFallKimariteV2(r, "uwate", {}), "calm", 4000);
    expect(reversalTail(calm)).toBe(0);
    const postureOnly = drawN(
      (r) => classifyBeltFallKimariteV2(r, "uwate", { postureDesperate: true }),
      "posture-only",
      4000
    );
    expect(reversalTail(postureOnly)).toBe(0);
    const edge = drawN(
      (r) => classifyBeltFallKimariteV2(r, "uwate", { edgeDesperate: true }),
      "edge-desperate",
      4000
    );
    expect(edge.get("utchari") ?? 0).toBeGreaterThan(0);
  });

  it("posture desperation unlocks the sorite tail (backward-bending throws)", () => {
    const sorite = [
      "izori",
      "kakezori",
      "shumokuzori",
      "sototasukizori",
      "tasukizori",
      "tsutaezori",
    ];
    const count = (m: Map<string, number>) => sorite.reduce((s, id) => s + (m.get(id) ?? 0), 0);
    const calm = drawN((r) => classifyBeltFallKimariteV2(r, "shitate", {}), "calm-s", 4000);
    const desperate = drawN(
      (r) => classifyBeltFallKimariteV2(r, "shitate", { postureDesperate: true }),
      "desp-s",
      4000
    );
    expect(count(desperate)).toBeGreaterThan(count(calm));
  });

  it("loser overcommitment biases push falls toward momentum-capture techniques", () => {
    const normal = drawN((r) => classifyPushFallKimarite(r), "pf-normal", 4000);
    const over = drawN(
      (r) => classifyPushFallKimarite(r, { loserOvercommitted: true }),
      "pf-over",
      4000
    );
    for (const id of ["hatakikomi", "hikiotoshi", "tsukiotoshi"]) {
      expect(share(over, id, 4000)).toBeGreaterThan(share(normal, id, 4000));
    }
  });

  it("pickTerminalKimarite falls back safely for unknown ids", () => {
    const rng = new SeededRNG("fallback");
    // Unknown ids get the 0.0001 floor weight; a known id dominates.
    const picks = new Set<string>();
    for (let i = 0; i < 200; i++) {
      picks.add(
        pickTerminalKimarite(rng, [
          [malformedInput<KimariteId>("not_a_kimarite", "unknown ids must hit the floor-weight fallback"), 1],
          [malformedInput<KimariteId>("also_fake", "unknown ids must hit the floor-weight fallback"), 1],
          ["yorikiri", 1],
        ])
      );
    }
    expect(picks.has("yorikiri")).toBe(true);
  });
});
