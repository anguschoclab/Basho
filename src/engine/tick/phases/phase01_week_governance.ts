/**
 * phase01_week_governance.ts
 * ==========================
 * Pipeline Phase: Weekly Governance Review.
 *
 * Responsibilities:
 * 1. Decay scandal scores for all heyas.
 * 2. Update governance status based on scandal thresholds.
 * 3. Handle bi-annual JSA Board Elections.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { GovernanceStatus } from "@/engine/types/economy";
import { createImpactBuilder, type ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { mergeImpacts } from "@/engine/core/impactMerge";
import type { StateImpact } from "@/engine/core/StateImpact";
import { generateGovernanceHeadline, evaluateScandals } from "@/engine/media/MediaService";
import { YokozunaService } from "@/engine/governance/services/YokozunaService";
import { RikishiCouncilService } from "@/engine/governance/services/RikishiCouncilService";
import {
  MAX_POLITICAL_CAPITAL,
  DEFAULT_POLITICAL_CAPITAL,
  ELECTION_POLITICAL_CAPITAL_GAIN,
} from "@/constants/engine/governance";
import {
  ELECTION_WEEK,
  ELECTION_YEAR_INTERVAL,
  SCANDAL_SCORE_ALERT_THRESHOLD,
  SCANDAL_SCORE_HIGH_THRESHOLD,
  SCANDAL_SCORE_MEDIUM_THRESHOLD,
  SCANDAL_SCORE_LOW_THRESHOLD,
} from "@/constants/engine/governanceExtended";
import { findAvailableStock } from "@/engine/governance/services/MyosekiTradingService";
import { buyMyoseki, tickMyosekiMarket } from "@/engine/governance/myosekiMarket";
import { assignYokozunaAttendants } from "@/engine/governance/ceremonies/yokozunaAttendants";
import { rngForWorld } from "@/engine/core/rng";
import { PLEDGE_CHANCE } from "@/constants/engine/narrative";
import { getRikishi } from "@/engine/core/queries";
import { weeklyGyojiScandalScan } from "@/engine/officials/gyojiIntegrity";

/**
 * Weekly governance phase — JSA rulings, sanctions, elections, and NPC myoseki purchases.
 */
export function phase01_week_governance(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_week_governance");
  const isElectionWeek =
    ((world.week - 1) % 52) + 1 === ELECTION_WEEK && world.year % ELECTION_YEAR_INTERVAL === 0;

  // 0. Council & Career Transitions (Q1 / Q3)
  // Only evaluate these in the post-basho wrap-up phase or yearly boundary
  if (world.cyclePhase === "post_basho") {
    processPostBashoCouncil(builder, world);
  }

  for (const [id, heya] of world.heyas) {
    reviewHeyaGovernance(builder, world, id, heya, isElectionWeek);
  }

  // Handle global election logs if needed
  if (isElectionWeek) {
    logElectionParticipation(builder, world);
  }

  // W AB13 — officials integrity: weekly incidence + concealment countdown
  // + discovery pipeline. Runs inside the main builder: nothing else in this
  // phase touches gyojiPool, so the wholesale pool write cannot collide.
  weeklyGyojiScandalScan(world, builder);

  // Apply ongoing scandal pressure to media state (scandalScore → heyaPressure bump).
  // Each producer below computes read-modify-write world-field snapshots, so
  // it must run against the progressively-resolved world — otherwise its
  // snapshot clobbers the earlier writes under last-write-wins merge
  // (evaluateScandals would revert the sanction/probation headlines;
  // tickMyosekiMarket would revert the NPC purchases while their funds
  // debits still applied).
  const reviewImpact = builder.build();
  const afterReview = resolveImpacts(world, [reviewImpact]);

  const scandalImpact = evaluateScandals(afterReview);
  const afterScandal = resolveImpacts(afterReview, [scandalImpact]);

  // 5. NPC Myoseki Market Activity — NPC stables occasionally purchase available elder names.
  const { impacts: myosekiImpacts, world: afterPurchases } =
    processNpcMyosekiPurchases(afterScandal);

  // 6. Weekly market tick — lease fee collection and asking-price drift.
  const marketTickImpact = tickMyosekiMarket(afterPurchases);

  return mergeImpacts([reviewImpact, scandalImpact, ...myosekiImpacts, marketTickImpact]);
}

/** YDC council, retirements, and yokozuna attendant recovery (post-basho only). */
function processPostBashoCouncil(builder: ImpactBuilder, world: WorldState): void {
  const ydcImpact = YokozunaService.processYDCCouncil(world);
  builder.merge(ydcImpact);

  // §3 Rikishi-kai (力士会) — post-basho sekitori council deliberation.
  builder.merge(RikishiCouncilService.conveneRikishiCouncil(world));


  // W AA13 — promotion pledges: a makushita regular on a kachi-koshi streak
  // sometimes publicly vows to reach sekitori within the year. Consumed by
  // the AA11 presser's pledge_honored line; cleared at the banzuke publish.
  for (const rikishiId of world.activeRikishiIds) {
    const r = getRikishi(world, rikishiId);
    if (!r || r.pledge) continue;
    if (r.division !== "makushita" || (r.rankNumber ?? 99) > 5) continue;
    const tail = (r.careerHistory ?? []).slice(-2);
    const streaked = tail.length > 0 && tail.every((h) => h.wins > h.losses);
    if (!streaked) continue;
    const pledgeRng = rngForWorld(world, "narrative", `pledge_${r.id}_${world.year}`);
    if (pledgeRng.next() >= PLEDGE_CHANCE) continue;
    builder.updateRikishi(r.id, {
      pledge: {
        goal: "sekitori",
        madeYear: world.year,
        madeBasho: world.competition.bashoName ?? "",
      },
    });
    builder.logEvent(
      "BASHO_STATUS",
      "narrative",
      {
        status: "pledge_made",
        shikona: r.shikona,
        rikishiId: r.id,
        incident: "Promotion Pledge",
        narrative: [
          {
            text: `${r.shikona} publicly pledged to reach the paid ranks this year: "I will make sekitori — mark my words."`,
            id: `pledge-${r.id}-${world.year}`,
            phase: "post_bout" as const,
            tags: ["pledge"] as const,
          },
        ],
      },
      { rikishiId: r.id, heyaId: r.heyaId, importance: "minor" }
    );
  }

  // Recovery path: assign attendants to any yokozuna missing them
  for (const rikishiId of world.activeRikishiIds) {
    const r = getRikishi(world, rikishiId);
    if (!r || r.rank !== "yokozuna") continue;
    if (r.tachimochiId && r.tsuyuharaiId) continue;
    builder.merge(assignYokozunaAttendants(r, world));
  }
}

/**
 * One heya's weekly review: scandal-score decay, player alert at the critical
 * threshold, governance-status transition, and bi-annual election capital.
 */
function reviewHeyaGovernance(
  builder: ImpactBuilder,
  world: WorldState,
  id: string,
  heya: Heya,
  isElectionWeek: boolean
): void {
  const updates: Partial<typeof heya> = {};
  let changed = false;

  // 1. Natural scandal score decay — 1 point per week
  if (heya.scandalScore && heya.scandalScore > 0) {
    updates.scandalScore = Math.max(0, heya.scandalScore - 1);
    changed = true;
  }

  // 2. Alert if crossing critical threshold (player only)
  const alertScore = updates.scandalScore ?? heya.scandalScore;
  if (
    alertScore != null &&
    alertScore >= SCANDAL_SCORE_ALERT_THRESHOLD &&
    heya.id === world.playerHeyaId
  ) {
    builder.logEvent(
      "GOVERNANCE_RULING",
      "discipline",
      {
        score: alertScore,
        incident: "governance_warning",
        reason: "Scandal threshold exceeded",
      },
      { heyaId: heya.id, importance: "major" }
    );
  }

  // 3. Status Transition Logic
  const score = updates.scandalScore ?? heya.scandalScore ?? 0;
  const newStatus: GovernanceStatus =
    score >= SCANDAL_SCORE_HIGH_THRESHOLD
      ? "sanctioned"
      : score >= SCANDAL_SCORE_MEDIUM_THRESHOLD
        ? "probation"
        : score >= SCANDAL_SCORE_LOW_THRESHOLD
          ? "warning"
          : "good_standing";

  if (heya.governanceStatus !== newStatus) {
    const prevStatus = heya.governanceStatus;
    updates.governanceStatus = newStatus;
    changed = true;

    builder.logEvent(
      "GOVERNANCE_RULING",
      "discipline",
      {
        incident: "status_changed",
        status: newStatus,
        reason: prevStatus,
        score: Math.floor(score),
      },
      {
        heyaId: heya.id,
        importance:
          newStatus === "sanctioned" ? "headline" : newStatus === "probation" ? "major" : "notable",
      }
    );

    if (newStatus === "sanctioned" || newStatus === "probation") {
      // Build the headline on the builder's staged mediaState — each
      // generateGovernanceHeadline snapshots mediaState off its input world,
      // so two heya transitions in one weekly review would otherwise keep
      // only the last headline under the last-wins worldFields merge.
      const stagedMedia = builder.build().economyUpdates?.mediaState ?? world.economy.mediaState;
      builder.merge(
        generateGovernanceHeadline({
          world: { ...world, economy: { ...world.economy, mediaState: stagedMedia } },
          heyaId: heya.id,
          templatePath:
            newStatus === "sanctioned"
              ? "institutional.governance.sanction"
              : "institutional.governance.probation",
          severity: newStatus === "sanctioned" ? "main_event" : "national",
        })
      );
    }
  }

  // 4. Bi-annual JSA Elections
  if (isElectionWeek && heya.ichimon) {
    if (heya.politicalCapital !== undefined) {
      updates.politicalCapital = Math.min(
        MAX_POLITICAL_CAPITAL,
        (heya.politicalCapital ?? DEFAULT_POLITICAL_CAPITAL) + ELECTION_POLITICAL_CAPITAL_GAIN
      );
      changed = true;
    }
  }

  if (changed) {
    builder.updateHeya(id, updates);
  }
}

/** Bi-annual election participation log per ichimon. */
function logElectionParticipation(builder: ImpactBuilder, world: WorldState): void {
  const ichimons = new Set<string>();
  for (const heya of world.heyas.values()) {
    if (heya.ichimon) {
      ichimons.add(heya.ichimon);
    }
  }

  ichimons.forEach((ichimon) => {
    builder.logEvent("BASHO_STATUS", "narrative", {
      status: "phase_transition",
      incident: `The ${ichimon} faction participated in the bi-annual JSA board elections.`,
    });
  });
}

/**
 * NPC myoseki purchases (~2% per NPC heya per week). Sequenced against
 * progressively-resolved state: each impact's absolute myosekiMarket/funds
 * snapshot is computed off the latest world, so (a) findAvailableStock
 * excludes stocks already sold this week and (b) buyer debits compose
 * correctly under last-write-wins merge.
 */
function processNpcMyosekiPurchases(world: WorldState): {
  impacts: StateImpact[];
  world: WorldState;
} {
  const market = world.economy.myosekiMarket;
  const myosekiImpacts: StateImpact[] = [];
  let w = world;
  if (market && market.stocks) {
    const rng = rngForWorld(
      world,
      "myoseki",
      `governance-trade_${world.year ?? 0}_${world.week ?? 0}`
    );
    for (const heyaId of world.heyas.keys()) {
      if (heyaId === world.playerHeyaId) continue;
      // ~2% chance per NPC heya per week to attempt a purchase
      if (rng.next() > 0.02) continue;
      const heya = w.heyas.get(heyaId);
      const m = w.economy.myosekiMarket;
      if (!heya || !m?.stocks) continue;
      const available = findAvailableStock(m);
      if (!available) continue;
      const price = available.askingPrice ?? 0;
      if (heya.funds >= price && price > 0) {
        // buyerId is an oyakata id in the myoseki model — passing heyaId
        // stamped a heya id onto ownerId/holderId.
        const impact = buyMyoseki(w, heya.oyakataId ?? heyaId, heyaId, available.id);
        myosekiImpacts.push(impact);
        w = resolveImpacts(w, [impact]);
      }
    }
  }
  return { impacts: myosekiImpacts, world: w };
}
