/**
 * probe-culture-maturity.ts
 * =========================
 * T0 measurement instrument — mature-horizon training-culture / sanction
 * texture. Measurement-only: reads production state through the faithful
 * tick pipeline, never mutates it.
 *
 * Questions (6-year validation measurements were transient-weighted; are they
 * mature-equilibrium texture?):
 *  - sanction entries pooled 3.06/yr vs target 1-3/yr
 *  - watch-state prevalence ~50% of the league
 *  - roughly half the league in transition at year 3, succession/emergence
 *    attribution confounded
 *
 * Harness contract: setupSimWorld(seed) + repeated advanceDaysFaithful(world,
 * 7, { onDay }) — interactive production semantics, no autosim substitution.
 * The daily observer carries episode/transition detection; the weekly chunk
 * boundary carries artifact emission. Event rows detected mid-chunk are
 * buffered and flushed immediately before the containing week's weekly row,
 * so the weekly row is the artifact watermark. Everything append-only JSONL,
 * flushed row-by-row synchronously, so a timeout-killed probe leaves a valid
 * prefix artifact.
 *
 * Usage: bun scripts/measure/probe-culture-maturity.ts [years=10] [seed]
 *        [outDir=scratch/measure/w65]
 */

import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFaithful } from "../lib/faithfulAdvance";
import { WELFARE_DIAG } from "@/engine/tick/phases/welfare/transitions";
import { TRAINING_CULTURE_DIAG } from "@/engine/legacy/trainingCultureFeedback";
import { computeInjuryPressure } from "@/engine/welfare/WelfareCalculations";
import { SCANDAL_WELFARE_THRESHOLD } from "@/constants/engine/welfare";
import { TRANSITION_TARGET_LEAD_PROGRESS } from "@/constants/engine/trainingCulture";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";

const years = Number(process.argv[2] ?? 10);
const seed = process.argv[3] ?? "w65-alpha";
const outDir = process.argv[4] ?? "scratch/measure/w65";
const WEEKS_PER_YEAR = 52;
const RSS_LIMIT_BYTES = 4 * 1024 ** 3;

// ─── artifact plumbing ───

mkdirSync(outDir, { recursive: true });
const weeklyPath = join(outDir, `culture-maturity-${seed}.jsonl`);
const episodesPath = join(outDir, `culture-maturity-episodes-${seed}.jsonl`);
const transitionsPath = join(outDir, `culture-maturity-transitions-${seed}.jsonl`);
// Truncate at startup; episode/transition files exist even when they stay
// empty so absence is distinguishable from zero observations downstream.
writeFileSync(weeklyPath, "");
writeFileSync(episodesPath, "");
writeFileSync(transitionsPath, "");

function emit(path: string, row: unknown): void {
  appendFileSync(path, JSON.stringify(row) + "\n");
}

function weekLabel(world: WorldState): string {
  return `y${world.year}w${String(world.calendar?.currentWeek ?? 0).padStart(2, "0")}`;
}

function stampFor(world: WorldState, probeDay: number) {
  return {
    simWeek: Math.floor((probeDay - 1) / 7) + 1,
    probeDay,
    year: world.year,
    week: world.week,
    label: weekLabel(world),
  };
}

// ─── measurement state ───

interface HeyaPrior {
  present: boolean;
  complianceState: string;
  targetIntensityBias: string | undefined;
  transitionProgress: number | undefined;
  oyakataId: string | undefined;
  shiftDiag: number;
}

interface OpenEpisode {
  episodeId: string;
  heyaId: string;
  heyaName: string;
  entry: ReturnType<typeof stampFor>;
  entryFields: Record<string, unknown>;
}

const priorHeyas = new Map<string, HeyaPrior>();
const openEpisodes = new Map<string, OpenEpisode>();
let bufferedEpisodeRows: unknown[] = [];
let bufferedTransitionRows: unknown[] = [];

function shiftDiagFor(heyaId: string): number {
  return TRAINING_CULTURE_DIAG[`regime_shift_initiated::${heyaId}`] ?? 0;
}

function snapshotPrior(world: WorldState): void {
  priorHeyas.clear();
  for (const [heyaId, heya] of world.heyas) {
    priorHeyas.set(heyaId, {
      present: true,
      complianceState: heya.welfareState?.complianceState ?? "unknown",
      targetIntensityBias: heya.trainingPhilosophy?.targetIntensityBias,
      transitionProgress: heya.trainingPhilosophy?.transitionProgress,
      oyakataId: heya.oyakataId,
      shiftDiag: shiftDiagFor(heyaId),
    });
  }
}

/** Exact probe-sanction-trap entry-cause signature. */
function entryCauseSignature(world: WorldState, heya: Heya): {
  signature: string;
  negligenceCount: number;
  seriousInjuryCount: number;
} {
  const { seriousCount, negligenceCount } = computeInjuryPressure(world, heya);
  const causes: string[] = [];
  if (negligenceCount > 0) causes.push(`negligence(${negligenceCount})`);
  if (seriousCount > 0) causes.push(`serious(${seriousCount})`);
  if ((heya.scandalScore ?? 0) >= SCANDAL_WELFARE_THRESHOLD) {
    causes.push(`scandal(${Math.round(heya.scandalScore ?? 0)})`);
  }
  return {
    signature: causes.length > 0 ? causes.join("+") : "NONE-VISIBLE(environmental?)",
    negligenceCount,
    seriousInjuryCount: seriousCount,
  };
}

/** Effective intensity bias — the exact decideTrainingIntensity decision
 *  rule: the transition target leads only when present and progress has
 *  reached TRANSITION_TARGET_LEAD_PROGRESS. */
function effectiveBias(heya: Heya): string {
  const phil = heya.trainingPhilosophy;
  if (!phil) return "missing";
  if (
    phil.transitionProgress != null &&
    phil.transitionProgress >= TRANSITION_TARGET_LEAD_PROGRESS &&
    phil.targetIntensityBias
  ) {
    return phil.targetIntensityBias;
  }
  return phil.intensityBias ?? "missing";
}

function captureEntryFields(world: WorldState, heya: Heya): Record<string, unknown> {
  const cause = entryCauseSignature(world, heya);
  const phil = heya.trainingPhilosophy;
  const occupant = heya.oyakataId != null ? world.oyakata.get(heya.oyakataId) : undefined;
  return {
    entryCause: cause.signature,
    intensityBiasAtEntry: phil?.intensityBias ?? "missing",
    targetIntensityBiasAtEntry: phil?.targetIntensityBias ?? "none",
    transitionProgressAtEntry: phil?.transitionProgress ?? null,
    effectiveIntensityBiasAtEntry: effectiveBias(heya),
    intensityDriftAtEntry: phil?.intensityDrift ?? 0,
    practiceIntensityAtEntry:
      world.training?.heyaStates?.get(heya.id)?.activeProfile?.intensity ?? "missing",
    negligenceCount: cause.negligenceCount,
    seriousInjuryCount: cause.seriousInjuryCount,
    scandalScoreAtEntry: heya.scandalScore ?? 0,
    oyakataArchetypeAtEntry: occupant?.archetype ?? null,
    // null when the occupying oyakata record is missing — never false-as-unknown
    oyakataIsCaretakerAtEntry: occupant == null ? null : (occupant.isCaretaker ?? false),
    yearsInChargeAtEntry: occupant == null ? null : occupant.yearsInCharge,
    fundsAtEntry: heya.funds ?? 0,
    runwayAtEntry: heya.runwayBand ?? "unknown",
  };
}

// ─── daily observer ───

function scanDaily(world: WorldState, probeDay: number): void {
  const simWeek = Math.floor((probeDay - 1) / 7) + 1;

  for (const [heyaId, heya] of world.heyas) {
    const prior = priorHeyas.get(heyaId);
    const complianceState = heya.welfareState?.complianceState ?? "unknown";
    const wasSanctioned = prior?.complianceState === "sanctioned";
    const isSanctioned = complianceState === "sanctioned";

    // ── sanction episode detection ──
    if (isSanctioned && !wasSanctioned && !openEpisodes.has(heyaId)) {
      // Daily transition into sanctioned. A heya first observed already
      // sanctioned (prior absent — mid-run creation edge) is treated as an
      // entry rather than silently lost funnel evidence.
      const entry = stampFor(world, probeDay);
      const episodeId = `${heyaId}:${probeDay}`;
      const entryFields = captureEntryFields(world, heya);
      openEpisodes.set(heyaId, {
        episodeId,
        heyaId,
        heyaName: heya.name,
        entry,
        entryFields,
      });
      bufferedEpisodeRows.push({
        schemaVersion: 1,
        kind: "sanction_episode",
        seed,
        heyaId,
        heyaName: heya.name,
        episodeId,
        episodeEvent: "opened",
        emissionSimWeek: simWeek,
        emissionProbeDay: probeDay,
        entry,
        exit: null,
        terminalState: "open",
        removal: null,
        durationWeeks: null,
        durationDays: null,
        ...entryFields,
      });
    } else if (!isSanctioned && wasSanctioned && openEpisodes.has(heyaId)) {
      const open = openEpisodes.get(heyaId);
      if (!open) continue;
      const exit = stampFor(world, probeDay);
      bufferedEpisodeRows.push({
        schemaVersion: 1,
        kind: "sanction_episode",
        seed,
        heyaId,
        heyaName: open.heyaName,
        episodeId: open.episodeId,
        episodeEvent: "exited",
        emissionSimWeek: simWeek,
        emissionProbeDay: probeDay,
        entry: open.entry,
        exit,
        terminalState: "exited",
        removal: null,
        durationWeeks: exit.simWeek - open.entry.simWeek,
        durationDays: exit.probeDay - open.entry.probeDay,
        ...open.entryFields,
      });
      openEpisodes.delete(heyaId);
    }

    // ── culture transition-start detection ──
    const phil = heya.trainingPhilosophy;
    const targetNow = phil?.targetIntensityBias;
    const progressNow = phil?.transitionProgress;
    if (prior?.present) {
      const targetPrior = prior.targetIntensityBias;
      const progressPrior = prior.transitionProgress;
      let detectionKind: "appeared" | "target_changed" | "progress_reset" | null = null;
      if (targetNow !== undefined && targetPrior === undefined) {
        detectionKind = "appeared";
      } else if (
        targetNow !== undefined &&
        targetPrior !== undefined &&
        targetNow !== targetPrior
      ) {
        detectionKind = "target_changed";
      } else if (
        targetNow !== undefined &&
        targetPrior !== undefined &&
        targetNow === targetPrior &&
        progressNow === 0 &&
        progressPrior !== undefined &&
        progressPrior > 0
      ) {
        detectionKind = "progress_reset";
      }

      if (detectionKind !== null) {
        const oyakataChanged = heya.oyakataId !== prior.oyakataId;
        const diagNow = shiftDiagFor(heyaId);
        const diagDelta = diagNow - prior.shiftDiag;
        const occupant = heya.oyakataId != null ? world.oyakata.get(heya.oyakataId) : undefined;
        const origin =
          oyakataChanged && diagDelta > 0
            ? "ambiguous"
            : oyakataChanged
              ? "succession"
              : diagDelta > 0
                ? "emergence"
                : "ambiguous";
        bufferedTransitionRows.push({
          schemaVersion: 1,
          kind: "transition_start",
          seed,
          heyaId,
          detectedDay: probeDay,
          detectedWeek: simWeek,
          detectionKind,
          priorIntensityBias: phil?.intensityBias ?? null,
          priorTargetIntensityBias: targetPrior ?? null,
          targetIntensityBias: targetNow,
          oyakataChangedSincePriorObservation: oyakataChanged,
          cultureShiftDiagDelta: diagDelta,
          origin,
          oyakataArchetype: occupant?.archetype ?? null,
          oyakataIsCaretaker: occupant == null ? null : (occupant.isCaretaker ?? false),
          yearsInCharge: occupant == null ? null : occupant.yearsInCharge,
        });
      }
    }
  }

  // ── stable removal while an episode is open ──
  for (const [heyaId, open] of [...openEpisodes]) {
    if (world.heyas.has(heyaId)) continue;
    const removal = stampFor(world, probeDay);
    bufferedEpisodeRows.push({
      schemaVersion: 1,
      kind: "sanction_episode",
      seed,
      heyaId,
      heyaName: open.heyaName,
      episodeId: open.episodeId,
      episodeEvent: "stable_removed",
      emissionSimWeek: simWeek,
      emissionProbeDay: probeDay,
      entry: open.entry,
      exit: null,
      terminalState: "stable_removed",
      removal,
      durationWeeks: removal.simWeek - open.entry.simWeek,
      durationDays: removal.probeDay - open.entry.probeDay,
      ...open.entryFields,
    });
    openEpisodes.delete(heyaId);
  }

  // Roll the prior snapshot forward to this observation.
  snapshotPrior(world);
}

// ─── weekly row assembly ───

function percentile(sortedAsc: number[], q: number): number {
  if (sortedAsc.length === 0) return 0;
  return sortedAsc[Math.floor((sortedAsc.length - 1) * q)];
}

function weeklyRow(world: WorldState, simWeek: number, probeDay: number, flow: {
  entries: number;
  exits: number;
  entriesCum: number;
  exitsCum: number;
}) {
  const compliance = { compliant: 0, watch: 0, investigation: 0, sanctioned: 0, unknown: 0 };
  const biasCounts = { grueling: 0, moderate: 0, scientific: 0, missing: 0 };
  const activeIntensity = { conservative: 0, balanced: 0, intensive: 0, punishing: 0, missing: 0 };
  const drifts: number[] = [];
  const absDrifts: number[] = [];
  let driftMissing = 0;
  let inTransition = 0;
  let activeOyakataCount = 0;
  let caretakerCount = 0;
  let nonCaretakerCount = 0;
  let traditionalistNonCaretaker = 0;

  for (const [, heya] of world.heyas) {
    const cs = heya.welfareState?.complianceState ?? "unknown";
    if (cs === "compliant" || cs === "watch" || cs === "investigation" || cs === "sanctioned") {
      compliance[cs]++;
    } else {
      compliance.unknown++;
    }

    const phil = heya.trainingPhilosophy;
    const bias = phil?.intensityBias;
    if (bias === "grueling" || bias === "moderate" || bias === "scientific") {
      biasCounts[bias]++;
    } else {
      biasCounts.missing++;
    }

    if (phil?.transitionProgress !== undefined) inTransition++;

    const drift = phil?.intensityDrift;
    if (drift === undefined || !Number.isFinite(drift)) {
      driftMissing++;
      drifts.push(0); // missing contributes exactly 0 — production read semantics
      absDrifts.push(0);
    } else {
      drifts.push(drift);
      absDrifts.push(Math.abs(drift));
    }

    const intensity = world.training?.heyaStates?.get(heya.id)?.activeProfile?.intensity;
    if (
      intensity === "conservative" ||
      intensity === "balanced" ||
      intensity === "intensive" ||
      intensity === "punishing"
    ) {
      activeIntensity[intensity]++;
    } else {
      activeIntensity.missing++;
    }

    // "Active oyakata" means exactly the oyakataId occupant of a heya present
    // in world.heyas. A dangling/missing occupant record cannot be classified
    // and is excluded from both share denominators — never false-as-unknown.
    const occupant = heya.oyakataId != null ? world.oyakata.get(heya.oyakataId) : undefined;
    if (occupant != null) {
      activeOyakataCount++;
      const caretaker = occupant.isCaretaker ?? false;
      if (caretaker) {
        caretakerCount++;
      } else {
        nonCaretakerCount++;
        if (occupant.archetype === "traditionalist") traditionalistNonCaretaker++;
      }
    }
  }

  drifts.sort((a, b) => a - b);
  absDrifts.sort((a, b) => a - b);
  const driftMean = drifts.length > 0 ? drifts.reduce((a, b) => a + b, 0) / drifts.length : 0;
  const driftAbsMean = absDrifts.length > 0 ? absDrifts.reduce((a, b) => a + b, 0) / absDrifts.length : 0;

  // League injury prevalence — exact probe-sanction-trap construction:
  // severity buckets use injured || injuryStatus.isInjured; phantom overlaps.
  let minor = 0;
  let moderate = 0;
  let serious = 0;
  let phantom = 0;
  for (const id of world.activeRikishiIds) {
    const ri = world.rikishi.get(id);
    if (!ri) continue;
    if (!ri.injured && ri.injuryStatus?.isInjured) phantom++;
    const isInjured = ri.injured || ri.injuryStatus?.isInjured;
    if (!isInjured) continue;
    const sev = ri.injuryStatus?.severity ?? "minor";
    if (sev === "serious") serious++;
    else if (sev === "moderate") moderate++;
    else minor++;
  }

  return {
    schemaVersion: 1,
    kind: "weekly",
    seed,
    simWeek,
    probeDay,
    year: world.year,
    week: world.week,
    label: weekLabel(world),
    phase: world.cyclePhase,
    activeHeyas: world.heyas.size,
    compliance,
    flow,
    culture: {
      inTransition,
      driftMean,
      driftAbsMean,
      driftP10: percentile(drifts, 0.1),
      driftP50: percentile(drifts, 0.5),
      driftP90: percentile(drifts, 0.9),
      driftAbsP90: percentile(absDrifts, 0.9),
      driftMissing,
      biasCounts,
      traditionalistShare: nonCaretakerCount === 0 ? 0 : traditionalistNonCaretaker / nonCaretakerCount,
      caretakerShare: activeOyakataCount === 0 ? 0 : caretakerCount / activeOyakataCount,
    },
    activeIntensity,
    injuries: { minor, moderate, serious, phantom },
    activeRikishi: world.activeRikishiIds.size,
  };
}

// ─── main loop ───

async function main() {
  let world: WorldState = await setupSimWorld(seed);
  console.log(`═══ CULTURE-MATURITY PROBE (${years} years, seed ${seed}) ═══`);
  console.log(`initial heyas: ${world.heyas.size}`);

  // Genesis carries no in-progress transitions — a target already present in
  // the untouched world is a hard instrumentation/production anomaly.
  for (const [, heya] of world.heyas) {
    if (heya.trainingPhilosophy?.targetIntensityBias !== undefined) {
      throw new Error(
        `instrumentation anomaly: genesis heya ${heya.id} carries targetIntensityBias — ` +
          `genesis must mint philosophies without in-progress transitions`
      );
    }
  }
  // The untouched genesis snapshot is the prior state for observation day 1,
  // so first-day/week starts are not invisible.
  snapshotPrior(world);

  let probeDay = 0;
  const onDay = (w: WorldState) => {
    probeDay++;
    scanDaily(w, probeDay);
  };

  let prevEntries = WELFARE_DIAG.sanctioned_entries ?? 0;
  let prevExits = WELFARE_DIAG.sanctions_lifted ?? 0;
  const cumEntries0 = prevEntries;
  const cumExits0 = prevExits;

  const totalWeeks = years * WEEKS_PER_YEAR;
  for (let w = 0; w < totalWeeks; w++) {
    world = advanceDaysFaithful(world, 7, { onDay });
    const simWeek = w + 1;

    // Weekly forced GC — behavior-transparent (no WeakRef/FinalizationRegistry
    // semantics anywhere in the engine; WeakMap caches recompute). The memprobe
    // experiment (scratch/memprobe.jsonl) showed this halves probe RSS: JSC
    // ratchets heap capacity to the high-water mark and never returns it, so
    // collecting weekly keeps the mark near live state. 10y feasibility
    // depends on it. (Bun.gc is untyped under the repo's node-types tsconfig,
    // hence the globalThis access.)
    (globalThis as { Bun?: { gc: (force: boolean) => void } }).Bun?.gc(true);

    // Flush buffered event rows immediately before the containing weekly row
    // — the weekly row is the artifact watermark.
    for (const row of bufferedEpisodeRows) emit(episodesPath, row);
    for (const row of bufferedTransitionRows) emit(transitionsPath, row);
    bufferedEpisodeRows = [];
    bufferedTransitionRows = [];

    const nowEntries = WELFARE_DIAG.sanctioned_entries ?? 0;
    const nowExits = WELFARE_DIAG.sanctions_lifted ?? 0;
    const flow = {
      entries: nowEntries - prevEntries,
      exits: nowExits - prevExits,
      entriesCum: nowEntries - cumEntries0,
      exitsCum: nowExits - cumExits0,
    };
    prevEntries = nowEntries;
    prevExits = nowExits;

    emit(weeklyPath, weeklyRow(world, simWeek, probeDay, flow));

    if (simWeek % 52 === 0) {
      console.log(
        `year ${simWeek / 52}: heyas=${world.heyas.size} flow +${flow.entriesCum}/−${flow.exitsCum} ` +
          `probeDay=${probeDay} rss=${Math.round(process.memoryUsage().rss / 1024 / 1024)}MiB`
      );
    }

    // Memory guard — after the row is complete, never mid-write.
    if (process.memoryUsage().rss > RSS_LIMIT_BYTES) {
      console.error(`RSS budget exceeded at simWeek ${simWeek} — exiting 42 with valid prefix artifact`);
      process.exit(42);
    }
  }

  // Graceful end: episodes still open in a live heya receive open_at_end
  // terminal snapshots; in a killed prefix their latest row remains "open",
  // which is valid censored evidence.
  const endStamp = stampFor(world, probeDay);
  for (const [, open] of openEpisodes) {
    emit(episodesPath, {
      schemaVersion: 1,
      kind: "sanction_episode",
      seed,
      heyaId: open.heyaId,
      heyaName: open.heyaName,
      episodeId: open.episodeId,
      episodeEvent: "open_at_end",
      emissionSimWeek: endStamp.simWeek,
      emissionProbeDay: endStamp.probeDay,
      entry: open.entry,
      exit: null,
      terminalState: "open_at_end",
      removal: null,
      durationWeeks: null,
      durationDays: null,
      ...open.entryFields,
    });
  }
  console.log(`done — ${totalWeeks} weeks, probeDay ${probeDay}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
