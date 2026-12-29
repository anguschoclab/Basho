/**
 * npcSponsorStrategyHelpers.ts
 *
 * Helper functions for NPC sponsor strategy.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { SponsorRelationship, SponsorRole } from "@/engine/types/sponsors";
import { rngForWorld } from "@/engine/core/rng";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { isSponsorPlayerRelevant } from "@/engine/npc/eventSurfacing";
import { compareSponsorAffinity } from "@/engine/economy/sponsorshipQueries";
import {
  SPONSOR_RECRUITMENT_COSTS,
} from "@/constants/engine/economic";
import { SPONSOR_RESIGN_COOLDOWN_WEEKS } from "@/constants/engine/economyExtended";
import {
  buildFinanceAssessment,
  L1_INTERIM_RESERVE_TARGET_MONTHS,
} from "@/engine/npc/cognition/stateAssessment";

// @keep-export calculateRunwayMonths — live via same-file/dispatch call or public API contract
/**
 * Months of runway at the current burn rate — drives how aggressively the NPC
 * pursues sponsors. L1 unified financial truth: exact canonical derivation,
 * never the roster/facility approximation (C2 rule 1).
 */
export function calculateRunwayMonths(world: WorldState, heya: Heya): number {
  return buildFinanceAssessment(world, heya.id, {
    reserveTargetMonths: L1_INTERIM_RESERVE_TARGET_MONTHS,
  }).runwayMonths;
}

/**
 * Counts a heya's active sponsors.
 */
export function countSponsors(world: WorldState, heyaId: string): number {
  const pool = world.economy.sponsorPool;
  if (!pool || !pool.sponsors) return 0;

  let count = 0;
  for (const s of pool.sponsors.values()) {
    if (s.active && s.relationships?.some((r) => r.targetId === heyaId)) {
      count++;
    }
  }
  return count;
}

export interface SponsorFilterOptions {
  excludeTiers?: string[];
  includeTiers?: string[];
}

/**
 * Filters the sponsor pool to NPC-eligible candidates sorted by canonical affinity order.
 */
export function filterEligibleSponsors(
  world: WorldState,
  heyaId: string,
  options: SponsorFilterOptions = {}
) {
  const pool = world.economy.sponsorPool;
  if (!pool || !pool.sponsors) return [];

  const { excludeTiers = [], includeTiers = [] } = options;

  const eligibleSponsors = [];
  for (const s of pool.sponsors.values()) {
    if (!s.active) continue;
    if (s.relationships?.some((r) => r.targetId === heyaId)) continue;
    // Re-sign cooldown: a sponsor that churned away from this heya is not
    // eligible to return until the cooldown lapses (parity with the player
    // path's gate in recruitSponsor).
    if (
      s.departedHeyaId === heyaId &&
      (world.week ?? 0) - (s.departedAtTick ?? 0) < SPONSOR_RESIGN_COOLDOWN_WEEKS
    ) {
      continue;
    }
    if (excludeTiers.includes(s.tier)) continue;
    if (includeTiers.length > 0 && !includeTiers.includes(s.tier)) continue;
    eligibleSponsors.push(s);
  }

  return eligibleSponsors.sort(compareSponsorAffinity);
}

// @keep-export createSponsorRelationship — live via same-file/dispatch call or public API contract
/**
 * Creates a sponsor relationship record between a sponsor and a heya.
 */
export function createSponsorRelationship(
  world: WorldState,
  sponsorId: string,
  heyaId: string,
  strength: 1 | 2 | 3 | 4 | 5,
  role: SponsorRole = "benefactor"
): SponsorRelationship {
  // SeededRNG.uuid counters are per-instance — a heya-scoped-only label would
  // mint the same relId for every relationship this heya ever forms.
  const rng = rngForWorld(world, "sponsorStrategy", `${heyaId}_${sponsorId}_${world.week ?? 0}`);
  const relId = rng.uuid("SR");
  return {
    relId,
    sponsorId,
    targetType: "heya",
    targetId: heyaId,
    role,
    strength,
    startedAtTick: world.week,
  };
}

// @keep-export addSponsorRelationship — live via same-file/dispatch call or public API contract
/**
 * Appends a relationship to the sponsor's relationship list inside the impact builder.
 */
export function addSponsorRelationship(
  world: WorldState,
  sponsorId: string,
  relationship: SponsorRelationship
): StateImpact {
  const builder = createImpactBuilder("addSponsorRelationship");
  const pool = world.economy.sponsorPool;
  if (!pool || !pool.sponsors) return builder.build();
  const sponsor = pool.sponsors.get(sponsorId);
  if (!sponsor) return builder.build();

  // Create a deep copy of the sponsor pool and sponsor
  const updatedSponsor = {
    ...sponsor,
    relationships: [...(sponsor.relationships || []), relationship],
  };

  const updatedSponsors = new Map(pool.sponsors);
  updatedSponsors.set(sponsorId, updatedSponsor);

  // Mirror heya-targeted relationships into koenkai.members so heya-side
  // queries (FinanceCalculator tier income, churn, UI dedup) see
  // NPC-recruited members too.
  const updatedKoenkais = new Map(pool.koenkais);
  if (relationship.targetType === "heya") {
    const koenkaiId = world.heyas.get(relationship.targetId)?.koenkaiId;
    const koenkai = koenkaiId ? updatedKoenkais.get(koenkaiId) : undefined;
    if (koenkaiId && koenkai && !koenkai.members.some((m) => m.relId === relationship.relId)) {
      updatedKoenkais.set(koenkaiId, {
        ...koenkai,
        members: [...koenkai.members, relationship],
        lastChangedTick: world.week ?? 0,
      });
    }
  }

  builder.updateEconomy({
    sponsorPool: {
      ...pool,
      sponsors: updatedSponsors,
      koenkais: updatedKoenkais,
    },
  });

  return builder.build();
}

// @keep-export emitSponsorRecruitmentEvent — live via same-file/dispatch call or public API contract
/**
 * Emits the sponsor-recruitment event for a completed NPC signing, gated by player relevance.
 */
export function emitSponsorRecruitmentEvent(
  heyaId: string,
  oyakataArchetype: string,
  sponsorDisplayName: string,
  sponsorTier: string,
  reasoning: string,
  explanationContext?: import("@/engine/npc/execution").DecisionExplanationContext
): StateImpact {
  const builder = createImpactBuilder("emitSponsorRecruitmentEvent");
  const importance = isSponsorPlayerRelevant(sponsorTier);

  builder.logEvent(
    "NPC_MANAGER_DECISION",
    "narrative",
    {
      archetype: oyakataArchetype,
      action: "sponsor_recruited",
      sponsor: sponsorDisplayName,
      tier: sponsorTier,
      reasoning,
      // C13 — the kernel-path explanation context threaded through execution;
      // the sponsor channel executes inside kernel arbitration like every
      // other domain, so its events answer the four questions identically.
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
    { heyaId, importance }
  );
  return builder.build();
}

export interface SponsorRecruitmentConfig {
  runwayThreshold: number;
  recruitmentThreshold: number;
  relationshipStrength: 1 | 2 | 3 | 4 | 5;
  filterOptions?: SponsorFilterOptions;
  getReasoning?: (oyakata: Oyakata) => string;
}

/** Dry-run result of sponsor-recruitment evaluation — everything the kernel
 *  needs to arbitrate the intent and the execution layer needs to complete
 *  the signing, with no side effects. */
export interface SponsorRecruitmentEvaluation {
  shouldRecruit: boolean;
  sponsorId?: string;
  sponsorTier?: import("@/engine/types/sponsors").SponsorTier;
  sponsorDisplayName?: string;
  costYen: number;
  relationshipStrength: 1 | 2 | 3 | 4 | 5;
  reasoning: string;
}

const NO_SPONSOR_RECRUITMENT: SponsorRecruitmentEvaluation = {
  shouldRecruit: false,
  costYen: 0,
  relationshipStrength: 1,
  reasoning: "",
};

/**
 * Dry-run evaluation — pool scan, eligibility filter, gates, and pick. The
 * heuristics are exactly the legacy evaluate-then-execute logic; only the
 * side effects are deferred so the cognition kernel can arbitrate the intent
 * before anything executes (L2 monthly/weekly convergence).
 */
/**
 * L3 — sponsor pursuit as a relationship decision (C12 lane contract).
 * Utility is driven by the existing relationship strength with the sponsor
 * (warm relationships convert; cold ones cost more effort for less), scaled
 * by donor fatigue — the C12.3 emergency-drive cost — and zeroed entirely
 * for sanctioned heyas: no business lends public backing to a stable under
 * JSA sanction (the visibility constraint).
 */
export function sponsorPursuitUtility(input: {
  tier: import("@/engine/types/sponsors").SponsorTier;
  relationshipStrength: 1 | 2 | 3 | 4 | 5;
  donorFatigueMonthsRemaining: number;
  governanceStatus: import("@/engine/types/economy").GovernanceStatus;
}): number {
  if (input.governanceStatus === "sanctioned") return 0;
  // Base desirability by tier — higher tiers are richer but colder; the
  // relationship does the real work either way.
  const tierBase: Record<string, number> = { T0: 10, T1: 14, T2: 20, T3: 26, T4: 32, T5: 38 };
  const base = tierBase[input.tier] ?? 10;
  // Relationship strength is multiplicative on the base: strength 1 is a
  // cold approach (half utility), strength 5 a warm conversion (1.5x).
  const relationshipMultiplier = 0.5 + input.relationshipStrength * 0.2;
  const fatigueMultiplier = input.donorFatigueMonthsRemaining > 0 ? 0.5 : 1;
  return base * relationshipMultiplier * fatigueMultiplier;
}

export function evaluateSponsorRecruitmentDry(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  config: SponsorRecruitmentConfig
): SponsorRecruitmentEvaluation {
  const pool = world.economy.sponsorPool;
  if (!pool || !pool.sponsors) return NO_SPONSOR_RECRUITMENT;

  const currentSponsorCount = countSponsors(world, heya.id);
  if (currentSponsorCount >= config.recruitmentThreshold) return NO_SPONSOR_RECRUITMENT;

  // L3 visibility constraint: no business lends public backing to a stable
  // under JSA sanction — recruitment is institutionally impossible, not
  // merely unattractive.
  if (heya.governanceStatus === "sanctioned") return NO_SPONSOR_RECRUITMENT;

  const eligibleSponsors = filterEligibleSponsors(world, heya.id, config.filterOptions);
  if (eligibleSponsors.length === 0) return NO_SPONSOR_RECRUITMENT;

  const selectedSponsor = eligibleSponsors[0];

  // Runway gate — but scoped: expensive courtship (T2+, corporate hospitality,
  // entertainment) genuinely requires organizational slack a distressed stable
  // lacks. Cheap local tiers (T0/T1 — the neighborhood butcher, the ex-rikishi's
  // restaurant) are loyalty-driven handshakes, and they are the realistic escape
  // valve for a struggling stable. The cash gate below still applies to everyone.
  const runwayMonths = calculateRunwayMonths(world, heya);
  const cheapLocalTier = selectedSponsor.tier === "T0" || selectedSponsor.tier === "T1";
  if (!cheapLocalTier && runwayMonths < config.runwayThreshold) return NO_SPONSOR_RECRUITMENT;

  // Parity with the player path (recruitSponsor in sponsorshipMutations):
  // courtship costs the same tier-scaled fee the player pays. Previously
  // the NPC path never charged — an npc-only cheat the parity audit exists
  // to catch. Same cash gate as the player: insufficient funds, no deal.
  const cost = SPONSOR_RECRUITMENT_COSTS[selectedSponsor.tier] ?? 0;
  if (heya.funds < cost) return NO_SPONSOR_RECRUITMENT;

  const reasoning = config.getReasoning
    ? config.getReasoning(oyakata)
    : "Standard sponsor recruitment";

  return {
    shouldRecruit: true,
    sponsorId: selectedSponsor.sponsorId,
    sponsorTier: selectedSponsor.tier,
    sponsorDisplayName: selectedSponsor.displayName,
    costYen: cost,
    relationshipStrength: config.relationshipStrength,
    reasoning,
  };
}

/**
 * Execute a dry-run sponsor recruitment — the exact writes of the legacy
 * composed evaluator: courtship fee debit, relationship creation (with the
 * koenkai mirror), and the player-relevance-gated surfacing event.
 */
export function executeSponsorRecruitment(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  evaluation: SponsorRecruitmentEvaluation,
  explanationContext?: import("@/engine/npc/execution").DecisionExplanationContext
): StateImpact {
  const builder = createImpactBuilder("executeSponsorRecruitment");
  if (!evaluation.shouldRecruit || !evaluation.sponsorId) return builder.build();

  const relationship = createSponsorRelationship(
    world,
    evaluation.sponsorId,
    heya.id,
    evaluation.relationshipStrength
  );

  builder.updateHeya(heya.id, { funds: heya.funds - evaluation.costYen });
  builder.merge(addSponsorRelationship(world, evaluation.sponsorId, relationship));

  builder.merge(
    emitSponsorRecruitmentEvent(
      heya.id,
      oyakata.archetype,
      evaluation.sponsorDisplayName ?? "",
      evaluation.sponsorTier ?? "",
      evaluation.reasoning,
      explanationContext
    )
  );

  return builder.build();
}

/**
 * Shared sponsor-recruitment evaluation — pool scan, eligibility filter, and pick for both weekly and strategy paths.
 */
export function evaluateSponsorRecruitmentCommon(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  config: SponsorRecruitmentConfig
): StateImpact {
  return executeSponsorRecruitment(world, heya, oyakata, evaluateSponsorRecruitmentDry(world, heya, oyakata, config));
}
