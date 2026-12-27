/**
 * phase05_monthly_boundary.ts
 * ===========================
 * Pipeline Phase: Monthly Institutional Updates.
 *
 * Responsibilities:
 * 1. Pay sekitori salaries and kinboshi stipends.
 * 2. Deduct heya maintenance, rent, and staff costs.
 * 3. Process loan repayments.
 * 4. Apply facility decay or maintenance.
 * 5. NPC auto-investment in facilities.
 * 6. NPC monthly decision loops (retirements, recruitment vacancies).
 * 7. Archetype drift evaluation post-basho.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import { createImpactBuilder, type ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { mergeImpacts, sequenceImpacts } from "@/engine/core/impactMerge";
import { isBashoMonth } from "@/engine/calendar/calendar";
import {
  payTravelAllowance,
  deductTsukebitoCosts,
  distributeKoenkaiToSekitori,
} from "@/engine/economy/TravelAllowanceService";
import { payMonthlyEndorsements } from "@/engine/economy/OutsideIncomeService";
import { tickMonthlyNPC } from "@/engine/npc/ticks";
import { tickMonthlyKoenkaiDemands } from "@/engine/economy/koenkaiDemands";
import { tickFacilityCondition } from "@/engine/economy/facilityWear";
import { tickMonthlyStaffContracts, refreshStaffCandidatePool } from "@/engine/economy/staffPosts";
import { payMochikyukinBonuses } from "@/engine/economy/MochikyukinService";
import { getKachiNokoriForRikishi } from "@/engine/economy/KachiNokoriService";
import { announceJsaBulletins } from "@/engine/media/MediaEventService";
import { renewSponsorContract } from "@/engine/economy/SponsorContractService";
import type { Sponsor } from "@/engine/types/sponsors";
import {
  processHeyaEconomics,
  processLoanRepayments,
} from "@/engine/tick/phases/monthly/economics/index";
import {
  processFacilitiesMaintenance,
} from "@/engine/tick/phases/monthly/facilities/index";
import { processArchetypeDrift } from "@/engine/tick/phases/monthly/training/index";
import type { HeyaUpdates } from "@/engine/tick/phases/monthly/types";
import { runwayMonthsToBand, calculateHeyaWeeklyFinances
} from "@/engine/economy/FinanceCalculator";
import {
  SPONSOR_RENEWAL_WINDOW_WEEKS,
  SPONSOR_MIN_LOYALTY_FOR_RENEWAL,
} from "@/constants/engine/time";
import { clampFundsToDebtLimit } from "@/constants/engine/economic";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import { JUNGYO_YDC_ABSENCE_THRESHOLD } from "@/constants/engine/exhibitionBasho";
import { getRikishi } from "@/engine/core/queries";
import {
  getExhibitionBashoSchedule,
  simulateExhibitionBasho,
} from "@/engine/basho/ExhibitionBashoService";

export function phase05_monthly_boundary(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase05_monthly_boundary");
  const boundaries = world.transientContext?.boundaries;
  if (!boundaries?.monthBoundary) return builder.build();

  // 1. Process Heyas (Economics, Loans, Facilities, NPC AI)
  for (const [id, heya] of world.heyas) {
    processHeyaMonth(world, heya, id, builder);
  }

  // 2. Process Rikishi (Archetype Drift)
  if (isBashoMonth(world.calendar?.month ?? 1)) {
    for (const id of world.activeRikishiIds) {
      const r = getRikishi(world, id);
      if (!r) continue;
      const nextR = { ...r };
      if (processArchetypeDrift(world, nextR, id, builder)) {
        // Write only the fields drift touches — a whole-entity write carries a
        // stale `economics` snapshot that reverts the salary credit above.
        builder.updateRikishi(id, {
          combatProfile: nextR.combatProfile,
          archetypeEvidence: nextR.archetypeEvidence,
        });
      }
    }
  }

  builder.logEvent("BASHO_STATUS", "narrative", {
    status: "meta_shift",
    incident: "monthly_boundary",
    day: world.calendar?.month ?? 1,
    score: world.year ?? DEFAULT_START_YEAR,
  });

  // Exhibition basho (jungyo) — participant roster is input-derived (roster
  // membership does not change mid-phase); the simulation itself runs on the
  // progressively-resolved world below so stipend writes compose.
  const currentMonth = world.calendar?.month ?? 1;
  const { jungyoEvent, jungyoParticipants } = collectJungyoParticipants(
    builder,
    world,
    currentMonth
  );

  surfaceKachiNokori(builder, world);

  const renewals = collectSponsorRenewals(world);

  const baseImpact = builder.build();

  // Snapshot-writing services must be computed against a progressively
  // resolved world — each writes complete objects (economics/funds/
  // myosekiMarket/sponsorPool) derived from its input. A flat merge would
  // let the last writer's stale snapshot discard earlier deltas (this is how
  // the monthly JSA salary credit and the heya monthly burn were silently
  // dropped). Sequencing composes them correctly.
  const producers: Array<(w: WorldState) => StateImpact | null | undefined> = [
    (w) => tickMonthlyNPC(w),
    (w) => payTravelAllowance(w),
    (w) => deductTsukebitoCosts(w),
    (w) => distributeKoenkaiToSekitori(w),
    (w) => payMonthlyEndorsements(w),
  ];
  if (jungyoParticipants && jungyoEvent) {
    const participants = jungyoParticipants;
    producers.push((w) => simulateExhibitionBasho(w, jungyoEvent, participants));
  }
  producers.push((w) => payMochikyukinBonuses(w, currentMonth));
  // Dated JSA rule-change bulletins (pay revision announced Aug 2026,
  // effective Jan 2027; Article-9 topknot rule Oct 2026).
  producers.push((w) => announceJsaBulletins(w));
  // P2 — monthly koenkai demands + staff contract/wage/candidate-pool cycle.
  producers.push((w) => tickMonthlyKoenkaiDemands(w));
  producers.push((w) => tickMonthlyStaffContracts(w));
  producers.push((w) => refreshStaffCandidatePool(w));
  // Named-facility wear — condition decays monthly until repaired.
  producers.push((w) => tickFacilityCondition(w));
  for (const rn of renewals) {
    producers.push((w) =>
      renewSponsorContract(w, rn.relId, rn.sponsorId, {
        sponsor: rn.sponsor,
        relIndex: rn.relIndex,
      })
    );
  }

  const sequenced = sequenceImpacts(resolveImpacts(world, [baseImpact]), producers);
  return mergeImpacts([baseImpact, ...sequenced.impacts]);
}

/**
 * One heya's monthly cycle: JSA salaries + overhead, loan repayments, facility
 * decay, NPC auto-investment, then the runway-band sync and debt-floor clamp.
 */
function processHeyaMonth(world: WorldState, heya: Heya, id: string, builder: ImpactBuilder): void {
  const heyaUpdates: HeyaUpdates = {};

  // -- Economics: Salaries & Upkeep --
  const breakdown = { jsaSalaries: 0, heyaOverhead: 0 };
  processHeyaEconomics(world, heya, world.rikishi, heyaUpdates, builder, breakdown);

  // -- Loan Repayments --
  processLoanRepayments(world, heya, heyaUpdates, builder);

  // -- Facilities Decay & Maintenance --
  processFacilitiesMaintenance(world, heya, heyaUpdates, builder);

  // Runway Band Sync (overhead-only burn — JSA salaries don't leave heya.funds)
  // Runway band syncs from the canonical weekly burn (which now includes
  // food, rank overhead, and staff wages) — the old partial measure
  // (overhead + maintenance only) understated burn and overstated runway.
  const canonical = calculateHeyaWeeklyFinances(
    { ...heya, funds: heyaUpdates.funds ?? heya.funds ?? 0 },
    world
  );
  heyaUpdates.runwayBand = runwayMonthsToBand(canonical.runwayMonths);

  // Clamp funds to debt floor after overhead (mirrors weekly FinanceCalculator clamp)
  if (heyaUpdates.funds !== undefined) {
    heyaUpdates.funds = clampFundsToDebtLimit(heyaUpdates.funds);
  }

  // C12 — obligation amortization: faction capital debt ticks down monthly
  // (negative capital is legal and blocks favor usage until repaid) and
  // donor fatigue decays.
  if (heya.factionObligation) {
    const obligation = heya.factionObligation;
    if (obligation.monthsRemaining > 0) {
      const currentCapital = heyaUpdates.politicalCapital ?? heya.politicalCapital ?? 0;
      heyaUpdates.politicalCapital = currentCapital + obligation.amortizePerMonth;
      heyaUpdates.factionObligation = {
        ...obligation,
        monthsRemaining: obligation.monthsRemaining - 1,
      };
    } else if (obligation.capitalDebt < 0) {
      // Schedule complete — the capital debt is discharged; the favor record
      // persists until called or expired.
      heyaUpdates.factionObligation = { ...obligation, capitalDebt: 0 };
    }

    // C12.2 — the ichimon calls its favor. Deterministic timing: the call
    // comes once the capital debt has amortized (the ichimon waits for the
    // stable to stand back up before asking) — at the latest as expiry
    // approaches. Acceptance costs modest capital (the stable spends its
    // own influence for the clan's benefit); refusal is the ugly path.
    const obligationNow = heyaUpdates.factionObligation ?? heya.factionObligation;
    if (obligationNow) {
      const week = world.calendar?.currentWeek ?? world.week ?? 0;
      if (
        obligationNow.favorOwed &&
        obligationNow.monthsRemaining === 0 &&
        week < obligationNow.favorExpiresWeek
      ) {
        const oyakata = heya.oyakataId ? world.oyakata.get(heya.oyakataId) : undefined;
        const defiant = (oyakata?.traits.governanceDeference ?? 0.5) < 0.5;
        if (defiant) {
          heyaUpdates.scandalScore = Math.min(100, (heyaUpdates.scandalScore ?? heya.scandalScore ?? 0) + 10);
          heyaUpdates.reputation = Math.max(0, (heyaUpdates.reputation ?? heya.reputation ?? 50) - 10);
          builder.logEvent(
            "GOVERNANCE_RULING",
            "economy",
            {
              incident: "faction_favor_refused",
              heyaId: id,
              heyaname: heya.name,
              reason: "The ichimon calls in its favor — and the stable refuses. The clan does not forget.",
            },
            { heyaId: id, importance: "major" }
          );
        } else {
          heyaUpdates.politicalCapital = (heyaUpdates.politicalCapital ?? heya.politicalCapital ?? 0) - 3;
          builder.logEvent(
            "GOVERNANCE_RULING",
            "economy",
            {
              incident: "faction_favor_called",
              heyaId: id,
              heyaname: heya.name,
              reason: "The ichimon calls in its favor — the stable lends its influence to the clan's cause.",
            },
            { heyaId: id, importance: "notable" }
          );
        }
        heyaUpdates.factionObligation = { ...obligationNow, favorOwed: false };
      } else if (obligationNow.favorOwed && week >= obligationNow.favorExpiresWeek) {
        // Expired uncalled — the record lapses quietly.
        heyaUpdates.factionObligation = { ...obligationNow, favorOwed: false };
      }
    }
  }
  const fatigue = heya.sponsorDriveFatigueMonthsRemaining ?? 0;
  if (fatigue > 0) {
    heyaUpdates.sponsorDriveFatigueMonthsRemaining = fatigue - 1;
  }

  builder.updateHeya(id, heyaUpdates);
}

/** Collects the jungyo participant roster and logs the tour event. */
function collectJungyoParticipants(
  builder: ImpactBuilder,
  world: WorldState,
  currentMonth: number
): {
  jungyoEvent: ReturnType<typeof getExhibitionBashoSchedule>[number] | undefined;
  jungyoParticipants: Rikishi[] | null;
} {
  const exhibitionSchedule = getExhibitionBashoSchedule(world.year ?? DEFAULT_START_YEAR);
  const jungyoEvent = exhibitionSchedule.find((e) => e.month === currentMonth);
  let jungyoParticipants: Rikishi[] | null = null;
  if (jungyoEvent && !isBashoMonth(currentMonth)) {
    const participants: Rikishi[] = [];
    for (const id of world.activeRikishiIds ?? []) {
      const r = getRikishi(world, id);
      if (!r) continue;
      if (!isSekitoriDivision(r.division) || r.isRetired) continue;
      const heya = world.heyas.get(r.heyaId);
      if (heya?.jungyoOptOut) continue;
      // WS-14 — an injured yokozuna sits out the tour. Repeated skips are a
      // YDC-tracked duty absence: at JUNGYO_YDC_ABSENCE_THRESHOLD the council
      // issues a formal warning (councilWarnings + stat debuff downstream).
      if (r.rank === "yokozuna" && r.currentInjury) {
        const absences = (r.consecutiveJungyoAbsences ?? 0) + 1;
        const update: Partial<Rikishi> = { consecutiveJungyoAbsences: absences };
        if (absences >= JUNGYO_YDC_ABSENCE_THRESHOLD) {
          update.councilWarnings = (r.councilWarnings ?? 0) + 1;
          builder.logEvent(
            "GOVERNANCE_RULING",
            "discipline",
            {
              incident: "ydc_jungyo_absence",
              description: `The Yokozuna Deliberation Council issues a formal warning to Yokozuna ${r.shikona || r.name} after skipping ${absences} consecutive jungyō tours while kyūjō.`,
            },
            { rikishiId: r.id, heyaId: r.heyaId }
          );
        }
        builder.updateRikishi(r.id, update);
        continue;
      }
      participants.push(r);
    }
    if (participants.length > 0) {
      jungyoParticipants = participants;
      // Log the exhibition tour event
      builder.logEvent("BASHO_STATUS", "basho", {
        status: "exhibition_tour",
        description: `The ${jungyoEvent.displayName} begins — ${jungyoEvent.tourDays} days, ${participants.length} sekitori participate in the regional tour.`,
        bashoName: jungyoEvent.name,
        month: currentMonth,
        location: jungyoEvent.location,
        participantCount: participants.length,
        tourDays: jungyoEvent.tourDays,
        season: jungyoEvent.season,
        reformApplied: jungyoEvent.reformApplied,
      });
    }
  }
  return { jungyoEvent, jungyoParticipants };
}

/** Surfaces kachi-nokori (surplus wins) for sekitori after mochikyukin payout. */
function surfaceKachiNokori(builder: ImpactBuilder, world: WorldState): void {
  if (!isBashoMonth(world.calendar?.month ?? 1)) return;
  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (!r) continue;
    if (r.division !== "makuuchi" && r.division !== "juryo") continue;
    const kachiNokori = getKachiNokoriForRikishi(r);
    if (kachiNokori > 0) {
      builder.logEvent("BASHO_STATUS", "narrative", {
        status: "kachi_nokori",
        rikishiId: r.id,
        shikona: r.shikona || r.name,
        heyaId: r.heyaId,
        kachiNokori,
        wins: r.currentBashoWins ?? 0,
        losses: r.currentBashoLosses ?? 0,
      });
    }
  }
}

/**
 * Collects sponsor renewals due within the renewal window. Params are
 * input-derived; each renewal is sequenced in the producer chain so
 * sponsorPool snapshot writes compose.
 */
function collectSponsorRenewals(world: WorldState): Array<{
  relId: string;
  sponsorId: string;
  sponsor: Sponsor;
  relIndex: number;
}> {
  const renewals: Array<{
    relId: string;
    sponsorId: string;
    sponsor: Sponsor;
    relIndex: number;
  }> = [];
  if (!world.economy.sponsorPool) return renewals;
  const currentWeek = world.week ?? 0;
  for (const sponsor of world.economy.sponsorPool.sponsors.values()) {
    if (!sponsor.active || sponsor.loyalty < SPONSOR_MIN_LOYALTY_FOR_RENEWAL) continue;
    for (let i = 0; i < sponsor.relationships.length; i++) {
      const rel = sponsor.relationships[i];
      if (
        rel.endsAtTick !== undefined &&
        rel.endsAtTick - currentWeek <= SPONSOR_RENEWAL_WINDOW_WEEKS &&
        rel.endsAtTick > currentWeek
      ) {
        renewals.push({ relId: rel.relId, sponsorId: sponsor.sponsorId, sponsor, relIndex: i });
      }
    }
  }
  return renewals;
}
