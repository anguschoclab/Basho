/**
 * moodTransitions.ts — C8 mood transition function (exact canon contract).
 *
 * Mood is recomputed at the start of each review from the current mood +
 * drivers, never freely assigned. Two layers:
 *
 *  1. `applyMoodTransition` — the pure transition math. Pressure accrual
 *     exact, decay exact (all pressures −1 per review, floor 0), threshold
 *     exact (highest pressure ≥ 3 becomes active, ties to incumbent),
 *     ladder exact (one step toward content per review), volatility scaling
 *     exact, vendetta/obsessed exact. Fully deterministic given the driver
 *     list — no world access, no RNG.
 *
 *  2. `collectMoodDrivers` — the world-scanning layer that produces this
 *     review's driver signals. State-driven drivers (runway, sanctions,
 *     succession imminence, star losing streak, rehabilitation) fire every
 *     review while true; event-driven drivers (rival bouts, yusho outcomes,
 *     scandal events) fire exactly once per event through the scan cursors
 *     persisted in MoodState.
 *
 * Mood affects weighting only — never legality, never trait mutation. The
 * consumption side already lives in policyProfile.ts (attentionBudget −1
 * anxious/defeated; trainingRiskPosture +0.15 furious/obsessed;
 * metaReactivity ±0.2 inspired/defeated) — this module is the missing
 * write side.
 */

import type { Heya } from "@/engine/types/heya";
import type { Oyakata, OyakataArchetype, OyakataMood, ManagerTraits } from "@/engine/types/oyakata";
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { RunwayBand } from "@/engine/types/narrative";
import type { FinanceTrajectory } from "@/engine/npc/cognition/stateAssessment";

import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";

/** The activation bar — highest pressure at or above this becomes active mood. */
export const MOOD_PRESSURE_THRESHOLD = 3;

/** Per-mood pressure accumulator + vendetta/scan bookkeeping (hidden state). */
export interface MoodState {
  /** accumulator per target mood — decays by 1 per review, floor 0 */
  pressures: Partial<Record<OyakataMood, number>>;
  /** consecutive reviews with furious pressure ≥ 4 against the same rival */
  furiousStreakCount: number;
  /** the rival feeding the current furious streak (heyaId) */
  vendettaRivalKey?: string;
  /** event-scan cursors — events before these fired already */
  scan?: {
    /** bashoKey of the ACTIVE basho the bout scan last covered */
    bashoKey?: string;
    /** day within that basho the bout scan last covered */
    day?: number;
    /** bashoKey of the last completed basho whose outcome drivers fired —
     *  yusho/jun-yusho fire exactly once per basho */
    outcomesBashoKey?: string;
  };
}

export function emptyMoodState(): MoodState {
  return { pressures: {}, furiousStreakCount: 0 };
}

/** One canonical driver row — the exact input to pressure accrual. */
export interface MoodDriver {
  kind:
    | "runway_desperate"
    | "runway_critical"
    | "lost_to_grudged_rival"
    | "won_against_grudged_rival"
    | "yusho_won"
    | "yusho_lost_senshuraku"
    | "scandal_major"
    | "sanctioned_or_probation"
    | "succession_imminent"
    | "star_losing_streak"
    | "rehabilitating";
  targetMood: OyakataMood;
  /** driver-table magnitude BEFORE volatility scaling */
  rawPressure: number;
  /** the rival heya key for rival-sourced drivers — keys the vendetta streak */
  rivalKey?: string;
}

export interface MoodTransitionInput {
  drivers: MoodDriver[];
  priorState: MoodState;
  currentMood: OyakataMood;
  traits: Pick<ManagerTraits, "riskTolerance" | "patience">;
  archetype: OyakataArchetype;
}

export interface MoodTransitionResult {
  mood: OyakataMood;
  state: MoodState;
  driversFired: Array<{ kind: MoodDriver["kind"]; targetMood: OyakataMood; scaledPressure: number }>;
}

/**
 * Volatility scaling, exact per canon: pressure gains ×(0.5 + riskTolerance)
 * for gamblers (capped ×1.5, unrounded), then ×0.75 ROUNDED when
 * patience ≥ 0.7 (traditionalist/nurturer stability). Both apply in sequence
 * when both hold — the rules are independent canon clauses.
 */
export function scalePressure(
  raw: number,
  traits: Pick<ManagerTraits, "riskTolerance" | "patience">,
  archetype: OyakataArchetype
): number {
  let scaled = raw;
  if (archetype === "gambler") {
    scaled = scaled * Math.min(1.5, 0.5 + traits.riskTolerance);
  }
  if (traits.patience >= 0.7) {
    scaled = Math.round(scaled * 0.75);
  }
  return scaled;
}

/** One ladder step toward content — the exact drift table. */
export function ladderStepDown(mood: OyakataMood): OyakataMood {
  switch (mood) {
    case "furious":
    case "obsessed":
      return "frustrated";
    case "frustrated":
    case "anxious":
    case "inspired":
    case "determined":
      return "content";
    case "defeated":
      return "frustrated";
    default:
      return "content";
  }
}

/**
 * The pure transition: decay → accrual → vendetta bookkeeping → activation.
 * Deterministic; the same inputs always produce the same transition.
 */
export function applyMoodTransition(input: MoodTransitionInput): MoodTransitionResult {
  const { drivers, priorState, currentMood, traits, archetype } = input;
  const pressures: Partial<Record<OyakataMood, number>> = {};

  // Defensive normalization — memory is an opaque serialized blob and the
  // zero-pressure representation omits empty substructures, so a persisted
  // or partially-written state can reach here with missing fields. A crash
  // here kills the whole weekly NPC phase silently (the pipeline swallows
  // phase errors) — the L6 freeze defect. Missing pressure reads as zero.
  const priorPressures = priorState.pressures ?? {};
  const priorStreak = priorState.furiousStreakCount ?? 0;
  const priorVendettaKey = priorState.vendettaRivalKey;

  // 1. decay — every pressure −1, floor 0.
  for (const [mood, value] of Object.entries(priorPressures) as Array<[OyakataMood, number]>) {
    const decayed = Math.max(0, value - 1);
    if (decayed > 0) pressures[mood] = decayed;
  }

  // 2. accrual — scaled driver pressure onto the decayed accumulator.
  const driversFired: MoodTransitionResult["driversFired"] = [];
  for (const d of drivers) {
    if (d.rawPressure <= 0) continue;
    const scaled = scalePressure(d.rawPressure, traits, archetype);
    if (scaled <= 0) continue;
    pressures[d.targetMood] = (pressures[d.targetMood] ?? 0) + scaled;
    driversFired.push({ kind: d.kind, targetMood: d.targetMood, scaledPressure: scaled });
  }

  // 3. vendetta bookkeeping — the furious streak counts consecutive reviews
  // with furious pressure ≥ 4 against the SAME rival. A different rival or a
  // sub-threshold review resets the streak.
  const furiousPressure = pressures.furious ?? 0;
  const furiousRival = drivers.find((d) => d.targetMood === "furious" && d.rivalKey)?.rivalKey;
  let furiousStreakCount = priorStreak;
  let vendettaRivalKey = priorVendettaKey;
  if (furiousPressure >= 4) {
    if (furiousRival && furiousRival === vendettaRivalKey) {
      furiousStreakCount += 1;
    } else if (furiousRival) {
      // new or switched vendetta target — the streak restarts at 1.
      furiousStreakCount = 1;
      vendettaRivalKey = furiousRival;
    } else {
      // pressure persists without a fresh rival driver — the streak holds
      // only if the prior vendetta is still the live one (decay-only carry).
      if (vendettaRivalKey) furiousStreakCount += 1;
    }
  } else {
    furiousStreakCount = 0;
    vendettaRivalKey = undefined;
  }

  const state: MoodState = {
    pressures,
    furiousStreakCount,
    vendettaRivalKey,
    scan: priorState.scan,
  };

  // 4. activation — highest pressure ≥ threshold wins; ties to incumbent.
  // Obsessed entry overrides everything when the vendetta streak completes.
  let bestMood: OyakataMood | undefined;
  let bestPressure = 0;
  for (const [mood, value] of Object.entries(pressures) as Array<[OyakataMood, number]>) {
    if (value >= MOOD_PRESSURE_THRESHOLD) {
      if (!bestMood || value > bestPressure || (value === bestPressure && mood === currentMood)) {
        bestMood = mood;
        bestPressure = value;
      }
    }
  }

  let mood: OyakataMood;
  if (furiousStreakCount >= 3) {
    mood = "obsessed";
  } else if (bestMood) {
    // incumbent tie-breaking: if the incumbent is itself at threshold with
    // pressure equal to the best, it holds.
    const incumbentPressure = pressures[currentMood] ?? 0;
    if (
      incumbentPressure >= MOOD_PRESSURE_THRESHOLD &&
      incumbentPressure === bestPressure &&
      currentMood !== "obsessed" &&
      currentMood !== "content"
    ) {
      mood = currentMood;
    } else {
      mood = bestMood;
    }
  } else {
    // no pressure at threshold — drift one ladder step toward content.
    mood = ladderStepDown(currentMood);
  }

  return { mood, state, driversFired };
}

// === Driver collection — the world-scanning layer ===========================

export interface MoodDriverContext {
  financeBand: RunwayBand;
  financeTrajectory: FinanceTrajectory;
  /** grudged rival stables as heya ids (grudges may name heyas or oyakatas) */
  grudgedHeyaIds: Set<Id>;
  /** scandal event majors since the scan cursor, counted by the caller's query */
  scandalMajorThisWindow: boolean;
}

/**
 * Resolve the heya's star sekitori — the highest-ranked salaried rikishi
 * whose losing streak keys the frustration driver.
 */
function starSekitoriId(world: WorldState, heya: Heya): Id | undefined {
  let best: Id | undefined;
  let bestRank = Infinity;
  for (const rid of heya.rikishiIds ?? []) {
    const r = world.rikishi.get(rid);
    if (!r || r.isRetired) continue;
    const info = RANK_HIERARCHY[r.rank];
    if (!info?.isSekitori) continue;
    const tier = info.tier ?? 999; // tier 1 = yokozuna — lower is higher-ranked
    if (tier < bestRank) {
      bestRank = tier;
      best = rid;
    }
  }
  return best;
}

/**
 * Consecutive losing basho for the star — count backwards through the
 * persistent history index while records show a make-koshi (wins below the
 * kachi-koshi threshold for the rank that basho).
 */
export function consecutiveStarLosingBasho(world: WorldState, starId: Id): number {
  const entries = world.history.historyIndex?.rikishi?.[starId];
  if (!entries || entries.length === 0) return 0;
  let streak = 0;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.wins === undefined) break;
    // sekitori divisions both fight 15 bouts — the kachi-koshi bar is 8
    // uniformly for the salaried ranks this driver scans.
    if ((e.wins ?? 0) < 8) streak++;
    else break;
  }
  return streak;
}

/**
 * Collect this review's mood drivers. Event-driven drivers use the scan
 * cursors in priorState so each trigger fires exactly once; state-driven
 * drivers fire every review while the condition holds.
 */
export function collectMoodDrivers(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  priorState: MoodState | undefined,
  ctx: MoodDriverContext
): { drivers: MoodDriver[]; scan: NonNullable<MoodState["scan"]> } {
  const drivers: MoodDriver[] = [];
  const scan: NonNullable<MoodState["scan"]> = { ...(priorState?.scan ?? {}) };

  // --- state-driven ------------------------------------------------------

  if (ctx.financeBand === "desperate") {
    drivers.push({ kind: "runway_desperate", targetMood: "anxious", rawPressure: 3 });
  } else if (ctx.financeBand === "critical") {
    drivers.push({ kind: "runway_critical", targetMood: "anxious", rawPressure: 1 });
  }

  if (heya.governanceStatus === "sanctioned" || heya.governanceStatus === "probation") {
    drivers.push({ kind: "sanctioned_or_probation", targetMood: "defeated", rawPressure: 3 });
  }

  // succession within 2 years — retirement age 65, canon keys age ≥ 63.
  if ((oyakata.age ?? 0) >= 63) {
    drivers.push({ kind: "succession_imminent", targetMood: "determined", rawPressure: 1 });
  }

  // star losing streak — 3+ consecutive make-koshi for the top sekitori.
  const starId = starSekitoriId(world, heya);
  if (starId && consecutiveStarLosingBasho(world, starId) >= 3) {
    drivers.push({ kind: "star_losing_streak", targetMood: "frustrated", rawPressure: 2 });
  }

  // rehabilitating — improving trajectory + compliance restored. Gated on
  // the mood being one recovery applies TO (anxious/defeated) — otherwise
  // every healthy heya would pin determined permanently, which is not the
  // canon's recovery-arcs meaning.
  const currentMood = oyakata.mood ?? "content";
  if (
    ctx.financeTrajectory === "improving" &&
    heya.governanceStatus === "good_standing" &&
    (currentMood === "anxious" || currentMood === "defeated")
  ) {
    drivers.push({ kind: "rehabilitating", targetMood: "determined", rawPressure: 2 });
  }

  // --- event-driven: rival bouts since the scan cursor --------------------
  // Any rikishi-level bout against a grudged rival stable. Wins inspire;
  // losses enrage scaled by rivalrySensitivity (canon: +2 × sensitivity,
  // rounded — the scaling is part of the driver magnitude itself).
  const basho = world.competition.basho;
  if (basho && ctx.grudgedHeyaIds.size > 0) {
    const bashoKey = `${basho.year ?? world.year}-${basho.bashoName}`;
    const cursorDay = scan.bashoKey === bashoKey ? scan.day ?? 0 : 0;
    let maxNewDay = cursorDay;
    const heyaRikishi = new Set(heya.rikishiIds ?? []);
    for (const match of basho.matches ?? []) {
      if (!match.result || (match.day ?? 0) <= cursorDay) continue;
      const winnerId = match.result.winnerRikishiId;
      const loserId =
        match.eastRikishiId === winnerId ? match.westRikishiId : match.eastRikishiId;
      const winnerR = world.rikishi.get(winnerId);
      const loserR = world.rikishi.get(loserId);
      if (!winnerR || !loserR) continue;
      const winnerOurs = heyaRikishi.has(winnerId);
      const loserOurs = heyaRikishi.has(loserId);
      if (winnerOurs === loserOurs) continue; // not our bout
      const opponent = winnerOurs ? loserR : winnerR;
      if (!ctx.grudgedHeyaIds.has(opponent.heyaId)) continue;
      if ((match.day ?? 0) > maxNewDay) maxNewDay = match.day ?? 0;
      if (winnerOurs) {
        drivers.push({ kind: "won_against_grudged_rival", targetMood: "inspired", rawPressure: 2 });
      } else {
        drivers.push({
          kind: "lost_to_grudged_rival",
          targetMood: "furious",
          rawPressure: Math.round(2 * (oyakata.rivalrySensitivity ?? 0.5)),
          rivalKey: opponent.heyaId,
        });
      }
    }
    scan.bashoKey = bashoKey;
    scan.day = Math.max(scan.day ?? 0, maxNewDay);
  }

  // --- event-driven: completed-basho outcomes, fired exactly once ---------
  const index = world.history.historyIndex;
  if (index) {
    const keys = index.bashoKeys ?? [];
    const lastKey = keys[keys.length - 1];
    const summary = lastKey ? index.basho[lastKey] : undefined;
    if (summary && lastKey && lastKey !== scan.outcomesBashoKey) {
      const heyaRikishi = new Set(heya.rikishiIds ?? []);
      if (summary.yusho && heyaRikishi.has(summary.yusho)) {
        drivers.push({ kind: "yusho_won", targetMood: "inspired", rawPressure: 4 });
      }
      if (summary.junYusho?.some((id) => heyaRikishi.has(id))) {
        // canon: "yusho lost on senshuraku by heya leader" — the jun-yusho
        // (runner-up) finish is the persisted artifact of exactly that
        // near-miss; documented approximation.
        drivers.push({ kind: "yusho_lost_senshuraku", targetMood: "frustrated", rawPressure: 2 });
      }
      scan.outcomesBashoKey = lastKey;
    }
  }

  if (ctx.scandalMajorThisWindow) {
    drivers.push({ kind: "scandal_major", targetMood: "anxious", rawPressure: 2 });
  }

  return { drivers, scan };
}

/**
 * Top-level seam used by the weekly review: collect drivers, apply the
 * transition, return both the new mood and the state to persist.
 */
export function evaluateMoodForReview(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  priorState: MoodState | undefined,
  ctx: MoodDriverContext
): { mood: OyakataMood; state: MoodState; driversFired: MoodTransitionResult["driversFired"] } {
  const { drivers, scan } = collectMoodDrivers(world, heya, oyakata, priorState, ctx);
  const result = applyMoodTransition({
    drivers,
    priorState: priorState ?? emptyMoodState(),
    currentMood: oyakata.mood ?? "content",
    traits: oyakata.traits,
    archetype: oyakata.archetype,
  });
  return {
    mood: result.mood,
    state: { ...result.state, scan },
    driversFired: result.driversFired,
  };
}
