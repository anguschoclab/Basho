/**
 * src/engine/schedule.ts
 * =====================
 * Basho Match Scheduling System
 *
 * Handles match scheduling for all divisions across basho days.
 * Uses Swiss algorithm for makuuchi and lower divisions.
 *
 * @see SwissAlgorithm for Swiss pairing logic
 * @see scheduleHelpers for scheduling utilities
 */

import type { BashoState, MatchSchedule } from "@/engine/types/basho";
import type { Division } from "@/engine/types/banzuke";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import {
  buildSwissTorikumi,
  buildLowerDivisionSwiss,
  type MatchPairing,
} from "@/engine/matchmaking/index";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { queueRikishiIdentityAndFamilyNetwork } from "@/engine/generation/FamilyNetworkService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { StateImpact } from "@/engine/core/StateImpact";
import {
  getDivisionExpectedSize,
  activeDivisionRoster,
  needsScheduleForDay,
} from "@/engine/calendar/scheduleHelpers";
import { scheduleMaezumoDay } from "@/engine/basho/maezumoPrelims";
import { torikumiBashoKey } from "@/engine/matchmaking/torikumiInfluence";
import {
  extractDramaContext,
  byTopRank,
  committedBoutCounts,
  hasMaximumBoutCapacity,
  hasRegularBoutCapacity,
  pairCrossDivisionLeftovers,
  applyMatchmakingAvoid,
} from "./torikumiHelpers";
import { planDivisionCallups } from "./callups";

// === CORE SCHEDULING ===

/**
 * Schedule bouts for a single division on a single day.
 * Appends matches to basho.matches and returns the new matches.
 *
 * Algorithm:
 * 1. Check if division needs scheduling for this day
 * 2. Get active roster for the division
 * 3. Apply maxActiveRikishi limit if configured
 * 4. Use Swiss algorithm for makuuchi division
 * 5. Use lower division Swiss for makushita, sandanme, jonidan, jonokuchi
 * 6. Handle juryo with crossover from makushita
 * 7. Extract drama context from pairings
 * 8. Build impact with scheduled matches
 *
 * @param {Object} args - Scheduling arguments
 * @param {WorldState} args.world - Current world state
 * @param {BashoState} args.basho - Current basho state
 * @param {Division} args.division - Division to schedule
 * @param {number} args.day - Day number (1-15)
 * @param {string} args.seed - Seed for deterministic pairing
 * @param {Object} [args.config] - Optional configuration
 * @param {number} [args.config.maxActiveRikishi] - Limit on active rikishi to schedule
 * @returns {{scheduled: MatchSchedule[], impact: StateImpact}} Scheduled matches and state impact
 */
export function scheduleDivisionDay(args: {
  world: WorldState;
  basho: BashoState;
  division: Division;
  day: number;
  seed: string;
  config?: { maxActiveRikishi?: number };
  /** Rikishi to withhold from this division's pool (e.g. a juryo callup). */
  excludeIds?: ReadonlySet<string>;
  /** Pre-built bouts appended after pairing (e.g. the cross-division bout). */
  extraBouts?: MatchSchedule[];
  /** W L — callups joining this division's Swiss pool (juryo only). */
  extraPoolIds?: readonly string[];
  /**
   * C11.4 — the day-shared influence consumption accumulator. Owned and
   * written back ONCE by the outer torikumi-day scheduler — never here:
   * division impacts merge into a single batch, and per-division write-backs
   * of the registrations array would wholesale-replace each other (the
   * cross-division batch-collision defect class).
   */
  influenceConsumption?: Map<string, number>;
}): { scheduled: MatchSchedule[]; impact: StateImpact } {
  const { world, basho, division, day, config } = args;

  const builder = createImpactBuilder("scheduleDivisionDay");
  const boutCounts = committedBoutCounts(world, basho, day);
  const roster = activeDivisionRoster(world, division).filter(
    (r) => !args.excludeIds?.has(r.id) && hasRegularBoutCapacity(r, boutCounts)
  );
  const maxActiveRikishi = config?.maxActiveRikishi;
  if (!needsScheduleForDay(division, day)) return { scheduled: [], impact: builder.build() };

  const pool =
    typeof maxActiveRikishi === "number" ? roster.slice(0, Math.max(0, maxActiveRikishi)) : roster;

  if (pool.length < 2 && !args.extraBouts?.length)
    return { scheduled: [], impact: builder.build() };

  let finalPairings: MatchPairing[] = [];
  const bashoForDay: BashoState = basho.day === day ? basho : { ...basho, day, currentDay: day };

  // C11.4 — influence registrations ride the makuuchi swiss build; the
  // consumption accumulator is shared across all divisions scheduling today
  // and written back once by the outer scheduler.
  const rawInfluence = world.competition?.torikumiInfluence;
  const influenceState =
    rawInfluence && rawInfluence.bashoId === torikumiBashoKey(world) ? rawInfluence : undefined;
  const influenceConsumption = args.influenceConsumption ?? new Map<string, number>();

  if (division === "makuuchi") {
    // ── JSA Swiss path (TDD §2.2–2.4) ─────────────────────────────────────
    if (pool.length >= 2) {
      finalPairings = buildSwissTorikumi(bashoForDay, pool, {
        seed: `${args.seed}-swiss-makuuchi-day${day}`,
        division: "makuuchi",
        day,
        rivalriesState: world.narrative.rivalriesState,
        torikumiInfluence: influenceState
          ? { registrations: influenceState.registrations, consumption: influenceConsumption }
          : undefined,
      });
    }
  } else if (["makushita", "sandanme", "jonidan", "jonokuchi"].includes(division)) {
    // ── NEW: 7-bout Division Swiss path ─────────────────────────────────
    if (pool.length >= 2) {
      finalPairings = buildLowerDivisionSwiss(bashoForDay, pool, {
        seed: `${args.seed}-lower-swiss-${division}-day${day}`,
        division,
        day,
      });
    }
  } else if (division === "juryo") {
    // ── Juryo with crossover from Makushita ─────────────────────────
    const { scheduled, impact: crossoverImpact } = scheduleJuryoWithCrossover(world, bashoForDay, {
      seed: args.seed,
      day,
      excludeIds: args.excludeIds,
      callupIds: args.extraPoolIds,
      influenceConsumption: args.influenceConsumption,
    });

    builder.merge(crossoverImpact);
    return { scheduled, impact: builder.build() };
  } else {
    // Unsupported division fallback
    return { scheduled: [], impact: builder.build() };
  }

  // ── Political favor: matchmaking_avoid (day 1, one-shot) ──────────────
  // The requester's rikishi must not face their hottest rival heya today.
  const override = world.competition.matchmakingOverride;
  if (day === 1 && override?.type === "avoid_rival") {
    const { pairings, consumed } = applyMatchmakingAvoid(
      finalPairings,
      pool,
      override.requesterId,
      world
    );
    finalPairings = pairings;
    if (consumed) builder.updateCompetition({ matchmakingOverride: undefined });
  }

  const scheduled: MatchSchedule[] = finalPairings.map((p) => ({
    boutId: `b-${world.year}-${basho.bashoName}-d${day}-${p.eastId}-${p.westId}`,
    day,
    eastRikishiId: p.eastId,
    westRikishiId: p.westId,
    dramaticContext: extractDramaContext(p),
  }));

  // Cross-division bouts sit first on the card — the JSA opens the makuuchi
  // session with the juryo call-up.
  const ordered = [...(args.extraBouts ?? []), ...scheduled];

  // Append to basho state using ImpactBuilder
  builder.appendToWorldArray("basho.matches", ordered);

  return { scheduled: ordered, impact: builder.build() };
}

// ── W L: No-byes callup cascade ────────────────────────────────────────────────

/**
 * Schedule all divisions for a single day.
 * Returns StateImpact describing scheduled matches instead of mutating directly.
 *
 * @param {Object} args - Scheduling arguments
 * @param {WorldState} args.world - Current world state
 * @param {BashoState} args.basho - Current basho state
 * @param {number} args.day - Day number (1-15)
 * @param {string} args.seed - Seed for deterministic pairing
 * @param {Division[]} [args.divisions] - Optional list of divisions to schedule
 * @returns {{scheduled: MatchSchedule[], impact: StateImpact}} Scheduled matches and state impact
 */
export function scheduleAllDivisionsDay(args: {
  world: WorldState;
  basho: BashoState;
  day: number;
  seed: string;
  divisions?: Division[];
}): { scheduled: MatchSchedule[]; impact: StateImpact } {
  const divisions: Division[] =
    args.divisions ??
    (["jonokuchi", "jonidan", "sandanme", "makushita", "juryo", "makuuchi"] as Division[]);

  // W L: the whole callup cascade is planned up front — a rikishi called up
  // is excluded from his own division's card and paired on the receiving
  // division's card, exactly as the JSA builds the torikumi.
  const plan = planDivisionCallups({
    world: args.world,
    basho: args.basho,
    day: args.day,
    divisions,
  });

  const builder = createImpactBuilder("scheduleAllDivisionsDay");
  for (const maezumo of plan.maezumoToAdd) {
    queueRikishiIdentityAndFamilyNetwork(args.world, builder, maezumo);
    builder.addRikishi(maezumo);
  }

  // Surface callups involving the player's stable — a player's rikishi
  // stepping onto a higher card (or hosting one) is player-facing news.
  const playerHeyaId = args.world.playerHeyaId;
  if (playerHeyaId) {
    const rikishiById = args.world.rikishi;
    const playerRikishiIds = new Set<string>();
    for (const r of rikishiById.values()) {
      if (r.heyaId === playerHeyaId) playerRikishiIds.add(r.id);
    }
    const fixedBouts = [...plan.fixedBouts.values()].flat();
    for (const bout of fixedBouts) {
      const involvesPlayer =
        playerRikishiIds.has(bout.eastRikishiId) || playerRikishiIds.has(bout.westRikishiId);
      if (!involvesPlayer || !bout.crossDivisionCallupId) continue;
      const callup = rikishiById.get(bout.crossDivisionCallupId);
      if (!callup) continue;
      // When the player owns both sides, the callup angle is the news.
      const playerParticipantId = playerRikishiIds.has(callup.id)
        ? callup.id
        : playerRikishiIds.has(bout.eastRikishiId)
          ? bout.eastRikishiId
          : bout.westRikishiId;
      const playerRikishi = rikishiById.get(playerParticipantId);
      const isCallup = playerParticipantId === callup.id;
      builder.logEvent(
        "BASHO_STATUS",
        "basho",
        {
          status: "callup",
          rikishiId: playerParticipantId,
          shikona: playerRikishi?.shikona,
          callupId: callup.id,
          callupShikona: callup.shikona,
          role: isCallup ? "called_up" : "host",
          day: args.day,
          division: callup.division,
        },
        { heyaId: playerHeyaId, rikishiId: playerParticipantId, importance: "notable" }
      );
    }
  }

  // C11.4 — one consumption accumulator shared by every division scheduling
  // today; written back exactly once below so cross-division consumption of
  // the same registration can never wholesale-replace itself in the merge.
  // Registrations are basho-scoped: a stale state from a prior basho (key
  // mismatch) is inert rather than cleared, so no reset pass is needed.
  const influenceConsumption = new Map<string, number>();
  const rawInfluenceState = args.world.competition?.torikumiInfluence;
  const influenceState =
    rawInfluenceState && rawInfluenceState.bashoId === torikumiBashoKey(args.world)
      ? rawInfluenceState
      : undefined;

  const out: MatchSchedule[] = [];
  for (const div of divisions) {
    const { scheduled, impact } = scheduleDivisionDay({
      world: args.world,
      basho: args.basho,
      division: div,
      day: args.day,
      seed: args.seed,
      excludeIds: plan.excludeIds.get(div),
      extraBouts: plan.fixedBouts.get(div),
      extraPoolIds: plan.includePool.get(div)?.map((r) => r.id),
      influenceConsumption,
    });
    out.push(...scheduled);
    builder.merge(impact);
  }

  if (influenceConsumption.size > 0 && influenceState) {
    builder.updateCompetition({
      torikumiInfluence: {
        ...influenceState,
        registrations: influenceState.registrations.map((r) =>
          influenceConsumption.has(r.id)
            ? { ...r, boutsApplied: r.boutsApplied + (influenceConsumption.get(r.id) ?? 0) }
            : r
        ),
      },
    });
  }

  // W L — cross-division leftover pass: the hard bars (no stablemates,
  // no rematches) can leave a rikishi without a legal in-division
  // partner. The JSA absorbs such leftovers across divisions — a real
  // torikumi never forces a violation and never declares a bye while a
  // legal pairing exists anywhere on the sheet.
  out.push(...pairCrossDivisionLeftovers(args, divisions, plan, out, builder));

  // §3 maezumo — shin-deshi preliminaries ride on the jonokuchi card days.
  if (divisions.includes("jonokuchi")) {
    const busy = new Set(out.flatMap((m) => [m.eastRikishiId, m.westRikishiId]));
    const mzScheduled = scheduleMaezumoDay(args.world, args.basho, args.day, busy);
    if (mzScheduled.length > 0) {
      out.push(...mzScheduled);
      builder.appendToWorldArray("basho.matches", mzScheduled);
    }
  }
  return { scheduled: out, impact: builder.build() };
}

/**
 * Schedule Juryo with crossover from Makushita.
 * Checks both injured and isKyujo flags for odd slots, calls up top Makushita (Ms1-Ms5).
 *
 * Algorithm:
 * 1. Check if Juryo needs scheduling for this day
 * 2. Get active Juryo roster
 * 3. Calculate expected size vs actual size to find odd slots
 * 4. If odd slots exist, call up top 5 healthy Makushita rikishi
 * 5. Temporarily add callups to the pool for scheduling
 * 6. Use lower division Swiss algorithm for pairing
 * 7. Extract drama context and build impact
 *
 * @param {WorldState} world - Current world state
 * @param {BashoState} basho - Current basho state
 * @param {Object} options - Scheduling options
 * @param {string} options.seed - Seed for deterministic pairing
 * @returns {{scheduled: MatchSchedule[], impact: StateImpact}} Scheduled matches and state impact
 */
export function scheduleJuryoWithCrossover(
  world: WorldState,
  basho: BashoState,
  options: {
    seed: string;
    day?: number;
    excludeIds?: ReadonlySet<string>;
    callupIds?: readonly string[];
    /** C11.4 — the day-shared consumption accumulator (see scheduleDivisionDay). */
    influenceConsumption?: Map<string, number>;
  }
): { scheduled: MatchSchedule[]; impact: StateImpact } {
  const builder = createImpactBuilder("scheduleJuryoWithCrossover");
  const division = "juryo";
  // The caller's requested day wins — basho.day is only the fallback (S7-23).
  const day = options.day ?? basho.day ?? 1;

  if (!needsScheduleForDay(division, day)) {
    return { scheduled: [], impact: builder.build() };
  }

  // excludeIds: the makuuchi-callup rikishi is withheld here — his vacated
  // slot then counts toward oddSlots and back-fills via makushita (W-B).
  const boutCounts = committedBoutCounts(world, basho, day);
  let pool = activeDivisionRoster(world, division).filter(
    (r) => !options.excludeIds?.has(r.id) && hasRegularBoutCapacity(r, boutCounts)
  );
  const expectedSize = getDivisionExpectedSize(division);
  const actualSize = pool.length;

  // Check for odd slots (injured or kyujo)
  const oddSlots = expectedSize - actualSize;

  const callupIdSet = new Set<string>();
  if (oddSlots > 0 || options.callupIds?.length) {
    let callups: Rikishi[];
    if (options.callupIds?.length) {
      // W L — the top-down plan already chose these men before the makushita
      // card was built, so they are never "busy today".
      callups = options.callupIds
        .map((id) => world.rikishi.get(id))
        .filter(
          (r): r is Rikishi =>
            !!r && !r.injured && !r.isKyujo && hasMaximumBoutCapacity(r, boutCounts)
        );
    } else {
      // Legacy self-selection — call up top Makushita (Ms1-Ms5). Exclude
      // rikishi already scheduled for this day — makushita is scheduled
      // before juryo, so without this a call-up gets two bouts.
      const busyToday = new Set(
        basho.matches
          .filter((m) => m.day === day)
          .flatMap((m) => [m.eastRikishiId, m.westRikishiId])
      );
      const makushitaPool = activeDivisionRoster(world, "makushita")
        .filter(
          (r) =>
            !r.injured &&
            !r.isKyujo &&
            !busyToday.has(r.id) &&
            hasMaximumBoutCapacity(r, boutCounts)
        )
        .sort(byTopRank);
      // Parity-only fills (torikumi-realism audit Fix 2): absent rikishi
      // are never "replaced" — crossovers exist strictly to solve pool
      // parity. Per-absence filling produced industrial crossover volume.
      let need = pool.length % 2 === 1 ? 1 : 0;
      need = Math.min(need, makushitaPool.length);
      callups = makushitaPool.slice(0, Math.max(0, need));
    }

    // Temporarily move callups to Juryo for scheduling
    pool = [...pool, ...callups];
    for (const c of callups) callupIdSet.add(c.id);
  }

  // Use a temporary basho state to avoid early pollution
  const boutsPerDay = Math.floor(pool.length / 2);
  if (boutsPerDay <= 0) return { scheduled: [], impact: builder.build() };

  // For lower divisions and Juryo, we still use the lower division swiss logic or similar.
  // NOTE: no `division` filter — the pool intentionally mixes juryo with
  // makushita callups; passing division: "juryo" silently dropped every
  // callup, leaving a healthy juryo rikishi unpaired (phantom absence at
  // performance publication).
  // `rivalriesState` is forwarded here (and by the makuuchi path) but NOT by
  // the true lower-division call — juryo is sekitori, so heat-aware pairing
  // applies; the lower-division absence stays a documented design choice.
  // C11.4 — juryo is sekitori: the influence channel applies here exactly
  // as in makuuchi, consuming the same day-shared accumulator.
  const rawJuryoInfluence = world.competition?.torikumiInfluence;
  const juryoInfluenceState =
    rawJuryoInfluence && rawJuryoInfluence.bashoId === torikumiBashoKey(world)
      ? rawJuryoInfluence
      : undefined;
  const juryoInfluenceConsumption = options.influenceConsumption ?? new Map<string, number>();
  let finalPairings = buildLowerDivisionSwiss(basho, pool, {
    seed: `${options.seed}-juryo-crossover-day${day}`,
    day,
    rivalriesState: world.narrative.rivalriesState,
    torikumiInfluence: juryoInfluenceState
      ? { registrations: juryoInfluenceState.registrations, consumption: juryoInfluenceConsumption }
      : undefined,
  });


  // ── Political favor: matchmaking_avoid (day 1, one-shot) ──────────────
  // Same rule as the makuuchi/lower-division path — without it a
  // juryo-only requester's favor survives the whole day-1 pipeline
  // because this function returns before the shared override block.
  const override = world.competition.matchmakingOverride;
  if (day === 1 && override?.type === "avoid_rival") {
    const { pairings, consumed } = applyMatchmakingAvoid(
      finalPairings,
      pool,
      override.requesterId,
      world
    );
    finalPairings = pairings;
    if (consumed) builder.updateCompetition({ matchmakingOverride: undefined });
  }

  const scheduled: MatchSchedule[] = finalPairings.map((p) => {
    const callupId = callupIdSet.has(p.eastId)
      ? p.eastId
      : callupIdSet.has(p.westId)
        ? p.westId
        : undefined;
    return {
      boutId: `b-${world.year}-${basho.bashoName}-d${day}-${p.eastId}-${p.westId}`,
      day,
      eastRikishiId: p.eastId,
      westRikishiId: p.westId,
      dramaticContext: extractDramaContext(p),
      ...(callupId ? { crossDivisionCallupId: callupId } : {}),
    };
  });

  builder.appendToWorldArray("basho.matches", scheduled);

  return { scheduled, impact: builder.build() };
}

/**
 * Ensure day schedule — checks if a schedule already exists for the day.
 * If makuuchi needs scheduling and no schedule exists, generates one.
 *
 * @param {WorldState} world - Current world state
 * @param {number} day - Day number (1-15)
 * @returns {StateImpact} State impact if scheduling was needed, empty impact otherwise
 */
export function ensureDaySchedule(world: WorldState, day: number): StateImpact {
  const builder = createImpactBuilder("ensureDaySchedule");
  const basho = world.competition.basho;
  if (!basho) return builder.build();

  const needsMakuuchi = needsScheduleForDay("makuuchi", day);
  const alreadyScheduled = basho.matches.some((m) => m.day === day);

  if (needsMakuuchi && !alreadyScheduled) {
    const { impact } = scheduleAllDivisionsDay({
      world,
      basho,
      day,
      seed: world.seed,
    });

    builder.merge(impact);
  }

  return builder.build();
}

/**
 * §3 JSA rolling torikumi target day:
 * - Pre-basho / Day 1: Days 1 and 2 are announced together (target = 2).
 * - Days 2–13: pairings are announced rolling 1 day ahead (target = day + 1).
 * - Day 14: Day 15 (Senshuraku) pairings are HELD until Day 14 bouts resolve (target = 14).
 * - Day 15: Day 15 is posted once Day 14 concludes (target = 15).
 */
export function computeRollingTorikumiTargetDay(currentDay: number): number {
  if (currentDay <= 1) return 2;
  if (currentDay <= 13) return currentDay + 1;
  if (currentDay === 14) return 14;
  return 15;
}

/**
 * Ensure the basho's torikumi is posted through the rolling target day
 * (or an explicit `throughDay` override). Steps day-by-day so each newly
 * posted day's pairings enter `facedSet` before the following lookahead day
 * is paired.
 */
export function ensureRollingTorikumi(world: WorldState, throughDay?: number): StateImpact {
  const builder = createImpactBuilder("ensureRollingTorikumi");
  const basho = world.competition.basho;
  if (!basho) return builder.build();

  const currentDay = Math.max(1, basho.day ?? 1);
  const targetDay = Math.min(15, throughDay ?? computeRollingTorikumiTargetDay(currentDay));
  let runningWorld = world;
  let maxPosted = basho.postedThroughDay ?? 0;

  const scheduledDays = new Set((basho.matches ?? []).map((m) => m.day ?? 1));
  for (let d = currentDay; d <= targetDay; d++) {
    const currentBasho = runningWorld.competition.basho;
    if (!currentBasho) break;
    const alreadyScheduled = scheduledDays.has(d);
    if (!alreadyScheduled && needsScheduleForDay("makuuchi", d)) {
      const dayImpact = ensureDaySchedule(runningWorld, d);
      builder.merge(dayImpact);
      runningWorld = resolveImpacts(runningWorld, [dayImpact]);
      // ensureDaySchedule only ever writes matches for day `d`, and entries
      // are never removed — incrementally indexing the day is exactly the
      // full-rebuild result without the O(matches) copy per scheduled day.
      scheduledDays.add(d);
    }
    if (d > maxPosted) maxPosted = d;
  }

  if (basho.postedThroughDay !== maxPosted && maxPosted > 0) {
    builder.updateCompetition({
      basho: {
        ...basho,
        postedThroughDay: maxPosted,
      },
    });
  }

  return builder.build();
}

/**
 * §3 rolling torikumi withdrawal reconciliation:
 * When a rikishi withdraws (kyūjō), every already-posted card is LOCKED —
 * his matches stay on the sheet and each resolves as a fusenshō
 * (walkover win for the opponent, 不戦敗 for the withdrawn rikishi) when
 * that day arrives. Published torikumi are never re-paired.
 */
export function reconcileFutureScheduleForWithdrawals(
  world: WorldState,
  withdrawnRikishiId: string
): StateImpact {
  const builder = createImpactBuilder("reconcileFutureScheduleForWithdrawals");
  const basho = world.competition.basho;
  if (!basho || !Array.isArray(basho.matches)) return builder.build();

  const target = world.rikishi.get(withdrawnRikishiId);
  if (target) {
    builder.updateRikishi(withdrawnRikishiId, { isKyujo: true });
  }
  // Posted matches are retained verbatim — day resolution turns each
  // unresolved bout involving the kyūjō rikishi into a fusenshō.

  return builder.build();
}

// ── Matchmaking override consumer (political favor) ─────────────────────────
