/**
 * probe-attendance-collapse.ts
 * ============================
 * D10 crisis-tail measurement harness. The healthy-era attendance calibration
 * is met; the open question is the deep-collapse tail: 2011-scale interest
 * collapse should produce roughly ~48% demand but the register notes the
 * model lands at 60-65%. This probe measures the actual shape — it changes
 * no constants and no engine behavior.
 *
 * Layer 1 — analytic dose-response: override publicInterest across a ladder
 * (85/65/50/35/20) on a matured world and decompose computeBaselineDemand
 * into intercept / interest / star / market / venue shares per basho venue.
 * Shows exactly which terms prop the floor up when interest craters.
 *
 * Layer 2 — end-to-end validation: fork the matured world into control vs
 * crisis (interest forced to 22, 2011-scale), run both through 2 bashos of
 * autosim, and compare realized sell-through / occupancy / gate revenue.
 *
 * Run: bunx tsx scripts/sim/probe-attendance-collapse.ts [matureYears] [bashos]
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { computeBaselineDemand } from "@/engine/attendance/AttendanceService";
import { ATTENDANCE_DEMAND_MODEL } from "@/constants/engine/attendance";
import type { BashoName } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const MATURE_YEARS = Number(process.argv[2] ?? 1) || 1;
const BASHOS = Number(process.argv[3] ?? 2) || 2;

const INTEREST_LADDER = [85, 65, 50, 35, 20];
const CRISIS_INTEREST = 22;
const VENUES: BashoName[] = ["hatsu", "haru", "nagoya", "kyushu"];

function cloneWorld(world: WorldState): WorldState {
  // structuredClone does not preserve Map/class instances — use the engine's
  // serialization round-trip semantics instead. For probe purposes a JSON
  // round trip on a fresh-ish world is acceptable because we only need
  // independent mutation of attendanceState. We therefore clone shallowly
  // with a fresh attendanceState object — the only field we mutate.
  return {
    ...world,
    competition: {
      ...world.competition,
      attendanceState: world.competition.attendanceState
        ? { ...world.competition.attendanceState }
        : undefined,
    },
  };
}

function setInterest(world: WorldState, interest: number): WorldState {
  const w = cloneWorld(world);
  if (w.competition.attendanceState) {
    w.competition.attendanceState.publicInterest = interest;
  } else {
    w.competition.attendanceState = { publicInterest: interest } as never;
  }
  return w;
}

// ── Layer 0: mature a world ──────────────────────────────────────────────────

console.log(`probe-attendance-collapse — maturing ${MATURE_YEARS}y, then ${BASHOS} basho validation`);
let base = generateInitialWorld("probe-attendance-collapse-v1");
base = { ...base, playerHeyaId: undefined };
const matured = runAutoSim(base, {
  duration: { type: "years", count: MATURE_YEARS },
  stopConditions: [],
  verbosity: "minimal",
  delegationPolicy: "balanced",
  observerMode: true,
}).finalWorld;

const naturalInterest = matured.competition.attendanceState?.publicInterest ?? -1;
console.log(`matured world: natural interest ${naturalInterest.toFixed(1)}`);

// ── Layer 1: analytic dose-response ──────────────────────────────────────────

console.log(`\n── layer 1: baseline-demand dose-response (analytic, no sim) ──`);
const MODEL = ATTENDANCE_DEMAND_MODEL;
for (const venue of VENUES) {
  const rows: string[] = [];
  let controlDemand = 0;
  for (const interest of INTEREST_LADDER) {
    const w = setInterest(matured, interest);
    const d = computeBaselineDemand(w, venue);
    if (interest === INTEREST_LADDER[0]) controlDemand = d.baseDemandPct;
    const interestTerm = MODEL.interestCoeff * interest * 100;
    const starTerm = MODEL.starPowerCoeff * d.starPower * 100;
    const marketTerm = MODEL.marketPowerCoeff * d.marketPower * 100;
    const interceptTerm = MODEL.baseIntercept * 100;
    rows.push(
      `  interest ${String(interest).padStart(2)} → demand ${d.baseDemandPct.toFixed(1)}%` +
        `  (ratio ${(d.baseDemandPct / controlDemand).toFixed(2)})` +
        `  decomp: intercept ${interceptTerm.toFixed(0)} + interest ${interestTerm.toFixed(0)}` +
        ` + star ${starTerm.toFixed(0)} + market ${marketTerm.toFixed(0)}` +
        `  [star ${d.starPower.toFixed(0)}, market ${d.marketPower.toFixed(0)}, scandal ${d.scandalPressure.toFixed(1)}]`
    );
  }
  console.log(`${venue}:\n${rows.join("\n")}`);
}
console.log(`  reference: 2011-scale tail target ≈ 48% of healthy demand`);

// ── Layer 2: end-to-end validation ───────────────────────────────────────────

console.log(`\n── layer 2: end-to-end validation (${BASHOS} bashos, control vs crisis@${CRISIS_INTEREST}) ──`);

function summarizeLedger(world: WorldState, label: string) {
  const perBasho: { name: string; sellThrough: number; occupancy: number; gate: number }[] = [];
  for (const entry of world.history.ledger) {
    if (!entry.attendance) continue;
    const days = entry.attendance.days;
    const sellThrough = days.reduce((s, d) => s + d.paidSellThroughPct, 0) / days.length;
    const occupancy = days.reduce((s, d) => s + d.occupancyPct, 0) / days.length;
    perBasho.push({
      name: `${entry.year} ${entry.bashoName}`,
      sellThrough,
      occupancy,
      gate: entry.attendance.totalGateRevenue,
    });
  }
  return { label, perBasho };
}

const controlWorld = runAutoSim(cloneWorld(matured), {
  duration: { type: "basho", count: BASHOS },
  stopConditions: [],
  verbosity: "minimal",
  delegationPolicy: "balanced",
  observerMode: true,
}).finalWorld;

const crisisStart = setInterest(cloneWorld(matured), CRISIS_INTEREST);
const crisisWorld = runAutoSim(crisisStart, {
  duration: { type: "basho", count: BASHOS },
  stopConditions: [],
  verbosity: "minimal",
  delegationPolicy: "balanced",
  observerMode: true,
}).finalWorld;

const control = summarizeLedger(controlWorld, "control");
const crisis = summarizeLedger(crisisWorld, "crisis");

// The ledger accumulates the full history — compare only the bashos run in
// this layer, i.e. the tail entries beyond what the matured world already had.
const maturedBashoCount = matured.history.ledger.filter((e) => e.attendance).length;
const controlTail = control.perBasho.slice(maturedBashoCount);
const crisisTail = crisis.perBasho.slice(maturedBashoCount);

console.log(`matured ledger had ${maturedBashoCount} bashos; comparing the ${controlTail.length} fresh ones`);
for (let i = 0; i < Math.max(controlTail.length, crisisTail.length); i++) {
  const c = controlTail[i];
  const x = crisisTail[i];
  if (!c || !x) continue;
  console.log(
    `  ${c.name}: control sell-through ${c.sellThrough.toFixed(1)}%` +
      ` vs crisis ${x.sellThrough.toFixed(1)}%` +
      `  → ratio ${(x.sellThrough / c.sellThrough).toFixed(2)}, gate ratio ${(x.gate / c.gate).toFixed(2)}` +
      `  (occupancy ${c.occupancy.toFixed(1)} vs ${x.occupancy.toFixed(1)})`
  );
}
console.log(`\ninterpretation aid:`);
console.log(`  2011-scale tail target ≈ 0.48 ratio of healthy demand`);
console.log(`  register claims the model currently lands ≈ 0.60-0.65`);
console.log(`  note: interest drifts back toward target each basho — the first`);
console.log(`  basho is the cleanest crisis measurement; later bashos are the`);
console.log(`  recovery shape (also decision-relevant).`);
