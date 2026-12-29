/**
 * execution.ts
 * ============
 * Executes the weekly NPC agent decisions (`AgentDecisions`) into real
 * world-state changes. This replaces the old log-only cosmetic layer —
 * every flag here produces a measurable StateImpact.
 *
 * Cooldowns are persisted on `OyakataMemory.lastExecutedAt` so the same
 * domain can't fire on consecutive ticks.
 */

import type { WorldState } from "@/engine/types/world";
import { MAX_FACILITY_LEVEL } from "@/constants/engine/facilities";
import type { Id } from "@/engine/types/common";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { StateImpact } from "@/engine/core/StateImpact";
import { impactHasEffects } from "@/engine/core/StateImpact";
import type { AgentDecisions } from "@/engine/npc/npcTypes";
import {
  modelAssociationBridgeLoan,
  modelFactionObligation,
  modelSponsorDriveErosion,
} from "@/engine/npc/cognition/rescueObligations";
import { createLoanObject, prepayLoan } from "@/engine/economy/loans";
import { fireStaff } from "@/engine/economy/staff";
import { createImpactBuilder, worldWithQueuedFields } from "@/engine/core/ImpactBuilder";
import { metaLeverDirectives } from "@/engine/npc/metaLeverDirectives";
import { getHeya, getRikishiAnywhere } from "@/engine/core/queries";
import { buyMyoseki } from "@/engine/governance/myosekiMarket";
import { npcDiag } from "@/engine/npc/decisionDiagnostics";
import { makeRivalryKey } from "@/engine/narrative/rivalry/state";
import {
  computeRivalryEscalationPatch,
  validateRivalryTarget,
} from "@/engine/narrative/rivalry/targets";
import type { RivalriesState } from "@/constants/engine/rivalry";
import {
  registerTorikumiInfluence,
  torikumiBashoKey,
} from "@/engine/matchmaking/torikumiInfluence";
import {
  buildFinanceAssessment,
  L1_INTERIM_RESERVE_TARGET_MONTHS,
} from "@/engine/npc/cognition/stateAssessment";
import { applyScandalPRSpend, SCANDAL_PR_COST } from "@/engine/governance/services/ScandalService";
import { hireStaff } from "@/engine/economy/staff";
import type { StaffRole } from "@/engine/types/staff";
import { buildYouthAcademy, upgradeYouthAcademy } from "@/engine/recruitment/YouthAcademyService";
import {
  PoliticalFavorsService,
  POLITICAL_FAVORS,
} from "@/engine/governance/services/PoliticalFavorsService";
import { narrativeEventMap } from "@/engine/bard/narrativeEventMap";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngForWorld } from "@/engine/core/rng";
import { getMemory } from "@/engine/npc/MemoryStore";
import { retireRikishiFully } from "@/engine/lifecycle/processRetirements";
import { executeSponsorRecruitment } from "@/engine/npc/strategy/npcSponsorStrategyHelpers";
import { sendScout } from "@/engine/recruitment/scoutMissions";
import {
  createTransferListing,
  makeTransferOffer,
} from "@/engine/transfers/stateMachine";
import { TRANSFER_WITHDRAW_RESTLESSNESS } from "@/constants/engine/transfers";
import { FACTION_BAILOUT_AMOUNT } from "@/constants/engine/economic";
import { repairCostFor, repairFacility } from "@/engine/economy/facilityWear";
import { type FacilityId } from "@/engine/types/infrastructure";
import { FACILITY_REGISTRY } from "@/engine/economy/facilityRegistry";
import { NPC_FACILITY_REPAIR_THRESHOLD } from "@/constants/engine/facilities";
import { commitCulturalAction, quoteCulturalAction } from "@/engine/uranai/culturalActions";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import { getUpgradeCostEstimate, investInFacility } from "@/engine/economy/facilities";
import { DOMAIN_COOLDOWN_WEEKS,
  SABOTAGE_POLITICAL_CAPITAL_COST,
} from "@/constants/engine/cognition";

/** Minimum weeks between executions of the same domain for one heya —
 *  canonical table in constants/engine/cognition, shared with the portfolio
 *  arbiter's scheduling filter (single source since the L2 convergence). */
const EXECUTION_COOLDOWN_WEEKS: Record<string, number> = DOMAIN_COOLDOWN_WEEKS;

const RIVALRY_HEAT_DELTA = 6;

/** Player-facing surface text per executed decision domain. */
const DOMAIN_SURFACE: Record<string, [string, string]> = {
  myoseki: ["economy", "Purchased a Myoseki stock"],
  facilities: ["economy", "Upgraded stable facilities"],
  scandal: ["governance", "Moved to reduce scandal pressure"],
  favor: ["governance", "Called in a political favor"],
  rivalry: ["rivalry", "Shifted posture toward a rival stable"],
  staff: ["strategy", "Hired new staff"],
  staff_release: ["strategy", "Released non-essential staff"],
  academy: ["recruitment", "Invested in the youth academy"],
  narrative: ["media", "Issued a public statement"],
  rescue: ["economy", "Sought emergency financial rescue"],
  culture: ["culture", "Cultural observance for a rikishi"],
  sabotage: ["governance", "Leaked damaging documents about a rival stable"],
  retirement: ["strategy", "Forced a stagnant veteran into retirement"],
  exodus: ["economy", "Released an unsalaried deshi the stable could not feed"],
  sponsor: ["economy", "Recruited a new corporate sponsor"],
};

function currentWeek(world: WorldState): number {
  return world.calendar?.currentWeek ?? world.week ?? 0;
}

function onCooldown(memory: Oyakata["memory"], domain: string, week: number): boolean {
  const last = memory?.lastExecutedAt?.[domain];
  const cd = EXECUTION_COOLDOWN_WEEKS[domain] ?? 1;
  const cooling = last !== undefined && week - last < cd;
  // Probe telemetry — non-behavioral. Upper bound: in composite conditions a
  // few call sites evaluate this without certain positive intent.
  if (cooling) npcDiag(`cooldown_block:${domain}`);
  return cooling;
}

/** Spend-guarded facility upgrade — raises the weakest of the three tracks. */
function applyFacilityUpgrade(
  world: WorldState,
  heya: Heya,
  heyaId: Id,
  canSpend: (cost: number) => boolean,
  builder: ReturnType<typeof createImpactBuilder>,
  oyakata?: Oyakata
): boolean {
  const keys = ["training", "recovery", "nutrition"] as const;
  // L5 meta-lever 3 — facility investment priority: a committed posture
  // steers investment toward its priority track when that track still has
  // headroom; otherwise the default lowest-level logic applies. Directive
  // mapping: "training"→training, "medical"→recovery; "scouting" has no
  // facility-track mapping (scouting investment flows through staff, not
  // infrastructure) and falls through to the default ordering.
  const priority = metaLeverDirectives(
    oyakata?.memory?.metaAdaptation?.committedPosture,
    oyakata?.memory?.metaAdaptation?.committedFamily
  ).facilityPriority;
  const priorityTrack =
    priority === "training" ? ("training" as const) : priority === "medical" ? ("recovery" as const) : undefined;

  let target: (typeof keys)[number] | undefined;
  if (priorityTrack && heya.facilities[priorityTrack] < MAX_FACILITY_LEVEL) {
    target = priorityTrack;
  } else {
    let minLevel = Infinity;
    for (const k of keys) {
      const lvl = heya.facilities[k];
      if (lvl < MAX_FACILITY_LEVEL && lvl < minLevel) {
        minLevel = lvl;
        target = k;
      }
    }
  }
  if (!target) return false;
  // Canonical pricing — the old flat FACILITY_UPGRADE_COST (¥20M/point) was
  // unreconciled legacy drift: 25-100x what the player pays for the same
  // point through investInFacility's level-scaled table. NPCs invest through
  // the identical canonical function now, so player-NPC parity holds by
  // construction (the reserve gate above still applies on top).
  const cost = getUpgradeCostEstimate(heya, target, 1);
  if (!canSpend(cost)) {
    npcDiag("reserve_block:facilities"); // probe telemetry — non-behavioral
    return false;
  }
  const impact = investInFacility(world, heyaId, target, 1);
  if ((impact.entities?.heyaUpdates?.size ?? 0) === 0) return false;
  builder.merge(impact);
  return true;
}

/** Finance: myoseki purchase honoring the agent's prioritized pick. */
function tryMyosekiPurchase(
  world: WorldState,
  heyaId: Id,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  canSpend: (cost: number) => boolean,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  if (!decisions.finance.shouldBuyMyoseki || onCooldown(oyakata.memory, "myoseki", week)) {
    return false;
  }
  // Single pass: prefer the agent's prioritized pick when still available and
  // affordable; otherwise fall back to the cheapest eligible stock.
  let target: (typeof allStocks)[number] | undefined;
  let cheapestFallback: (typeof allStocks)[number] | undefined;
  let minAskingPrice = Infinity;
  const allStocks = Object.values(world.economy.myosekiMarket?.stocks ?? {});
  for (const s of allStocks) {
    if (
      s.status !== "available" ||
      s.askingPrice === undefined ||
      s.askingPrice <= 0 ||
      !canSpend(s.askingPrice)
    ) {
      continue;
    }
    if (s.id === decisions.finance.myosekiId) {
      target = s;
      break;
    }
    if (s.askingPrice < minAskingPrice) {
      minAskingPrice = s.askingPrice;
      cheapestFallback = s;
    }
  }
  target ??= cheapestFallback;
  if (target) {
    builder.merge(buyMyoseki(world, oyakata.id, heyaId, target.id));
    return true;
  }
  return false;
}

/** Governance: scandal reduction via political pardon or PR spend. */
function tryScandalReduction(
  world: WorldState,
  heyaId: Id,
  heya: Heya,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  canSpend: (cost: number) => boolean,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  if (
    !decisions.governance.shouldReduceScandal ||
    onCooldown(oyakata.memory, "scandal", week) ||
    (heya.scandalScore ?? 0) <= 0
  ) {
    return false;
  }
  const pardonCost = POLITICAL_FAVORS.find((f) => f.id === "governance_pardon")?.cost ?? Infinity;
  if ((heya.politicalCapital ?? 0) >= pardonCost) {
    builder.merge(PoliticalFavorsService.requestFavor(world, heyaId, "governance_pardon"));
  } else if (canSpend(SCANDAL_PR_COST)) {
    builder.merge(applyScandalPRSpend(world, heyaId));
  }
  return true;
}

/** Governance: political favor — pardon under scandal pressure, payout when
 *  tight on funds, otherwise matchmaking influence. */
function tryPoliticalFavor(
  world: WorldState,
  heyaId: Id,
  heya: Heya,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  if (!decisions.governance.shouldUsePoliticalFavor || onCooldown(oyakata.memory, "favor", week)) {
    return false;
  }
  // C11.4 reconciliation — NPC torikumi influence now flows through the
  // dedicated rivalry-domain intent (richer: direction + target + bout
  // count), never the favor fallback. The favor keeps its pardon/payout
  // roles; with neither pressure present there is no favor to call in.
  const favorId =
    (heya.scandalScore ?? 0) > 15
      ? "governance_pardon"
      : heya.funds < SCANDAL_PR_COST
        ? "advance_payout"
        : undefined;
  if (!favorId) return false;
  const impact = PoliticalFavorsService.requestFavor(world, heyaId, favorId);
  // Only count it as executed if the favor actually went through
  // (requestFavor returns an empty impact when capital is insufficient).
  const didApply = impactHasEffects(impact);
  if (didApply) {
    builder.merge(impact);
    return true;
  }
  return false;
}

/** Governance: rival sabotage — the exact monthly-stack mechanics ported
 *  unchanged: a flat political-capital debit plus the leaked-memo crisis
 *  event against the evaluation-selected target. */
function trySabotage(
  world: WorldState,
  heyaId: Id,
  heya: Heya,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  if (!decisions.governance.shouldSabotageRival || onCooldown(oyakata.memory, "sabotage", week)) {
    return false;
  }
  const cost = SABOTAGE_POLITICAL_CAPITAL_COST;
  if ((heya.politicalCapital ?? 0) < cost) return false;
  const targetId = decisions.governance.sabotageTargetId;
  const target = targetId ? world.heyas.get(targetId) : undefined;
  if (!target) return false;

  builder.updateHeya(heyaId, { politicalCapital: (heya.politicalCapital ?? 0) - cost });
  builder.logEvent(
    "NARRATIVE_CRISIS_TRIGGERED",
    "narrative",
    {
      heyaId: target.id,
      title: "Leaked Internal Memo",
      description: `An anonymous source from a rival stable has leaked damaging documents about ${target.name}'s internal conduct.`,
    },
    { importance: "major" }
  );
  return true;
}

/** Personnel: stagnation culling — forced retirement of the evaluation-
 *  selected veteran. retireRikishiFully carries the full lifecycle cascade
 *  (exact port of the monthly FORCE_RETIRE_STAGNANT execution). */
function tryForceRetire(
  world: WorldState,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  const personnel = decisions.personnel;
  if (!personnel?.shouldForceRetire || onCooldown(oyakata.memory, "retirement", week)) {
    return false;
  }
  const targetId = personnel.forceRetireTargetId;
  const target = targetId ? getRikishiAnywhere(world, targetId) : undefined;
  if (!target || target.isRetired) return false;
  retireRikishiFully(world, target, "Forced retirement due to stable restructuring", builder);
  return true;
}

/** Personnel: insolvency exodus — oldest unsalaried deshi retires into
 *  financial hardship (exact port of the monthly inline exodus). */
function tryInsolvencyExodus(
  world: WorldState,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  const personnel = decisions.personnel;
  if (!personnel?.shouldInsolvencyExodus || onCooldown(oyakata.memory, "exodus", week)) {
    return false;
  }
  const targetId = personnel.exodusTargetId;
  if (!targetId) return false;
  const target = getRikishiAnywhere(world, targetId);
  if (!target || target.isRetired) return false;
  builder.retireRikishi(targetId, world.year, "Financial Hardship");
  return true;
}

/** Finance: sponsor courtship — executes the kernel-selected dry evaluation
 *  through the same writes the monthly stack used (fee debit, relationship +
 *  koenkai mirror, surfacing event). Reserve-gated like other discretionary
 *  spends; re-validates the sponsor is still unattached to this heya. */
function trySponsorRecruitment(
  world: WorldState,
  heyaId: Id,
  heya: Heya,
  oyakata: Oyakata,
  decisions: AgentDecisions,
  week: number,
  canSpend: (cost: number) => boolean,
  builder: ReturnType<typeof createImpactBuilder>,
  explanationContext?: DecisionExplanationContext
): boolean {
  const sponsor = decisions.sponsor;
  if (!sponsor?.shouldRecruitSponsor || !sponsor.sponsorId) return false;
  if (onCooldown(oyakata.memory, "sponsor", week)) return false;
  if (!canSpend(sponsor.costYen)) return false;
  const pool = world.economy.sponsorPool;
  const target = pool?.sponsors?.get(sponsor.sponsorId);
  if (!target || !target.active) return false;
  if (target.relationships?.some((rel) => rel.targetId === heyaId)) return false;

  builder.merge(
    executeSponsorRecruitment(world, heya, oyakata, {
      shouldRecruit: true,
      sponsorId: sponsor.sponsorId,
      sponsorTier: sponsor.sponsorTier,
      sponsorDisplayName: sponsor.sponsorDisplayName,
      costYen: sponsor.costYen,
      relationshipStrength: sponsor.relationshipStrength,
      reasoning: sponsor.reasoning ?? "Standard sponsor recruitment",
    }, explanationContext)
  );
  return true;
}

/**
 * L4B/C10 — transfer market execution. All three channels are thin canonical
 * pass-throughs over the shared market machinery the player commands use:
 * validation is identical in both directions by construction.
 */
function tryTransferOffer(
  world: WorldState,
  heyaId: Id,
  oyakata: Oyakata,
  decisions: AgentDecisions,
  week: number,
  canSpend: (cost: number) => boolean,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  const transfers = decisions.transfers;
  if (!transfers?.offerListingId || !transfers.offerAmountYen) return false;
  if (onCooldown(oyakata.memory, "transfer_offer", week)) return false;
  if (!canSpend(transfers.offerAmountYen)) return false;
  const res = makeTransferOffer(world, transfers.offerListingId, heyaId, transfers.offerAmountYen);
  if (!res.ok) return false;
  builder.merge(res.impact);
  return true;
}

function tryProactiveTransferListing(
  world: WorldState,
  heyaId: Id,
  decisions: AgentDecisions,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  const transfers = decisions.transfers;
  if (!transfers?.proactiveListRikishiId) return false;
  const target = world.rikishi.get(transfers.proactiveListRikishiId);
  if (!target || target.heyaId !== heyaId) return false;
  const market = world.economy?.transferMarket ?? { listings: [], completedLog: [] };
  const res = createTransferListing(world, transfers.proactiveListRikishiId, market, {
    consentPreGranted: false,
  });
  if (!res.ok) {
    // Consent-refusal incidents carry their cost intrinsically — merge it
    // even though the listing itself failed.
    if (res.impact) builder.merge(res.impact);
    return false;
  }
  builder.merge(res.impact);
  return true;
}

/**
 * Cold-feet withdrawal — the granted seek_transfer is preempted BEFORE it
 * converts: clear the pending flag and apply the contract's exact cost
 * (restlessness +10, loyalty drop one band). No listing ever exists.
 */
function tryColdFeetWithdrawal(
  world: WorldState,
  heyaId: Id,
  decisions: AgentDecisions,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  const transfers = decisions.transfers;
  if (!transfers?.coldFeetWithdrawRikishiId) return false;
  const rikishi = world.rikishi.get(transfers.coldFeetWithdrawRikishiId);
  if (!rikishi?.transferListed || rikishi.heyaId !== heyaId) return false;
  const agency = rikishi.agency;
  const ladder = ["loyal", "wavering", "restless", "discontent"] as const;
  const idx = agency ? ladder.indexOf(agency.loyaltyBand) : 1;
  builder.updateRikishi(rikishi.id, {
    transferListed: false,
    ...(agency
      ? {
          agency: {
            ...agency,
            restlessness: Math.min(100, agency.restlessness + TRANSFER_WITHDRAW_RESTLESSNESS),
            loyaltyBand: ladder[Math.min(ladder.length - 1, idx + 1)],
          },
        }
      : {}),
  });
  builder.logEvent(
    "LIFECYCLE_EVENT",
    "career",
    {
      rikishiId: rikishi.id,
      heyaId,
      shikona: rikishi.shikona || rikishi.name,
      status: "transfer_blocked",
      reason: "The oyakata reconsidered — the departure is refused after all",
    },
    { rikishiId: rikishi.id, heyaId, importance: "notable" }
  );
  return true;
}

/**
 * L4A/C9 — dispatch the portfolio-selected scouting mission through the
 * canonical `sendScout` mechanics: identical cost table, staff validation,
 * and return-week processing as the player path. The kernel already debited
 * attention; sendScout itself enforces funds sufficiency and per-scout
 * uniqueness, so execution is a thin canonical pass-through.
 */
function tryScoutMissionDispatch(
  world: WorldState,
  heyaId: Id,
  oyakata: Oyakata,
  decisions: AgentDecisions,
  week: number,
  canSpend: (cost: number) => boolean,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  const scouting = decisions.scouting;
  if (!scouting?.missionTier || !scouting.missionScoutStaffId) return false;
  if (onCooldown(oyakata.memory, "scouting", week)) return false;
  if (!canSpend(scouting.missionCostYen ?? 0)) return false;
  const impact = sendScout(world, heyaId, scouting.missionScoutStaffId, scouting.missionTier);
  // sendScout no-ops (empty impact) when its own validation fails — the
  // scout left the heya, a duplicate mission is in flight, or funds moved
  // since evaluation. Detect the enqueue rather than assuming it.
  const missionCount = impact.recruitmentUpdates?.activeScoutMissions?.length ?? 0;
  const priorCount = (world.recruitment.activeScoutMissions ?? []).length;
  if (missionCount <= priorCount) return false;
  builder.merge(impact);
  return true;
}

/**
 * C11.4 — torikumi influence registration. Executes the canonical
 * registration (the ONLY implementation — player favor and NPC intent share
 * it): exact capital debit, basho-scoped registration write, whisper event.
 * The memory cooldown is stamped only on success — rejection is free, so a
 * heya blocked by the basho cooldown simply stops re-proposing through the
 * registration state's own rejection.
 */
function tryTorikumiInfluence(
  world: WorldState,
  heyaId: Id,
  heya: Heya,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  const reg = decisions.rivalry.influenceRegistration;
  if (!reg || onCooldown(oyakata.memory, "torikumi_influence", week)) return false;

  const result = registerTorikumiInfluence(world, heyaId, {
    direction: reg.direction,
    target: reg.target,
    boutsTotal: reg.boutsTotal,
  });
  if (!result.ok || !result.registration) return false;

  // Capital debit — exact, at registration.
  builder.updateHeya(heyaId, {
    politicalCapital: (heya.politicalCapital ?? 0) + (result.capitalDelta ?? 0),
  });

  // Registration write — read the EFFECTIVE view: two heyas registering in
  // one weekly batch must compose (arrays wholesale-replace across impacts,
  // so a frozen-base read here would lose the first registration). Replaces
  // any stale prior-basho state wholesale — registrations are basho-scoped.
  const prior = worldWithQueuedFields(world, builder).competition?.torikumiInfluence;
  const registrations =
    prior && prior.bashoId === torikumiBashoKey(world)
      ? [...prior.registrations, result.registration]
      : [result.registration];
  builder.updateCompetition({
    torikumiInfluence: {
      bashoId: torikumiBashoKey(world),
      registrations,
    },
  });

  // The scheduling-whispers event — minor visibility, always emitted.
  if (result.whisperEvent) {
    builder.logEvent(
      "SCHEDULING_WHISPERS",
      "basho",
      {
        heyaId,
        direction: reg.direction,
        summary: result.whisperEvent.summary,
      },
      { heyaId, importance: "minor" }
    );
  }
  return true;
}

/**
 * Rivalry: shift heat on EXACTLY the typed target the agent addressed (C11.2).
 * The pre-L5 execution re-selected "the hottest heya rivalry involving this
 * heya" — discarding the agent's choice entirely. Now the decision carries
 * the typed target through; execution validates it against the escalating
 * heya's portfolio and applies the shift with C11.3 bounded propagation.
 */
function tryRivalryShift(
  world: WorldState,
  heyaId: Id,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  if (
    !(decisions.rivalry.escalateRivalry || decisions.rivalry.deescalateRivalry) ||
    onCooldown(oyakata.memory, "rivalry", week)
  ) {
    return false;
  }
  const rivalriesState = world.narrative.rivalriesState;
  if (!rivalriesState) return false;
  const target = decisions.rivalry.target;
  if (!target) return false;

  // C11.2 — runtime validation: the target must exist and involve this heya.
  // An invalid target is a type-confusion event — counted in probe telemetry,
  // never silently re-targeted.
  if (!validateRivalryTarget(world, heyaId, target)) {
    npcDiag("focus_rival_target");
    return false;
  }

  const delta = decisions.rivalry.escalateRivalry ? RIVALRY_HEAT_DELTA : -RIVALRY_HEAT_DELTA;
  // L8 perf — write the minimal escalation patch, not the full-registry
  // snapshot: deep-union merge composes disjoint pair rows exactly, and the
  // ~9k-key copy per escalation was measured write amplification. The patch
  // is structurally a valid sparse RivalriesState (version carried).
  const patch = computeRivalryEscalationPatch(rivalriesState, heyaId, target, delta, world);
  if (!patch) return false;
  const nextState = {
    version: rivalriesState.version,
    pairs: patch.pairs,
    heyaRivalryPairs: patch.heyaRivalryPairs,
  } as RivalriesState;
  builder.updateNarrative({
    rivalriesState: nextState,
  });

  // Surfacing: read the post-shift heat of the exact target for the event.
  let postHeat: number;
  let rivalHeyaId: Id | undefined;
  if (target.kind === "heya") {
    const key = makeRivalryKey(heyaId, target.heyaId);
    postHeat = nextState.heyaRivalryPairs?.[key]?.heat ?? 0;
    rivalHeyaId = target.heyaId;
  } else {
    postHeat = nextState.pairs[target.pairKey]?.heat ?? 0;
    const pair = nextState.pairs[target.pairKey];
    if (pair) {
      const aHeya = world.rikishi.get(pair.aId)?.heyaId;
      rivalHeyaId = aHeya === heyaId ? world.rikishi.get(pair.bId)?.heyaId : aHeya;
    }
  }
  builder.logEvent(
    "RIVAL_POSTURE",
    "ai_rival_posture",
    {
      heyaId,
      posture: delta > 0 ? "aggressive" : "conciliatory",
      rivalHeyaId,
      targetKind: target.kind,
      heat: postHeat,
      vendetta: delta > 0 && decisions.rivalry.vendetta === true,
    },
    { heyaId, importance: "minor" }
  );
  return true;
}

/** Infrastructure: staff hires and youth-academy build/upgrade. */
function tryInfrastructure(
  world: WorldState,
  heyaId: Id,
  heya: Heya,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  spendConstrained: boolean,
  smallSpendReserveYen: number,
  executedDomains: string[],
  builder: ReturnType<typeof createImpactBuilder>
): void {
  const infra = decisions.infrastructure;
  if (!infra) return;

  // Staff hires and academy work are small discretionary spends — require
  // the heya to hold the burn-derived operating reserve before committing them.
  const hasReserveForSmallSpend = !spendConstrained && heya.funds >= smallSpendReserveYen;
  if (
    infra.shouldHireStaff &&
    !onCooldown(oyakata.memory, "staff", week) &&
    !onCooldown(oyakata.memory, "staff_release", week) &&
    hasReserveForSmallSpend
  ) {
    const impact = hireStaff(world, heyaId, (infra.staffRole ?? "scout") as StaffRole);
    if ((impact.collections?.staffToAdd?.length ?? 0) > 0) {
      builder.merge(impact);
      executedDomains.push("staff");
    }
  }

  const wantsAcademy = infra.shouldBuildAcademy || infra.shouldUpgradeAcademy;
  if (wantsAcademy && !onCooldown(oyakata.memory, "academy", week) && hasReserveForSmallSpend) {
    const hasAcademy = !!heya.youthAcademy;
    const impact = hasAcademy
      ? upgradeYouthAcademy(world, heyaId)
      : buildYouthAcademy(world, heyaId);
    if ((impact.entities?.heyaUpdates?.size ?? 0) > 0) {
      builder.merge(impact);
      executedDomains.push("academy");
    }
  }

  // Facility wear: NPC stables refurbish a facility once its condition drops
  // below the repair threshold and they hold the small-spend reserve.
  if (hasReserveForSmallSpend && heya.infrastructure) {
    for (const [facilityId, state] of Object.entries(heya.infrastructure)) {
      const condition = state?.condition ?? 100;
      if (state?.status !== "active" || condition >= NPC_FACILITY_REPAIR_THRESHOLD) continue;
      const def = FACILITY_REGISTRY[facilityId as FacilityId];
      if (!def) continue;
      const cost = repairCostFor(def, condition);
      if (heya.funds - cost < smallSpendReserveYen) continue;
      builder.merge(repairFacility(world, heyaId, facilityId as FacilityId));
      break; // one refurbish per decision pass
    }
  }
}

/** Culture: NPCs use the exact paid consultation/ritual service available to the player. */
function tryCulturalAction(
  world: WorldState,
  heyaId: Id,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  canSpend: (cost: number) => boolean,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  const culture = decisions.culture;
  if (
    !culture?.shouldAct ||
    !culture.targetPersonId ||
    !culture.action ||
    onCooldown(oyakata.memory, "culture", week)
  ) {
    return false;
  }
  const request = {
    kind: culture.action,
    actorHeyaId: heyaId,
    targetPersonId: culture.targetPersonId,
    tradition: culture.tradition,
    ritual: culture.ritual,
    date: getWorldCivilDate(world),
    actor: "npc" as const,
    requestId: `npc-culture-${heyaId}-${week}`,
  };
  const quote = quoteCulturalAction(request);
  if (!quote.ok || !canSpend(quote.costYen)) {
    if (quote.ok) npcDiag("reserve_block:culture"); // probe telemetry — non-behavioral
    return false;
  }
  const committed = commitCulturalAction(world, request);
  if (committed.result.status !== "applied") return false;
  builder.merge(committed.impact);
  return true;
}

/** Narrative: agent-triggered public event via the Bard event map. */
function tryNarrativeEvent(
  world: WorldState,
  heyaId: Id,
  heya: Heya,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  builder: ReturnType<typeof createImpactBuilder>
): boolean {
  // WS6 — sanctioned/probation heyas keep low visibility: no public-facing
  // narrative pushes while under governance sanction (canon: sanctioned
  // stables suppress media activity until status restores).
  const lowVisibility =
    heya.governanceStatus === "sanctioned" || heya.governanceStatus === "probation";
  if (
    !decisions.narrative.shouldTriggerEvent ||
    !decisions.narrative.eventType ||
    lowVisibility ||
    onCooldown(oyakata.memory, "narrative", week)
  ) {
    return false;
  }
  const mapEntry = narrativeEventMap[decisions.narrative.eventType];
  // Every mapped template requires %SHIKONA% — without a resolved rikishi
  // the event would render [MISSING: SHIKONA]; skip rather than emit a
  // broken headline.
  const subject = decisions.narrative.rikishiId
    ? getRikishiAnywhere(world, decisions.narrative.rikishiId)
    : undefined;
  if (!mapEntry || !subject) return false;

  const rng = rngForWorld(
    world,
    "narrative",
    `npc-event-${decisions.narrative.eventType}-${heyaId}-${week}`
  );
  const ctx = {
    heya: heya.name,
    heyaId,
    shikona: subject.shikona,
    rikishiId: subject.id,
    SHIKONA: subject.shikona,
    HEYA: heya.name,
  };
  const titleRes = BardEngine.resolve(rng, mapEntry.titlePath, ctx);
  const summaryRes = BardEngine.resolve(rng, mapEntry.summaryPath, ctx);
  builder.logEvent(
    mapEntry.eventType,
    "narrative",
    { ...ctx, title: titleRes.text, summary: summaryRes.text },
    { heyaId, importance: mapEntry.importance }
  );
  return true;
}

/**
 * L7/C13 — the explanation context threaded from the kernel review into the
 * decision events: what was perceived (qualitative band language only),
 * what constraint mattered (plain-language), and the correlation id that
 * joins the decision to its outcome-attribution record. Everything here is
 * composed at the arbitration seam — execution never re-derives it.
 */
export interface DecisionExplanationContext {
  perceived?: string;
  constraint?: string;
  correlationId?: string;
  /** tier-2 insider motive texture — visibility-gated at projection time. */
  rationale?: string;
}

/** Plain-language constraint vocabulary — the C13 constraint answers. */
const CONSTRAINT_LANGUAGE: Record<string, string> = {
  cooldown: "the domain was still cooling down from the last move",
  insufficient_funds: "the reserve floor held discretionary spending back",
  insufficient_resource: "a needed resource was already spoken for",
  attention_budget: "the oyakata's attention was spread across other matters",
  excluded_alternative: "a rival course of action won out instead",
  hysteresis: "the standing posture had not yet shifted far enough",
  below_threshold: "the situation had not yet crossed the line for action",
  sanctions: "governance sanctions tied the stable's hands",
};

export function constraintLanguage(reason: string): string {
  return CONSTRAINT_LANGUAGE[reason] ?? "circumstances constrained the stable's room to move";
}

/**
 * Tier-2 insider motive texture, keyed by the oyakata's mood at decision
 * time — the one motive signal that is causally true, because the mood
 * shaped the cognition weights that produced the decision (L6/C8). The
 * register is rumor ("they say") — insider knowledge is texture, not
 * telemetry. No trait numbers ever enter these strings.
 */
const RATIONALE_BY_MOOD: Record<string, string> = {
  content: "they say the house is at ease — the moves are patience, not worry",
  determined: "they say the oyakata has set his jaw — a course is chosen and he means to hold it",
  anxious: "they say the pressure is eating at him — the moves of a man looking over his shoulder",
  frustrated: "they say results have soured his temper — the patience wears thin in that house",
  furious: "they say he is furious — the kind of anger that makes for rash calls",
  obsessed: "they say he can think of nothing else — one fixed idea drives every call",
  defeated: "they say the fight has gone out of him — a man managing the inevitable",
  inspired: "they say something has lit a fire in that house — ambition beyond the ledger",
};

/**
 * Compose the C13 explanation context for one kernel review. Qualitative
 * only: band labels and plain-language constraints — never a number.
 * `perceived` answers "what was perceived"; the constraint is the portfolio's
 * dominant deferral reason (the constraint that actually bound this cycle),
 * omitted when nothing was constrained; the rationale is mood texture,
 * tier-2 gated at read time by the visibility projection.
 */
export function composeDecisionExplanation(
  finance: { band: string; trajectory: string },
  portfolio: {
    correlationId: string;
    deferred: Array<{ intentId: string; reason: string }>;
    vetoed: Array<{ intentId: string; violations: string[] }>;
  },
  mood?: string
): DecisionExplanationContext {
  const perceived =
    finance.trajectory === "stable"
      ? `finances ${finance.band}`
      : `finances ${finance.band} and ${finance.trajectory}`;
  const ctx: DecisionExplanationContext = { perceived, correlationId: portfolio.correlationId };
  if (portfolio.deferred.length > 0) {
    // the dominant constraint — most frequent deferral reason this review
    const counts = new Map<string, number>();
    for (const d of portfolio.deferred) counts.set(d.reason, (counts.get(d.reason) ?? 0) + 1);
    let dominant = portfolio.deferred[0].reason;
    let best = 0;
    for (const [reason, n] of counts) {
      if (n > best) {
        best = n;
        dominant = reason;
      }
    }
    ctx.constraint = constraintLanguage(dominant);
  } else if (portfolio.vetoed.length > 0) {
    // Veto violations name the action they blocked ("insufficient political
    // capital for sabotage") — quoting them verbatim would leak covert
    // intent into a tier-1 answer. The honest tier-1 statement is generic:
    // a move the stable weighed had no legal path. (Rare edge — deferral
    // reasons cover the common constraint cases.)
    ctx.constraint = "the rules of the game left no legal path for one of the moves it weighed";
  }
  if (mood && RATIONALE_BY_MOOD[mood]) ctx.rationale = RATIONALE_BY_MOOD[mood];
  return ctx;
}

/** Persist per-domain cooldowns and emit one NPC_MANAGER_DECISION event each. */
function persistCooldownsAndSurface(
  oyakata: Oyakata,
  heyaId: Id,
  week: number,
  executedDomains: string[],
  builder: ReturnType<typeof createImpactBuilder>,
  explanationContext?: DecisionExplanationContext
): void {
  if (executedDomains.length === 0) return;
  const memory = getMemory(oyakata, week);
  const lastExecutedAt = { ...(memory.lastExecutedAt ?? {}) };
  for (const d of executedDomains) lastExecutedAt[d] = week;
  // Minimal-patch write (impact composition discipline): the full-memory
  // snapshot this replaced clobbered same-review memory writes at batch
  // merge — the L6 attribution records/learningStats written after dispatch
  // were silently reset by this stale snapshot every executing week. Deep
  // union composes disjoint nested subfields, so the cooldown leaf is the
  // only thing this write may carry.
  builder.updateOyakata(oyakata.id, {
    memory: { lastExecutedAt },
  });
  // One canonical decision event per executed domain — feeds the NPC agent
  // feed and keeps the NPC_MANAGER_DECISION audit contract.
  for (const d of executedDomains) {
    const [category, decision] = DOMAIN_SURFACE[d] ?? ["strategy", `Acted on ${d}`];
    builder.logEvent(
      "NPC_MANAGER_DECISION",
      "ai_decision",
      {
        heyaId,
        category,
        decision,
        domain: d,
        executed: true,
        archetype: oyakata.archetype,
        // C13 — the four-question explanation context. Tier-3 internals
        // (trait values, exact utility, exact reserve targets) never enter
        // this payload: perceived is band language, constraint plain text.
        ...(explanationContext
          ? {
              explanation: {
                ...(explanationContext.perceived ? { perceived: explanationContext.perceived } : {}),
                ...(explanationContext.constraint ? { constraint: explanationContext.constraint } : {}),
                ...(explanationContext.correlationId
                  ? { correlationId: explanationContext.correlationId }
                  : {}),
                ...(explanationContext.rationale ? { rationale: explanationContext.rationale } : {}),
              },
            }
          : {}),
      },
      { heyaId }
    );
  }
}

/** L3 austerity channels — staff release and loan prepayment, both through
 *  their canonical player-parity machinery. Extracted from executeAgentDecisions
 *  for the function-length budget; pushes telemetry domains on success. */
function executeAusterityChannels(
  world: WorldState,
  heyaId: Id,
  heya: Heya,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  week: number,
  canSpend: (cost: number) => boolean,
  builder: ReturnType<typeof createImpactBuilder>,
  executedDomains: string[]
): void {
  // Austerity staff release through the canonical fireStaff machinery.
  // The staff hiring channel writes decisions.infrastructure; the fire intent
  // carries its target ref — execution validates the target is still rostered.
  const fireStaffTarget = decisions.personnel?.fireStaffId;
  if (
    fireStaffTarget &&
    (heya.staffIds ?? []).includes(fireStaffTarget) &&
    !onCooldown(oyakata.memory, "staff", week) &&
    !onCooldown(oyakata.memory, "staff_release", week)
  ) {
    const impact = fireStaff(world, heyaId, fireStaffTarget);
    if ((impact.entities?.heyaUpdates?.size ?? 0) > 0) {
      builder.merge(impact);
      // Distinct telemetry domain: a release is austerity, not discretionary
      // spend — collapsing both into "staff" made rescue+release look like
      // the rescue+investment contradiction the probe forbids.
      executedDomains.push("staff_release");
    }
  }

  // Loan prepayment through the canonical player-parity machinery.
  if (decisions.finance.prepayLoanId && !onCooldown(oyakata.memory, "loan_prepayment", week)) {
    const loan = (heya.activeLoans ?? []).find((l) => l.id === decisions.finance.prepayLoanId);
    if (loan && canSpend(loan.remainingBalance)) {
      const impact = prepayLoan(world, heyaId, loan.id);
      if ((impact.entities?.heyaUpdates?.size ?? 0) > 0) {
        builder.merge(impact);
        executedDomains.push("loan_prepayment");
      }
    }
  }
}

/**
 * Executes an NPC agent's queued decisions through the shared domain services and collects the resulting StateImpacts.
 */
export function executeAgentDecisions(
  world: WorldState,
  heyaId: Id,
  decisions: AgentDecisions,
  oyakata: Oyakata,
  explanationContext?: DecisionExplanationContext
): StateImpact {
  const builder = createImpactBuilder("executeAgentDecisions");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const week = currentWeek(world);
  const executedDomains: string[] = [];

  // Discretionary spending guard: never execute a spend that would push the
  // heya below its burn-derived operating reserve or that fires while the
  // runway band is already critical/desperate.
  // C2 rule 6: the flat ¥5M floor is replaced by monthlyBurn × min(reserveTargetMonths, 2)
  // for small spends and monthlyBurn × reserveTargetMonths for portfolio spends.
  // The reserve target is the documented L1 interim (C4 policy projection lands in L2).
  const financeAssessment = buildFinanceAssessment(world, heyaId, {
    reserveTargetMonths: L1_INTERIM_RESERVE_TARGET_MONTHS,
  });
  // Own-stable ledger truth (C2 rule 1): the spend gate reads the exact fresh
  // assessment band, never the weekly-published public cache — the cache lags
  // the settled position and is the cross-heya fog channel, not own-ledger truth.
  const spendConstrained =
    financeAssessment.band === "desperate" || financeAssessment.band === "critical";
  const smallSpendReserveYen =
    financeAssessment.monthlyBurn * Math.min(financeAssessment.reserveTargetMonths, 2);
  const portfolioReserveYen = financeAssessment.monthlyBurn * financeAssessment.reserveTargetMonths;
  const canSpend = (cost: number) =>
    !spendConstrained && heya.funds - cost >= portfolioReserveYen;

  // ── Finance ────────────────────────────────────────────────────────────
  // WS5 — crisis rescue: a desperate stable proactively pursues its elected
  // rescue path instead of waiting for the basho-end governance review.
  if (decisions.finance.shouldSeekRescue && !onCooldown(oyakata.memory, "rescue", week)) {
    applyCrisisRescue(world, builder, heya, decisions.finance.rescueMenu ?? "bailout_loan");
    executedDomains.push("rescue");
  }

  executeAusterityChannels(world, heyaId, heya, decisions, oyakata, week, canSpend, builder, executedDomains);

  if (tryMyosekiPurchase(world, heyaId, decisions, oyakata, week, canSpend, builder)) {
    executedDomains.push("myoseki");
  }

  if (
    decisions.finance.shouldInvestInFacilities &&
    !onCooldown(oyakata.memory, "facilities", week) &&
    applyFacilityUpgrade(world, heya, heyaId, canSpend, builder, oyakata)
  ) {
    executedDomains.push("facilities");
  }

  if (trySponsorRecruitment(world, heyaId, heya, oyakata, decisions, week, canSpend, builder, explanationContext)) {
    executedDomains.push("sponsor");
  }

  // ── Scouting: mission dispatch (L4A — canonical sendScout path) ──────
  if (tryScoutMissionDispatch(world, heyaId, oyakata, decisions, week, canSpend, builder)) {
    executedDomains.push("scouting");
  }

  // ── Transfers: market pursuit / proactive listing / cold feet (L4B/C10) ──
  if (tryTransferOffer(world, heyaId, oyakata, decisions, week, canSpend, builder)) {
    executedDomains.push("transfers");
  }
  if (tryProactiveTransferListing(world, heyaId, decisions, builder)) {
    executedDomains.push("transfers");
  }
  if (tryColdFeetWithdrawal(world, heyaId, decisions, builder)) {
    executedDomains.push("transfers");
  }

  // ── Governance ─────────────────────────────────────────────────────────
  if (tryScandalReduction(world, heyaId, heya, decisions, oyakata, week, canSpend, builder)) {
    executedDomains.push("scandal");
  }

  if (tryPoliticalFavor(world, heyaId, heya, decisions, oyakata, week, builder)) {
    executedDomains.push("favor");
  }

  if (trySabotage(world, heyaId, heya, decisions, oyakata, week, builder)) {
    executedDomains.push("sabotage");
  }

  // ── Personnel: roster culling (L2 convergence — folded monthly stack) ──
  if (tryForceRetire(world, decisions, oyakata, week, builder)) {
    executedDomains.push("retirement");
  }

  if (tryInsolvencyExodus(world, decisions, oyakata, week, builder)) {
    executedDomains.push("exodus");
  }

  // ── Rivalry ────────────────────────────────────────────────────────────
  if (tryRivalryShift(world, heyaId, decisions, oyakata, week, builder)) {
    executedDomains.push("rivalry");
  }

  if (tryTorikumiInfluence(world, heyaId, heya, decisions, oyakata, week, builder)) {
    executedDomains.push("torikumi_influence");
  }

  // ── Infrastructure: staff + youth academy ──────────────────────────────
  tryInfrastructure(
    world,
    heyaId,
    heya,
    decisions,
    oyakata,
    week,
    spendConstrained,
    smallSpendReserveYen,
    executedDomains,
    builder
  );

  // ── Recruitment policy handoff ─────────────────────────────────────────
  // Standing policy consumed by fillVacanciesForNPCWithBidding at both call
  // sites (weekly gap controller + monthly NPC tick).
  {
    const policies = { ...(world.recruitment.npcBidPolicies ?? {}) };
    policies[heyaId] = {
      shouldBid: decisions.recruitment.shouldBid,
      maxBid: decisions.recruitment.maxBid,
      bidStrategy: decisions.recruitment.bidStrategy,
    };
    builder.updateRecruitment({ npcBidPolicies: policies });
  }

  // ── Culture ────────────────────────────────────────────────────────────
  if (tryCulturalAction(world, heyaId, decisions, oyakata, week, canSpend, builder)) {
    executedDomains.push("culture");
  }

  // ── Narrative ──────────────────────────────────────────────────────────
  if (tryNarrativeEvent(world, heyaId, heya, decisions, oyakata, week, builder)) {
    executedDomains.push("narrative");
  }

  // ── Cooldown persistence + decision surfacing ──────────────────────────
  persistCooldownsAndSurface(oyakata, heyaId, week, executedDomains, builder, explanationContext);

  return builder.build();
}

/**
 * WS5/C12 — apply a persona-chosen crisis rescue path through canonical
 * systems only. OBLIGATION-MODELED (L3): no free cash — every injection
 * creates its modeled obligation:
 *   - bailout_loan    → association bridge loan: a REAL loan entity through
 *     the canonical loan machinery — principal min(¥10M, max(¥2M, −funds+¥2M)),
 *     24 months, 8%, JSA creditor; mutually exclusive with any existing
 *     canonical loan (one rescue per crisis window);
 *   - faction_appeal  → ichimon solidarity cash ¥10M + a factionObligation
 *     record: −15 political capital amortized −3/month ×5 (negative capital
 *     blocks favor usage until repaid) plus a favor the ichimon may call
 *     within 2 years;
 *   - sponsor_drive   → scaled emergency koenkai drive + real donor cost:
 *     member-count erosion −10% (rounded down, min −1) and a 6-month donor-
 *     fatigue cooldown halving sponsor recruitment utility.
 * All paths are deterministic; the gratis bridge grant is extinct.
 */
export function applyCrisisRescue(
  world: WorldState,
  builder: ReturnType<typeof createImpactBuilder>,
  heya: NonNullable<ReturnType<typeof getHeya>>,
  menu: "sponsor_drive" | "bailout_loan" | "faction_appeal"
): void {
  const week = world.calendar?.currentWeek ?? world.week ?? 0;

  if (menu === "bailout_loan") {
    const terms = modelAssociationBridgeLoan(heya.funds ?? 0, heya);
    if (!terms.eligible) {
      // Mutually exclusive per C12.1 — a stable already carrying canonical
      // debt gets no stacked bridge loan; the crisis machinery escalates
      // toward merger-solicitation instead of a grant treadmill.
      builder.logEvent(
        "FINANCIAL_ALERT",
        "economy",
        {
          incident: "bridge_loan_refused_existing_debt",
          heyaId: heya.id,
          reason: "Association declines bridge loan — existing canonical debt outstanding.",
          status: heya.runwayBand,
        },
        { heyaId: heya.id, importance: "notable" }
      );
      return;
    }
    const rng = rngForWorld(
      world,
      "economy",
      `bridge_loan_${heya.id}_${world.year}_${week}_${heya.activeLoans?.length ?? 0}`
    );
    const loan = createLoanObject(
      world,
      heya.id,
      {
        loanType: "emergency",
        interestRate: terms.interestRate,
        providerName: "Sumo Association",
        stringsAttached: ["jsa_creditor", "governance_review_on_default"],
        principal: terms.principal,
        months: terms.months,
      },
      rng
    );
    builder.updateHeya(heya.id, {
      funds: (heya.funds ?? 0) + terms.principal,
      activeLoans: [...(heya.activeLoans ?? []), loan],
    });
    builder.logEvent(
      "FINANCIAL_ALERT",
      "economy",
      {
        incident: "association_bridge_loan",
        heyaId: heya.id,
        money: terms.principal,
        reason: "Association bridge loan issued — repayable, JSA-creditor, governance-reviewed.",
        status: heya.runwayBand,
      },
      { heyaId: heya.id, importance: "major" }
    );
    return;
  }

  if (menu === "faction_appeal") {
    // Ichimon solidarity — real cash, real obligation. The ichimon's support
    // is never a gift: political-capital debt amortizes over 5 months and a
    // callable favor is tagged for up to 2 years.
    const obligation = modelFactionObligation(week);
    builder.updateHeya(heya.id, {
      funds: (heya.funds ?? 0) + FACTION_BAILOUT_AMOUNT,
      reputation: Math.max(0, (heya.reputation ?? 50) - 10),
      scandalScore: Math.min(100, (heya.scandalScore ?? 0) + 10),
      factionObligation: obligation,
    });
    builder.logEvent(
      "GOVERNANCE_RULING",
      "economy",
      {
        incident: "faction_appeal",
        heyaId: heya.id,
        heyaname: heya.name,
        money: FACTION_BAILOUT_AMOUNT,
        reason: "Stable appeals to its ichimon for emergency support — capital debt and a favor owed in return.",
        status: heya.runwayBand,
      },
      { heyaId: heya.id, importance: "notable" }
    );
    return;
  }

  // sponsor_drive: emergency koenkai drive — a modest injection scaled to
  // existing koenkai strength, never exceeding one month of operating burn.
  // C12.3: the drive costs the koenkai itself — donor fatigue is real.
  const koenkai = world.economy.sponsorPool?.koenkais.get(heya.koenkaiId ?? "");
  const koenkaiMembers = koenkai?.members.length ?? 100;
  const boost = Math.min(2_000_000, Math.max(250_000, Math.floor(koenkaiMembers * 2000)));
  const erosion = modelSponsorDriveErosion(koenkaiMembers);
  builder.updateHeya(heya.id, {
    funds: (heya.funds ?? 0) + boost,
    sponsorDriveFatigueMonthsRemaining: erosion.fatigueMonths,
  });
  // Member erosion: the weakest supporters drift away — deterministic order
  // (strength ascending, then relId for stability).
  if (koenkai && erosion.membersLost > 0 && world.economy.sponsorPool) {
    const pool = world.economy.sponsorPool;
    const sorted = [...koenkai.members].sort(
      (a, b) => a.strength - b.strength || (a.relId < b.relId ? -1 : 1)
    );
    const dropped = new Set(sorted.slice(0, erosion.membersLost).map((m) => m.relId));
    const survivors = koenkai.members.filter((m) => !dropped.has(m.relId));
    const koenkais = new Map(pool.koenkais);
    koenkais.set(koenkai.koenkaiId, { ...koenkai, members: survivors });
    builder.updateEconomy({ sponsorPool: { ...pool, koenkais } });
  }
  builder.logEvent(
    "FINANCIAL_ALERT",
    "economy",
    {
      incident: "emergency_sponsor_drive",
      heyaId: heya.id,
      money: boost,
      membersLost: erosion.membersLost,
      reason: "Emergency supporter drive raises stopgap funds — donor fatigue and member erosion follow.",
      status: heya.runwayBand,
    },
    { heyaId: heya.id, importance: "notable" }
  );
}
