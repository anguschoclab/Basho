/**
 * src/engine/governance/governanceReview.ts
 *
 * Handles post-basho institutional reviews, financial insolvency,
 * merger/closure pressure, succession planning, and AI meta drift.
 * Also processes rikishi retirements and Oyakata candidate conversion.
 */

import { stableSort } from "@/engine/utils/sort";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import * as governance from "@/engine/governance/services/ScandalService";
import { generateGovernanceHeadline } from "@/engine/media/MediaService";
import { issueBailoutLoanIfNeeded } from "@/engine/economy/loans";
import { getHeyaRoster, getActiveRikishi, getRikishi } from "@/engine/core/queries";
import { PRESTIGE_ORDER, bandIndex } from "@/engine/history/prestige";
import { findMergerTarget, executeMerger } from "@/engine/economy/mergers";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { bumpTenure } from "@/engine/legacy/tenure";
import type { StateImpact } from "@/engine/core/StateImpact";
import {
  LOAN_ISSUANCE_THRESHOLD,
  MERGER_THRESHOLD,
  FACTION_BAILOUT_AMOUNT,
  FACTION_BENEFACTOR_THRESHOLD,
  HEYA_FLOOR,
  CHRONIC_UNDERPERFORMANCE_BASHO,
  PRESTIGE_COLLAPSE_BAND,
  NON_FINANCIAL_MERGER_MAX_ROSTER,
} from "@/constants/engine/economic";
import { SUCCESSION_COLLAPSE_MAX_ROSTER } from "@/constants/engine/succession";
import {
  SCANDAL_CLOSURE_REVIEW_THRESHOLD,
  SCANDAL_CLOSURE_STRIKES_REQUIRED,
} from "@/constants/engine/governance";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";

/**
 * Financial insolvency check: scandal report, bailout loans,
 * faction-solidarity gifts, and insolvency-triggered mergers.
 *
 * Two entry gates: `distressed` (negative funds + desperate runway) arms
 * the rescue ladder — scandal optics, loans, ichimon gifts. `terminalDebt`
 * (funds below MERGER_THRESHOLD) additionally reaches the merger check
 * regardless of runwayBand: runway is a *cashflow* measure (infinite when
 * burn ≤ 0), so an equity-dead but cashflow-neutral stable would otherwise
 * show "secure" and sit at DEBT_LIMIT forever. Below the line the stable
 * is institutionally dead; whether a rescue queued this review actually
 * lifted it back above decides the fold.
 *
 * @returns true when a merger was queued (caller skips the heya's
 *   remaining review steps — further evaluations would run on stale state).
 */
/** Loans/benefactors escalation for a distressed heya (Constitution §4.4). */
function escalateDistressRescue(
  world: WorldState,
  heya: Heya,
  benefactorsByIchimon: Map<string, Heya[]>,
  builder: ImpactBuilder
): void {
  // The review loop iterates the frozen world map, so a heya queued for
  // deletion earlier in this same pass can still arrive here — and the
  // precomputed benefactor lists keep offering the dead stables too. Either
  // side being a ghost mints/destroys money (debit lands, credit dies with
  // the entity, or vice versa). Gate both on the queued deletions (V22-33 —
  // same pattern findMergerTarget's excludeHeyaIds documents).
  if (builder.isQueuedForDeletion("heya", heya.id)) return;

  if (heya.funds < LOAN_ISSUANCE_THRESHOLD) {
    builder.merge(issueBailoutLoanIfNeeded(world, heya.id));
  }

  // v1.7 Faction Solidarity (Traditional Bailouts) — ichimon support
  // crosses the player/NPC line; a struggling player stable draws on
  // clan solidarity exactly like an NPC's.
  if (heya.ichimon) {
    // Find a wealthy faction-mate to provide a gift
    const potentialBenefactors = benefactorsByIchimon.get(heya.ichimon) || [];
    const benefactor = potentialBenefactors.find(
      (h) => h.id !== heya.id && !builder.isQueuedForDeletion("heya", h.id)
    );

    // The clan only pours money into a stable the gift can actually save.
    // Read the queued equity — a bailout loan merged above may already have
    // lifted it to solvency (gift unnecessary), and a stable too deep for
    // the gift to reach >= 0 is a lost cause the clan writes off (the
    // terminal-debt merger below does its job). Without the solvency bar
    // the gift perpetually floated debt-floored stables just above
    // MERGER_THRESHOLD — the 25-yr diagnostic's zombie stables.
    const queuedFundsForGate =
      builder.effectiveHeya(world, heya.id)?.funds ?? heya.funds;
    const giftRestoresSolvency =
      queuedFundsForGate < 0 && queuedFundsForGate + FACTION_BAILOUT_AMOUNT >= 0;

    if (benefactor && giftRestoresSolvency) {
      const giftAmount = FACTION_BAILOUT_AMOUNT;
      // Charge the benefactor per gift drawn. Read the queued funds — the
      // same pattern as the heya-side credit below — so each debit composes
      // with earlier writes in this builder (N insolvent same-ichimon heyas
      // each cost one gift, and a merger credit landing earlier in the
      // review isn't clobbered) instead of recomputing off the stale
      // pre-impact base.
      const queuedBenefactorFunds =
        builder.effectiveHeya(world, benefactor.id)?.funds ?? benefactor.funds;
      builder.updateHeya(benefactor.id, { funds: queuedBenefactorFunds - giftAmount });
      // Compose with any earlier funds write in this builder (e.g. the
      // bailout loan merged above) — read the queued value, not the stale
      // pre-impact base, so the loan principal isn't destroyed.
      const queuedFunds = builder.effectiveHeya(world, heya.id)?.funds ?? heya.funds;
      builder.updateHeya(heya.id, { funds: queuedFunds + giftAmount });

      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          incident: "ichimon_bailout",
          heyaname: heya.name,
          heya: heya.name,
          rival: benefactor.name,
          money: giftAmount,
          heyaId: benefactor.id,
        },
        { heyaId: heya.id, importance: "major" }
      );
    }
  }
}

function reviewFinancialInsolvency(
  world: WorldState,
  heya: Heya,
  benefactorsByIchimon: Map<string, Heya[]>,
  builder: ImpactBuilder
): boolean {
  const insolvent = heya.funds < 0;
  const distressed = insolvent && heya.runwayBand === "desperate";
  const terminalDebt = heya.funds < MERGER_THRESHOLD;

  if (!distressed && !terminalDebt) {
    if (heya.funds > 0 && heya.runwayBand !== "desperate") {
      // Queue heya update to clear financial risk indicator
      builder.updateHeya(heya.id, {
        riskIndicators: { ...heya.riskIndicators, financial: false },
      });
    }
    return false;
  }

  // Queue heya update for riskIndicators
  builder.updateHeya(heya.id, { riskIndicators: { ...heya.riskIndicators, financial: true } });

  const scandalImpact = governance.reportScandal(
    world,
    heya.id,
    "minor",
    "Financial insolvency at basho end"
  );
  builder.merge(scandalImpact);

  // Queue event instead of calling EventBus directly
  builder.logEvent(
    "GOVERNANCE_RULING",
    "narrative",
    {
      incident: "financial_insolvency",
      reason: "Stable funds below zero at basho end.",
      money: heya.funds,
      status: heya.runwayBand,
    },
    { heyaId: heya.id, importance: "headline" }
  );

  if (distressed) {
    escalateDistressRescue(world, heya, benefactorsByIchimon, builder);
  }

  // === Insolvency-triggered merger for NPC stables with no working rescue ===
  // Terminal equity alone is the trigger — evaluated on the *queued* funds
  // so a loan/gift that genuinely lifted the stable above the line earns
  // its stay this cycle. Blocked when at or below HEYA_FLOOR to prevent
  // runaway collapse; the player heya instead escalates through the
  // forced-succession path (insolvencyEvents x3 while still drowning).
  // Terminal debt itself counts as an insolvency event — the counter
  // otherwise only ticks on issued loans, which a cashflow-neutral heya
  // never draws, so a debt-floored stable could sit below the line forever
  // without the board ever losing confidence in its master.
  if (terminalDebt) {
    bumpTenure(world, builder, heya.id, { insolvencyEvents: 1 });
  }
  const queuedEquity = builder.effectiveHeya(world, heya.id)?.funds ?? heya.funds;
  // A functioning room does not fold for debt alone — same relative bound as
  // the succession door: a roster holding at least half its design size is a
  // viable stable that escalates through the insolvencyEvents
  // (forced-succession) path instead of a merger. Only a roster that has
  // ALSO collapsed reaches the fold; without this gate the early-game
  // fixed-cost floor bankrupts most small stables inside three years
  // (probe-attrition: 45→10 heyas, which collapses the recruitment
  // population target to zero forever).
  const rosterCollapsed =
    getHeyaRoster(world, heya.id).length <=
    Math.min(SUCCESSION_COLLAPSE_MAX_ROSTER, getHeyaRosterTarget(heya) / 2);
  if (
    queuedEquity < MERGER_THRESHOLD &&
    heya.id !== world.playerHeyaId &&
    world.heyas.size > HEYA_FLOOR &&
    rosterCollapsed
  ) {
    // Resolve the queued batch before merging: the stale input world still
    // lists heyas already merged this pass as targets, misses rosters
    // in-flight to a just-merged stable, and drops earlier ClosedHeyaRecord
    // writes (updateWorldField is last-wins). Same pattern as
    // DynastyService's successionBase.
    const mergeWorld = resolveImpacts(world, [builder.build()]);
    const targetId = findMergerTarget(mergeWorld, heya.id);
    if (targetId) {
      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          incident: "insolvency_merger",
          reason: "extreme_debt",
          money: heya.funds,
        },
        { heyaId: heya.id, importance: "headline" }
      );
      // Queue merger impact
      builder.merge(executeMerger(mergeWorld, heya.id, targetId, "financial_insolvency"));
      return true;
    }
  }
  return false;
}

/**
 * Non-financial merger: chronic underperformance + prestige collapse.
 * Small stables with prolonged underperformance and collapsed prestige
 * are forced to merge even if financially solvent.
 * Blocked when at or below HEYA_FLOOR to prevent runaway collapse.
 */
function reviewNonFinancialMerger(world: WorldState, heya: Heya, builder: ImpactBuilder): boolean {
  if (
    heya.id !== world.playerHeyaId &&
    world.heyas.size > HEYA_FLOOR &&
    (heya.consecutiveUnderperformanceBasho ?? 0) >= CHRONIC_UNDERPERFORMANCE_BASHO &&
    heya.prestigeBand === PRESTIGE_COLLAPSE_BAND &&
    getHeyaRoster(world, heya.id).length <= NON_FINANCIAL_MERGER_MAX_ROSTER &&
    heya.funds >= MERGER_THRESHOLD
  ) {
    const mergeWorld = resolveImpacts(world, [builder.build()]);
    const targetId = findMergerTarget(mergeWorld, heya.id);
    if (targetId) {
      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          incident: "non_financial_merger",
          reason: "chronic_underperformance",
          prestigeBand: heya.prestigeBand,
        },
        { heyaId: heya.id, importance: "headline" }
      );
      builder.merge(executeMerger(mergeWorld, heya.id, targetId, "chronic_underperformance"));
      return true;
    }
  }
  return false;
}

/**
 * Welfare review escalation — sanctioned stables face prestige erosion.
 */
function reviewWelfareSanctions(heya: Heya, builder: ImpactBuilder): void {
  const welfareState = heya.welfareState;
  if (welfareState && welfareState.complianceState === "sanctioned") {
    builder.logEvent(
      "WELFARE_COMPLIANCE",
      "welfare",
      {
        status: "post_basho_sanction_review",
        heyaname: heya.name,
        risk: welfareState.welfareRisk,
      },
      { heyaId: heya.id }
    );

    // Sanctioned stables face additional prestige erosion
    const currentIdx = bandIndex(heya.prestigeBand);
    if (currentIdx > 0) {
      const newBand = PRESTIGE_ORDER[currentIdx - 1];
      // Queue heya update for prestigeBand
      builder.updateHeya(heya.id, { prestigeBand: newBand });

      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          incident: "prestige_erosion",
          status: newBand,
          reason: "sanctions_active",
        },
        { heyaId: heya.id, importance: "notable" }
      );
    }
  }
}

/**
 * Merger/closure pressure for extremely small stables (roster < 3).
 * NPC stables at roster ≤ 1 merge; player stables get a warning only.
 */
function reviewRosterCollapse(world: WorldState, heya: Heya, builder: ImpactBuilder): boolean {
  const rosterSize = getHeyaRoster(world, heya.id).length;
  if (rosterSize < 3) {
    if (heya.id !== world.playerHeyaId) {
      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          incident: "low_roster_warning",
          reason: "roster_critically_low",
          score: rosterSize,
        },
        { heyaId: heya.id, importance: "major" }
      );

      // NEW: Generate Media Headline (Phase 3.4 SSOT)
      builder.merge(
        generateGovernanceHeadline({
          world,
          heyaId: heya.id,
          templatePath: "institutional.governance.low_roster_headline",
          severity: "national",
        })
      );

      // If roster is 0 or 1, mark for eventual closure (NPC only)
      // Blocked when at or below HEYA_FLOOR to prevent runaway collapse.
      if (rosterSize <= 1 && world.heyas.size > HEYA_FLOOR) {
        builder.logEvent(
          "GOVERNANCE_RULING",
          "narrative",
          {
            incident: "merger_imminent",
            reason: "recruitment_crisis",
            score: rosterSize,
          },
          { heyaId: heya.id, importance: "headline" }
        );

        // Execute actual merger — resolve the queued batch first so a
        // heya already merged this pass can't be picked as target and
        // in-flight rosters are visible (see reviewFinancialInsolvency).
        const mergeWorld = resolveImpacts(world, [builder.build()]);
        const targetId = findMergerTarget(mergeWorld, heya.id);
        if (targetId) {
          builder.merge(executeMerger(mergeWorld, heya.id, targetId, "critically_low_roster"));
          return true;
        }
      }
    } else {
      // Player stable — warn but don't force closure
      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          incident: "player_roster_warning",
          reason: "player_low_roster",
          score: rosterSize,
        },
        { heyaId: heya.id, importance: "major" }
      );
    }
  }
  return false;
}

/**
 * Succession check — aging oyakata (63+) triggers a retirement warning.
 */
function reviewOyakataSuccession(world: WorldState, heya: Heya, builder: ImpactBuilder): void {
  const oyakata = world.oyakata.get(heya.oyakataId);
  if (oyakata && oyakata.age >= 63) {
    builder.logEvent(
      "GOVERNANCE_RULING",
      "narrative",
      {
        shikona: oyakata.name,
        threshold: oyakata.age,
        incident: "oyakata_retirement_warning",
        reason: oyakata.age >= 65 ? "mandatory_retirement" : "approaching_retirement",
      },
      { heyaId: heya.id, importance: oyakata.age >= 65 ? "major" : "notable" }
    );
  }
}

/**
 * Post-basho governance: institutional sanctions, council reactions,
 * loans/benefactors escalation, succession checks, merger/closure pressure.
 * Returns StateImpact describing governance changes instead of mutating state.
 */
export function runGovernanceReview(world: WorldState): StateImpact {
  const builder = createImpactBuilder("governanceReview");

  // Pre-calculate potential benefactors by ichimon for efficient lookup in loop
  const benefactorsByIchimon = new Map<string, Heya[]>();
  for (const h of world.heyas.values()) {
    if (h.ichimon && h.funds > FACTION_BENEFACTOR_THRESHOLD) {
      if (!benefactorsByIchimon.has(h.ichimon)) {
        benefactorsByIchimon.set(h.ichimon, []);
      }
      const list = benefactorsByIchimon.get(h.ichimon);
      if (list) list.push(h);
    }
  }

  for (const heya of stableSort(world.heyas.values(), (x) => x.id)) {
    const scandalScore = heya.scandalScore ?? 0;

    // A queued merger deletes this heya — running further review steps on
    // its stale state can stack a second executeMerger (roster collapse and
    // terminal debt often coincide), scattering the roster between targets.
    const merged =
      reviewFinancialInsolvency(world, heya, benefactorsByIchimon, builder) ||
      reviewNonFinancialMerger(world, heya, builder);
    if (merged) continue;

    reviewWelfareSanctions(heya, builder);

    // === D23 — cumulative-scandal closure escalation ===
    // Closure proceedings previously required a single CRITICAL-severity
    // incident, so cumulative minor-incident spam carried no terminal
    // consequence at any total — trapped stables could neither exit sanctions
    // nor die, and the population only accumulated (anatomy probe: one
    // trapped stable's score climbed 82 → 289 over 48 weeks). Sustained high
    // scandal across consecutive reviews now escalates to the same
    // board-imposed custody path. A stable that genuinely cleans up sees the
    // score decay below the threshold and the strikes reset — reform remains
    // possible, but sustained disgrace is terminal.
    const strikes = heya.scandalReviewStrikes ?? 0;
    if (scandalScore >= SCANDAL_CLOSURE_REVIEW_THRESHOLD) {
      const nextStrikes = strikes + 1;
      const hostId =
        nextStrikes >= SCANDAL_CLOSURE_STRIKES_REQUIRED
          ? findMergerTarget(world, heya.id, new Set(builder.queuedDeletions("heya")))
          : null;
      if (nextStrikes >= SCANDAL_CLOSURE_STRIKES_REQUIRED && hostId) {
        builder.updateHeya(heya.id, {
          scandalReviewStrikes: nextStrikes,
          custodyStatus: { hostHeyaId: hostId, sinceYear: world.year },
          governanceStatus: "suspended",
        });
        for (const rId of heya.rikishiIds ?? []) {
          builder.updateRikishi(rId, { inCustodyOf: hostId });
        }
        builder.logEvent(
          "GOVERNANCE_RULING",
          "discipline",
          {
            status: "critical",
            incident: "cumulative_scandal_closure",
            score: Math.floor(scandalScore),
            strikes: nextStrikes,
          },
          { heyaId: heya.id, importance: "major" }
        );
        continue;
      }
      builder.updateHeya(heya.id, { scandalReviewStrikes: nextStrikes });
    } else if (strikes > 0) {
      builder.updateHeya(heya.id, { scandalReviewStrikes: 0 });
    }

    // === Council scandal reaction ===
    if (scandalScore >= 40) {
      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          incident: "council_scandal_review",
          score: Math.floor(scandalScore),
        },
        { heyaId: heya.id, importance: scandalScore >= 60 ? "major" : "notable" }
      );
    }

    if (reviewRosterCollapse(world, heya, builder)) continue;
    reviewOyakataSuccession(world, heya, builder);

    // === Post-basho scandal score decay reward for clean basho ===
    if (scandalScore > 0 && heya.governanceStatus === "good_standing") {
      // Queue heya update for scandalScore
      builder.updateHeya(heya.id, { scandalScore: Math.max(0, scandalScore - 2) });
    }
  }

  return builder.build();
}

/**
 * AI Meta Drift recognition delays per A6.1:
 * NPC managers observe public outcomes and can adjust strategy,
 * but only after a recognition delay based on manager profile.
 * Returns StateImpact with world field update instead of mutating state.
 */
export function runAIMetaDrift(world: WorldState): StateImpact {
  const lastBasho = world.history.ledger[world.history.ledger.length - 1];
  if (!lastBasho) {
    return createImpactBuilder("aiMetaDrift").build();
  }

  // Compute basho meta: dominant style this basho
  let oshiWins = 0,
    yotsuWins = 0;
  for (const r of getActiveRikishi(world)) {
    if ((r.currentBashoWins ?? 0) > (r.currentBashoLosses ?? 0)) {
      if (r.style === "oshi") oshiWins++;
      else if (r.style === "yotsu") yotsuWins++;
    }
  }
  const metaBias: "oshi" | "yotsu" | "neutral" =
    oshiWins > yotsuWins * 1.3 ? "oshi" : yotsuWins > oshiWins * 1.3 ? "yotsu" : "neutral";

  const builder = createImpactBuilder("aiMetaDrift");

  // Queue runtime segment update for postBashoMeta
  builder.updateRuntime({
    postBashoMeta: {
      bashoNumber: lastBasho.bashoNumber,
      metaBias,
      yushoStyle: getRikishi(world, lastBasho.yusho)?.style ?? "hybrid",
      recognitionEligibleWeek: world.week + 2, // 2-week recognition delay baseline
    },
  });

  if (metaBias !== "neutral") {
    builder.logEvent("BASHO_STATUS", "basho", {
      status: "meta_shift",
      incident: metaBias,
      score: oshiWins,
      delta: yotsuWins,
    });
  }

  return builder.build();
}

/**
 * Retirement processing lives in processAllRetirements
 * (../../lifecycle/processRetirements) — the unified processor every
 * retirement path delegates to. The runRetirements delegate was removed
 * in v19 (S10 dead export — zero production callers).
 */
