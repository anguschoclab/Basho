/**
 * probe-veteran-winrate-sensitivity.ts — static bout-engine dose-response
 * measurement for the D26 ambiguity-branch investigation.
 *
 * Question: how much win rate does a given power/speed/technique lift actually
 * buy a veteran-profile rikishi against realistic salaried opposition? The
 * answer converts H1's ceiling lift (+4-7% at ages 31-34) into an estimated
 * win-rate delta — the magnitude evidence the pre-registered go/no-go could
 * not supply.
 *
 * Method: Monte Carlo through the real production bout engine
 * (resolveBoutPhysics). Synthetic rikishi profiles are textured from the
 * measured salaried stat distributions (scratch/measure/d26 pooled texture,
 * probe years 15-20). The opponent pool samples the measured salaried age
 * distribution with per-age stat means. Everything not under test (weight,
 * height, stamina, aggression, adaptability, combat profile) is held constant
 * across ALL profiles so only the swept stat can drive differences.
 *
 * Limitations (registered, not hidden):
 *  - No rank-conditioned matchmaking: in-vivo veterans face rank-matched
 *    (weaker) opposition; the pool here is the full salaried mixture, so
 *    absolute win rates are conservative (lower than in-vivo). Dose-response
 *    SLOPES and counterfactual DELTAS are matchmaking-independent and are the
 *    primary evidence; absolute calibration is secondary.
 *  - Weight/height/stamina are unmeasured in the D26 texture (not captured by
 *    the probe) and held constant; weight decline with age is a composite
 *    channel H1 does not touch and is not measured here.
 *  - Combat profiles are neutralized (hybrid archetype, flat preferences) for
 *    both veteran and opponents — archetype-matchup effects are out of scope.
 *
 * Usage: bun scripts/measure/probe-veteran-winrate-sensitivity.ts [boutsPerConfig=2000] [outDir=scratch/measure/d26-sensitivity]
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { resolveBoutPhysics } from "@/engine/bout/boutPhysics";
import { createRikishiFixture, createBashoFixture } from "../../tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";

// ── measured salaried texture (pooled 3 seeds, probe years 15-20) ──────────
// Extracted from veteran-longevity statAgeSamples; values are per-age means.

type AgeTexture = { power: number; speed: number; technique: number; mental: number; balance: number };

const SALARIED_TEXTURE: Record<number, AgeTexture> = {
  21: { power: 68.0, speed: 59.4, technique: 54.8, mental: 43.0, balance: 56.0 },
  22: { power: 68.4, speed: 61.6, technique: 55.6, mental: 44.3, balance: 57.4 },
  23: { power: 69.8, speed: 60.7, technique: 58.9, mental: 44.1, balance: 58.0 },
  24: { power: 69.4, speed: 60.9, technique: 59.7, mental: 45.6, balance: 59.1 },
  25: { power: 69.3, speed: 61.8, technique: 60.8, mental: 45.8, balance: 60.4 },
  26: { power: 69.9, speed: 61.5, technique: 61.7, mental: 46.5, balance: 61.1 },
  27: { power: 69.1, speed: 60.4, technique: 61.4, mental: 46.6, balance: 60.8 },
  28: { power: 68.0, speed: 59.9, technique: 62.1, mental: 46.4, balance: 61.4 },
  29: { power: 67.5, speed: 58.4, technique: 61.5, mental: 46.1, balance: 60.4 },
  30: { power: 67.1, speed: 56.2, technique: 61.9, mental: 46.6, balance: 59.7 },
  31: { power: 65.6, speed: 55.1, technique: 61.5, mental: 46.1, balance: 59.3 },
  32: { power: 63.8, speed: 53.8, technique: 61.2, mental: 47.4, balance: 59.9 },
  33: { power: 61.5, speed: 50.8, technique: 61.3, mental: 48.5, balance: 56.0 },
  34: { power: 59.1, speed: 52.6, technique: 59.4, mental: 47.6, balance: 56.9 },
};

/** Measured salaried age distribution (share of roster-basho samples). */
const AGE_WEIGHTS: [number, number][] = [
  [21, 0.021], [22, 0.043], [23, 0.057], [24, 0.099], [25, 0.114], [26, 0.114],
  [27, 0.111], [28, 0.098], [29, 0.094], [30, 0.073], [31, 0.063], [32, 0.047],
  [33, 0.023], [34, 0.013],
];

// H1 vs current ceiling-curve ratios at age 33 (physical y=7, technical y=3, mental y=1):
// physical 0.9215/0.86, technical 0.988/0.97, mental 0.997/0.992
const H1_RATIO_PHYSICAL = 0.9215 / 0.86;
const H1_RATIO_TECHNICAL = 0.988 / 0.97;
const H1_RATIO_MENTAL = 0.997 / 0.992;


/** H1-vs-current ceiling ratio at a given age, per attribute group. Pre-peak: 1.0. */
function h1RatioAtAge(age: number, group: "physical" | "technical" | "mental"): number {
  const spec = {
    physical: { peak: 26, cur: 0.02, base: 0.008, grace: 4, accel: 0.0025 },
    technical: { peak: 30, cur: 0.01, base: 0.004, grace: 6, accel: 0.002 },
    mental: { peak: 32, cur: 0.008, base: 0.003, grace: 6, accel: 0.0015 },
  }[group];
  const y = age - spec.peak;
  if (y <= 0) return 1.0;
  const current = Math.max(0.4, 1 - spec.cur * y);
  const h1 = Math.max(0.4, 1 - spec.base * y - spec.accel * Math.max(0, y - spec.grace) ** 2);
  return h1 / current;
}

function h1Adjust(tex: AgeTexture, age: number): AgeTexture {
  const phys = h1RatioAtAge(age, "physical");
  const tech = h1RatioAtAge(age, "technical");
  const ment = h1RatioAtAge(age, "mental");
  return {
    power: tex.power * phys,
    speed: tex.speed * phys,
    technique: tex.technique * tech,
    balance: tex.balance * tech,
    mental: tex.mental * ment,
  };
}

function makeProfileRikishi(id: string, tex: AgeTexture): Rikishi {
  const r = createRikishiFixture(id, {
    style: "hybrid",
    height: 182,
    weight: 150,
    injured: false,
    stats: {
      power: tex.power,
      speed: tex.speed,
      technique: tex.technique,
      mental: tex.mental,
      balance: tex.balance,
      stamina: 75,
      aggression: 50,
      adaptability: 50,
      experience: 50,
      weight: 150,
    },
  });
  return r;
}

function sampleOpponentAge(rng: SeededRNG): number {
  const roll = rng.next();
  let acc = 0;
  for (const [age, w] of AGE_WEIGHTS) {
    acc += w;
    if (roll < acc) return age;
  }
  return 27;
}

function runPairing(
  veteran: Rikishi,
  opponent: Rikishi,
  boutIndex: string,
  veteranEast: boolean
): boolean {
  const bout = {
    id: `sens-${boutIndex}`,
    day: 1,
    rikishiEastId: veteranEast ? veteran.id : opponent.id,
    rikishiWestId: veteranEast ? opponent.id : veteran.id,
  };
  const basho = createBashoFixture();
  const east = veteranEast ? veteran : opponent;
  const west = veteranEast ? opponent : veteran;
  const { result } = resolveBoutPhysics(bout, east, west, basho);
  const winnerId = result.winner;
  // winner is a side ("east"/"west") or rikishi id depending on engine version —
  // handle both contract shapes defensively.
  if (winnerId === "east" || winnerId === "west") {
    return (winnerId === "east") === veteranEast;
  }
  return winnerId === veteran.id;
}

interface ConfigResult {
  config: string;
  bouts: number;
  veteranWins: number;
  winRate: number;
}

function measureConfig(
  config: string,
  buildVeteran: () => Rikishi,
  bouts: number,
  opponentMode: "pool" | "fixed-prime" | "fixed-marginal" | "pool-young" | "pool-h1" | "pool-young-h1",
  seedPrefix: string
): ConfigResult {
  const rng = new SeededRNG(`${seedPrefix}:${config}`);
  let wins = 0;
  const veteran = buildVeteran();
  for (let i = 0; i < bouts; i++) {
    let opponent: Rikishi;
    if (opponentMode === "pool" || opponentMode === "pool-h1") {
      const age = sampleOpponentAge(rng);
      const tex = opponentMode === "pool-h1" ? h1Adjust(SALARIED_TEXTURE[age], age) : SALARIED_TEXTURE[age];
      opponent = makeProfileRikishi(`opp-${config}-${i}`, tex);
    } else if (opponentMode === "fixed-prime") {
      opponent = makeProfileRikishi(`opp-${config}-${i}`, SALARIED_TEXTURE[26]);
    } else if (opponentMode === "fixed-marginal") {
      // weakest salaried texture — the rank-matched bottom-of-division opponent
      // a demotion-threatened veteran actually competes against for survival
      opponent = makeProfileRikishi(`opp-${config}-${i}`, SALARIED_TEXTURE[22]);
    } else {
      // pool-young: ages 21-28 — the lower-rank mixture where veterans sit
      const young: [number, number][] = AGE_WEIGHTS.filter(([a]) => a <= 28);
      const totalW = young.reduce((s, [, w]) => s + w, 0);
      const roll = rng.next() * totalW;
      let acc = 0;
      let age = 25;
      for (const [a, w] of young) { acc += w; if (roll < acc) { age = a; break; } }
      const tex = opponentMode === "pool-young-h1" ? h1Adjust(SALARIED_TEXTURE[age], age) : SALARIED_TEXTURE[age];
      opponent = makeProfileRikishi(`opp-${config}-${i}`, tex);
    }
    const veteranEast = i % 2 === 0;
    if (runPairing(veteran, opponent, `${config}-${i}`, veteranEast)) wins++;
  }
  return { config, bouts, veteranWins: wins, winRate: wins / bouts };
}

function main() {
  const bouts = Number(process.argv[2] ?? 2000);
  const outDir = process.argv[3] ?? "scratch/measure/d26-sensitivity";
  mkdirSync(outDir, { recursive: true });

  const vet33 = SALARIED_TEXTURE[33];
  const results: ConfigResult[] = [];
  const t0 = Date.now();

  const run = (
    name: string,
    tex: AgeTexture,
    mode: "pool" | "fixed-prime" | "fixed-marginal" | "pool-young" | "pool-h1" | "pool-young-h1" = "pool"
  ) => {
    const r = measureConfig(name, () => makeProfileRikishi(`vet-${name}`, tex), bouts, mode, "v1");
    results.push(r);
    console.log(`${name}: winrate ${r.winRate.toFixed(3)} (${r.veteranWins}/${r.bouts}) [${mode}]`);
  };

  // ── calibration: measured veteran-33 texture vs pool ──
  run("calib-vet33-current-vs-pool", vet33);
  // control: prime-26 texture vs pool (pool includes weaker AND stronger)
  run("control-prime26-vs-pool", SALARIED_TEXTURE[26]);
  // control: vet33 vs fixed prime-26 opponent (absolute reference)
  run("calib-vet33-vs-fixedprime", vet33, "fixed-prime");
  run("calib-vet33-vs-fixedmarginal", vet33, "fixed-marginal");
  run("calib-vet33-vs-poolyoung", vet33, "pool-young");
  run("control-prime26-vs-fixedmarginal", SALARIED_TEXTURE[26], "fixed-marginal");

  // ── dose-response: power sweep at veteran operating point (vs pool) ──
  for (const p of [57, 59, 61.5, 64, 66, 68, 71]) {
    run(`dose-power-${p}`, { ...vet33, power: p });
  }
  // ── dose-response: speed sweep ──
  for (const s of [46, 50.8, 55, 59, 62]) {
    run(`dose-speed-${s}`, { ...vet33, speed: s });
  }
  // ── dose-response: technique sweep ──
  for (const t of [56, 61.3, 66, 71]) {
    run(`dose-tech-${t}`, { ...vet33, technique: t });
  }

  // ── counterfactual: H1-lifted veteran-33 vs pool ──
  const vet33H1: AgeTexture = {
    power: vet33.power * H1_RATIO_PHYSICAL,
    speed: vet33.speed * H1_RATIO_PHYSICAL,
    technique: vet33.technique * H1_RATIO_TECHNICAL,
    balance: vet33.balance * H1_RATIO_TECHNICAL,
    mental: vet33.mental * H1_RATIO_MENTAL,
  };
  run("counterfactual-vet33-H1-vs-pool", vet33H1);

  // physical-only lift (isolate the dominant channel: technique/mental barely move under H1)
  const vet33H1phys: AgeTexture = {
    ...vet33,
    power: vet33.power * H1_RATIO_PHYSICAL,
    speed: vet33.speed * H1_RATIO_PHYSICAL,
  };
  run("counterfactual-vet33-H1phys-only-vs-pool", vet33H1phys);
  run("counterfactual-vet33-H1-vs-fixedmarginal", vet33H1, "fixed-marginal");
  run("counterfactual-vet33-H1-vs-poolyoung", vet33H1, "pool-young");
  // dose-response power sweep against the marginal reference — the slope that
  // matters for demotion-relevant competition
  for (const p of [61.5, 64, 66, 68]) {
    run(`dose-power-${p}-vs-fixedmarginal`, { ...vet33, power: p }, "fixed-marginal");
  }

  // ── general-equilibrium counterfactuals: H1 veteran vs H1-adjusted opposition ──
  // post-peak opponents are lifted too — the correct apples-to-apples comparison
  run("ge-vet33-current-vs-poolh1", vet33, "pool-h1");
  run("ge-vet33-H1-vs-poolh1", vet33H1, "pool-h1");
  run("ge-vet33-H1-vs-poolyoungh1", vet33H1, "pool-young-h1");
  run("ge-vet33-current-vs-poolyoungh1", vet33, "pool-young-h1");


  // ── slope stability across operating points: ages 29 and 36 ──
  // H1 ratios recomputed per age inside h1Adjust; veteran profiles built from texture
  const mkH1Vet = (age: number): AgeTexture => h1Adjust(SALARIED_TEXTURE[age], age);
  run("ge-vet29-current-vs-poolh1", SALARIED_TEXTURE[29], "pool-h1");
  run("ge-vet29-H1-vs-poolh1", mkH1Vet(29), "pool-h1");
  run("ge-vet33full-H1-vs-poolh1-check", mkH1Vet(33), "pool-h1");
  // age-36 texture isn't in the salaried table (n too small) — synthesize by
  // extrapolating the curve: age-34 texture scaled by the 34→36 curve ratio
  const tex36: AgeTexture = {
    power: SALARIED_TEXTURE[34].power * (0.80 / 0.84),
    speed: SALARIED_TEXTURE[34].speed * (0.80 / 0.84),
    technique: SALARIED_TEXTURE[34].technique * (0.94 / 0.96),
    balance: SALARIED_TEXTURE[34].balance * (0.94 / 0.96),
    mental: SALARIED_TEXTURE[34].mental * (0.968 / 0.976),
  };
  run("ge-vet36synth-current-vs-poolh1", tex36, "pool-h1");
  run("ge-vet36synth-H1-vs-poolh1", h1Adjust(tex36, 36), "pool-h1");


  // convexity verification: power dose-response at the vet29 near-parity operating point
  const vet29 = SALARIED_TEXTURE[29];
  for (const p of [64, 67.5, 70, 72]) {
    run(`dose29-power-${p}-vs-poolh1`, { ...vet29, power: p }, "pool-h1");
  }

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  const summary = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    boutsPerConfig: bouts,
    elapsedSeconds: Number(elapsed),
    h1Ratios: { physical: H1_RATIO_PHYSICAL, technical: H1_RATIO_TECHNICAL, mental: H1_RATIO_MENTAL },
    veteranBaseline: vet33,
    veteranH1: vet33H1,
    results,
  };
  writeFileSync(join(outDir, "winrate-sensitivity.json"), JSON.stringify(summary, null, 2));
  console.log(`done in ${elapsed}s — ${results.length} configs × ${bouts} bouts`);
}

main();
