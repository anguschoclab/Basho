/**
 * holiday.ts
 * =======================================================
 * Holiday System — Constitution §6
 *
 * FM-style "go on holiday" that advances time to a boundary
 * while delegating decisions via the daily tick pipeline.
 * Deterministic: holiday-to-boundary === day-by-day advancement.
 *
 * Safety gates interrupt the holiday when configured conditions fire.
 * =======================================================
 */

import type { WorldState, CyclePhase } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { INSOLVENCY_WARNING_THRESHOLD } from "@/constants/engine/economic";
import { BASHO_FINAL_DAY } from "@/constants/engine/calendar";
import { advanceWithGates } from "@/engine/tick/advanceWithGates";
import { queryEvents } from "@/engine/events/events";
import { getHeya, getRikishi } from "@/engine/core/queries";
import { endBasho } from "@/engine/core/world";
import { countsAsForeign } from "@/engine/utils/citizenshipUtils";
import { FOREIGN_RIKISHI_LIMIT_PER_HEYA } from "@/constants/engine/recruitment";

// ============================================================================
// TYPES
// ============================================================================

/** Type representing holiday target. */
export type HolidayTarget =
  "nextDay" | "nextWeek" | "nextBashoDay1" | "endOfBasho" | "postBasho" | "nextMonth";

/** Type representing safety gate. */
export type SafetyGate =
  | "topRikishiInjury"
  | "insolvencyWarning"
  | "scandalSeverity"
  | "sponsorChurn"
  | "promotionRun"
  | "loanDefault"
  | "rosterOverForeignLimit";

/** Type representing delegation policy. */
export type DelegationPolicy = "conservative" | "balanced" | "aggressive" | "roleplay";

/** Defines the structure for holiday config. */
export interface HolidayConfig {
  target: HolidayTarget;
  gates: SafetyGate[];
  delegationPolicy: DelegationPolicy;
  playerHeyaId?: string;
}

/** Defines the structure for holiday gate triggered. */
export interface HolidayGateTriggered {
  gate: SafetyGate;
  message: string; // Qualitative, no thresholds (A7.1)
  dayIndex: number;
}

/** Defines the structure for holiday result. */
export interface HolidayResult {
  daysAdvanced: number;
  gateTriggered: HolidayGateTriggered | null;
  phaseOnExit: CyclePhase;
  digest: HolidayDigest;
  reports: WorldState[];
}

/** Defines the structure for holiday digest. */
export interface HolidayDigest {
  headline: string;
  categories: HolidayDigestCategory[];
}

/** Defines the structure for holiday digest category. */
export interface HolidayDigestCategory {
  id: string;
  title: string;
  items: HolidayDigestItem[];
}

/** A digest entry — a structured reference to the source event in the log.
 *  Display text resolves render-side via resolveEventText (D4 narrative
 *  relocation: event text is never resolved worker-side). */
export interface HolidayDigestItem {
  eventId: string;
}

// ============================================================================
// SAFETY GATE EVALUATION
// ============================================================================

/**
 * Evaluates holiday safety gates in order and returns the first triggered gate.
 */
function evaluateGates(
  world: WorldState,
  gates: SafetyGate[],
  playerHeyaId: string | undefined,
  startDay: number
): HolidayGateTriggered | null {
  if (!playerHeyaId) return null;
  const heya = getHeya(world, playerHeyaId);
  if (!heya) return null;

  for (const gate of gates) {
    const triggered = checkGate(gate, world, heya, playerHeyaId, startDay);
    if (triggered) return triggered;
  }
  return null;
}

/**
 * Evaluates one holiday safety gate against the player's current stable state.
 */
function checkGate(
  gate: SafetyGate,
  world: WorldState,
  heya: Heya,
  playerHeyaId: string,
  startDay: number
): HolidayGateTriggered | null {
  const GATE_HANDLERS: Record<
    SafetyGate,
    (
      world: WorldState,
      heya: Heya,
      playerHeyaId: string,
      startDay: number
    ) => HolidayGateTriggered | null
  > = {
    topRikishiInjury: (world, heya, _playerHeyaId, _startDay) => {
      for (const rid of [...new Set(heya.rikishiIds ?? [])]) {
        const r = getRikishi(world, rid);
        if (!r) continue;
        const tier = getRankTier(r.rank);
        if (tier <= 3 && r.injured) {
          return {
            gate: "topRikishiInjury",
            message: `Critical injury reported — ${r.shikona ?? r.name ?? rid} is unable to compete.`,
            dayIndex: world.dayIndexGlobal ?? 0,
          };
        }
      }
      return null;
    },
    insolvencyWarning: (world, heya) => {
      if (heya.funds != null && heya.funds < INSOLVENCY_WARNING_THRESHOLD) {
        return {
          gate: "insolvencyWarning",
          message: "Solvency risk rising — stable finances are critically low.",
          dayIndex: world.dayIndexGlobal ?? 0,
        };
      }
      return null;
    },
    scandalSeverity: (world) => {
      const recentEvents = queryEvents(world, { limit: 20 });
      const scandal = recentEvents.find(
        (e) =>
          e.week >= (world.week ?? 0) - 1 &&
          (e.type.includes("SCANDAL") || e.category === "discipline") &&
          (e.importance === "headline" || e.importance === "major")
      );
      if (scandal) {
        return {
          gate: "scandalSeverity",
          message:
            "Governance pressure escalating — a significant disciplinary matter has emerged.",
          dayIndex: world.dayIndexGlobal ?? 0,
        };
      }
      return null;
    },
    sponsorChurn: (world) => {
      const recentEvents = queryEvents(world, { limit: 20 });
      const sponsorLoss = recentEvents.filter(
        (e) =>
          e.week >= (world.week ?? 0) - 1 && e.category === "sponsor" && e.type.includes("LOST")
      );
      if (sponsorLoss.length >= 2) {
        return {
          gate: "sponsorChurn",
          message: "Sponsor confidence wavering — multiple partnerships under review.",
          dayIndex: world.dayIndexGlobal ?? 0,
        };
      }
      return null;
    },
    promotionRun: (world, heya) => {
      for (const rid of [...new Set(heya.rikishiIds ?? [])]) {
        const r = getRikishi(world, rid);
        if (!r) continue;
        if ((r.currentBashoWins ?? 0) >= 12 && getRankTier(r.rank) <= 4) {
          return {
            gate: "promotionRun",
            message: `Promotion momentum — ${r.shikona ?? r.name ?? rid} is on a remarkable tournament run.`,
            dayIndex: world.dayIndexGlobal ?? 0,
          };
        }
      }
      return null;
    },
    loanDefault: (world, heya) => {
      if (heya.funds != null && heya.funds < 0) {
        return {
          gate: "loanDefault",
          message: "Financial emergency — stable has entered negative funds territory.",
          dayIndex: world.dayIndexGlobal ?? 0,
        };
      }
      return null;
    },
    rosterOverForeignLimit: (world, heya) => {
      let foreignCount = 0;
      for (const rid of new Set(heya.rikishiIds ?? [])) {
        const r = getRikishi(world, rid);
        if (r && !r.isRetired && countsAsForeign(r, world.year)) foreignCount++;
      }
      if (foreignCount > FOREIGN_RIKISHI_LIMIT_PER_HEYA) {
        return {
          gate: "rosterOverForeignLimit",
          message: "Governance alert — roster exceeds the foreign wrestler quota.",
          dayIndex: world.dayIndexGlobal ?? 0,
        };
      }
      return null;
    },
  };

  const handler = GATE_HANDLERS[gate];
  return handler ? handler(world, heya, playerHeyaId, startDay) : null;
}

/**
 * Maps a rank label to the coarse tier ordering used by safety gates.
 */
function getRankTier(rank?: string): number {
  if (!rank) return 999;
  const r = rank.toLowerCase();
  if (r === "yokozuna") return 1;
  if (r === "ozeki") return 2;
  if (r === "sekiwake") return 3;
  if (r === "komusubi") return 4;
  if (r.startsWith("maegashira")) return 5;
  return 10;
}

// ============================================================================
// TARGET RESOLUTION — how many days to advance
// ============================================================================

/**
 * Resolves a holiday target into the number of days to advance.
 */
function computeTargetDays(world: WorldState, target: HolidayTarget): number {
  const TARGET_DAYS: Record<HolidayTarget, (world: WorldState) => number> = {
    nextDay: () => 1,
    nextWeek: () => 7,
    nextMonth: () => 30,
    nextBashoDay1: (world) => {
      const phase = world.cyclePhase;
      if (phase === "active_basho") return 0;
      const interimRemaining = world.runtime.interimDaysRemaining ?? 0;
      const preBashoDays = phase === "pre_basho" ? (world.runtime.interimDaysRemaining ?? 7) : 0;
      if (phase === "interim") return interimRemaining + 7;
      if (phase === "pre_basho") return preBashoDays;
      if (phase === "post_basho") return (world.runtime.postBashoDays ?? 7) + 42 + 7;
      return 42;
    },
    endOfBasho: (world) => {
      const phase = world.cyclePhase;
      if (phase === "active_basho" && world.competition.basho) {
        // currentBasho.day is the next UNPLAYED day — from day 14 two ticks
        // remain (14 and 15), from senshuraku one. `15 - day` undercounted
        // by one, so a holiday from day 15 computed 0 and never advanced.
        const remaining = BASHO_FINAL_DAY - (world.competition.basho.day ?? 1) + 1;
        return Math.max(0, remaining);
      }
      const toBasho = TARGET_DAYS.nextBashoDay1(world);
      return toBasho + 15;
    },
    postBasho: (world) => TARGET_DAYS.endOfBasho(world) + 7,
  };

  const resolver = TARGET_DAYS[target];
  return resolver ? resolver(world) : 0;
}

// ============================================================================
// HOLIDAY DIGEST BUILDER
// ============================================================================

/**
 * Builds the categorized digest of events that occurred during a holiday fast-forward.
 * Exported for direct unit coverage — the digest's category/cap/week-filtering
 * logic is player-facing output shaping and must be tested against this real
 * implementation, not a replicated copy.
 */
export function buildHolidayDigest(
  world: WorldState,
  startDay: number,
  daysAdvanced: number,
  gateTriggered: HolidayGateTriggered | null
): HolidayDigest {
  const categories: HolidayDigestCategory[] = [];

  // Gather all events from the holiday period using week-based filtering
  const allEvents = world.narrative.events?.log ?? [];
  const startWeek = Math.max(0, Math.floor(startDay / 7));
  const holidayEvents = allEvents.filter((e) => e.week >= startWeek);

  const stableItems: HolidayDigestItem[] = [];
  const bashoItems: HolidayDigestItem[] = [];
  const econItems: HolidayDigestItem[] = [];
  const govItems: HolidayDigestItem[] = [];
  const historyItems: HolidayDigestItem[] = [];

  for (const e of holidayEvents) {
    if (
      stableItems.length < 8 &&
      (e.category === "welfare" || e.category === "training" || e.type.includes("STAFF"))
    ) {
      stableItems.push({ eventId: e.id });
    }
    if (
      bashoItems.length < 5 &&
      (e.category === "basho" || e.type.includes("BASHO") || e.type.includes("YUSHO"))
    ) {
      bashoItems.push({ eventId: e.id });
    }
    if (econItems.length < 5 && (e.category === "economy" || e.category === "sponsor")) {
      econItems.push({ eventId: e.id });
    }
    if (
      govItems.length < 5 &&
      (e.category === "discipline" || e.type.includes("GOVERNANCE") || e.type.includes("SCANDAL"))
    ) {
      govItems.push({ eventId: e.id });
    }
    if (
      historyItems.length < 5 &&
      (e.category === "career" || e.type.includes("RETIREMENT") || e.type.includes("DEBUT"))
    ) {
      historyItems.push({ eventId: e.id });
    }
  }

  if (stableItems.length) {
    categories.push({ id: "stable", title: "Stable Updates", items: stableItems });
  }
  if (bashoItems.length) {
    categories.push({ id: "basho", title: "Basho & Banzuke", items: bashoItems });
  }
  if (econItems.length) {
    categories.push({ id: "economy", title: "Economy", items: econItems });
  }
  if (govItems.length) {
    categories.push({ id: "governance", title: "Governance", items: govItems });
  }
  if (historyItems.length) {
    categories.push({ id: "history", title: "Career & History", items: historyItems });
  }

  // Headline
  let headline: string;
  if (gateTriggered) {
    headline = `Holiday interrupted after ${daysAdvanced} day${daysAdvanced === 1 ? "" : "s"}: ${gateTriggered.message}`;
  } else if (daysAdvanced === 0) {
    headline = "No time passed.";
  } else {
    const totalEvents = holidayEvents.length;
    headline = `${daysAdvanced} day${daysAdvanced === 1 ? "" : "s"} passed — ${totalEvents} event${totalEvents === 1 ? "" : "s"} recorded while you were away.`;
  }

  return { headline, categories };
}

// ============================================================================
// MAIN HOLIDAY RUNNER
// ============================================================================

/**
 * Run holiday — advances time day-by-day to the target boundary,
 * checking safety gates after each day. Deterministic and equivalent
 * to manual day-by-day advancement per Constitution A9.2.
 */
export function runHoliday(world: WorldState, config: HolidayConfig): HolidayResult {
  // Autonomous fast-forward: suppress interactive loop decisions so the tick
  // pipeline never freezes waiting for a choice nobody will make. The chosen
  // delegation policy drives auto-resolution (phase00_preflight reads
  // world.runtime.autonomousPolicy) — previously never set, so every policy fell
  // back to "balanced". "roleplay" has no dedicated table yet; it maps to
  // balanced until persona-aware delegation lands.
  const startWorld = concludeBashoIfOver({
    ...world,
    runtime: {
      ...world.runtime,
      autonomousSim: true,
      autonomousPolicy:
        config.delegationPolicy === "roleplay" ? "balanced" : config.delegationPolicy,
    },
  });
  const startDay = startWorld.dayIndexGlobal ?? 0;
  const maxDays = computeTargetDays(startWorld, config.target);
  const reports: WorldState[] = [];
  let gateTriggered: HolidayGateTriggered | null = null;

  // P3.6: Use advanceWithGates helper instead of duplicated loop logic.
  // The helper handles the advance loop, gate checks, and target detection.
  const result = advanceWithGates(startWorld, {
    maxDays,
    autonomous: true,
    // The pipeline has no active_basho → post_basho transition (basho
    // termination is the interactive END_BASHO action). During a holiday
    // nobody is there to click it, so run the same canonical sequence —
    // concludeBashoCompetition + runPostBashoResolution + banzuke publish —
    // the moment senshuraku has been played out.
    transformWorld: concludeBashoIfOver,
    shouldStop: (w) => {
      // Don't advance during active_basho unless target is endOfBasho/postBasho
      if (
        w.cyclePhase === "active_basho" &&
        config.target !== "endOfBasho" &&
        config.target !== "postBasho"
      ) {
        return true;
      }
      // Check safety gates
      const gate = evaluateGates(w, config.gates, config.playerHeyaId, startDay);
      if (gate) {
        gateTriggered = gate;
        return true;
      }
      return false;
    },
    isTargetReached: (w, days) => isTargetReached(w, config.target, startDay, days),
    onProgress: (_days, w) => reports.push(w),
  });

  const daysAdvanced = result.daysAdvanced;

  // Strip _autonomousSim before the world rejoins the live session — it is a
  // NON_PERSISTED run-mode flag, and a leaked one silently auto-resolves every
  // future pending decision and bypasses the interactive basho-end gate
  // (V18-B01). _autonomousPolicy stays: it is inert without the sim flag and
  // records which delegation policy actually ran (V18-B02).
  const stripRunMode = (w: WorldState): WorldState => ({
    ...w,
    runtime: { ...w.runtime, autonomousSim: undefined },
  });
  const finalWorld = stripRunMode(result.world);
  const strippedReports = reports.map(stripRunMode);

  const digest = buildHolidayDigest(finalWorld, startDay, daysAdvanced, gateTriggered);

  return {
    daysAdvanced,
    gateTriggered,
    phaseOnExit: finalWorld.cyclePhase,
    digest,
    reports: strippedReports,
  };
}

/**
 * Runs the canonical basho conclusion (the same endBasho the interactive
 * END_BASHO action takes) once senshuraku has been played out. Stops at
 * post_basho — the banzuke publish + interim transition belong to the
 * post_basho drain (phase00_preflight), matching how autonomous ticks let
 * the post-basho week run before the new banzuke is revealed.
 * No-op otherwise — and no-op when the world isn't in active_basho.
 */
function concludeBashoIfOver(w: WorldState): WorldState {
  if (w.cyclePhase !== "active_basho") return w;
  if ((w.competition.basho?.day ?? 0) <= BASHO_FINAL_DAY) return w;
  return endBasho(w);
}

/**
 * Checks whether the selected holiday target has been reached.
 */
function isTargetReached(
  world: WorldState,
  target: HolidayTarget,
  startDay: number,
  daysAdvanced: number
): boolean {
  const TARGET_REACHED: Record<
    HolidayTarget,
    (world: WorldState, startDay: number, daysAdvanced: number) => boolean
  > = {
    nextDay: (_world, _startDay, daysAdvanced) => daysAdvanced >= 1,
    nextWeek: (_world, _startDay, daysAdvanced) => daysAdvanced >= 7,
    nextMonth: (_world, _startDay, daysAdvanced) => daysAdvanced >= 30,
    nextBashoDay1: (world) => world.cyclePhase === "active_basho",
    endOfBasho: (world) => world.cyclePhase === "post_basho" || world.cyclePhase === "interim",
    postBasho: (world) => world.cyclePhase === "interim",
  };

  const checker = TARGET_REACHED[target];
  return checker ? checker(world, startDay, daysAdvanced) : false;
}

// ============================================================================
// DEFAULT GATES
// ============================================================================

/** Default critical safety gates that interrupt holiday fast-forwarding. */
export const DEFAULT_CRITICAL_GATES: SafetyGate[] = [
  "topRikishiInjury",
  "insolvencyWarning",
  "scandalSeverity",
];
