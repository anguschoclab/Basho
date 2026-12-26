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
  reasoning: string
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

/**
 * Shared sponsor-recruitment evaluation — pool scan, eligibility filter, and pick for both weekly and strategy paths.
 */
export function evaluateSponsorRecruitmentCommon(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  config: SponsorRecruitmentConfig
): StateImpact {
  const builder = createImpactBuilder("evaluateSponsorRecruitmentCommon");
  const pool = world.economy.sponsorPool;
  if (!pool || !pool.sponsors) return builder.build();

  const currentSponsorCount = countSponsors(world, heya.id);
  if (currentSponsorCount >= config.recruitmentThreshold) return builder.build();

  const eligibleSponsors = filterEligibleSponsors(world, heya.id, config.filterOptions);
  if (eligibleSponsors.length === 0) return builder.build();

  const selectedSponsor = eligibleSponsors[0];

  // Runway gate — but scoped: expensive courtship (T2+, corporate hospitality,
  // entertainment) genuinely requires organizational slack a distressed stable
  // lacks. Cheap local tiers (T0/T1 — the neighborhood butcher, the ex-rikishi's
  // restaurant) are loyalty-driven handshakes, and they are the realistic escape
  // valve for a struggling stable. The cash gate below still applies to everyone.
  const runwayMonths = calculateRunwayMonths(world, heya);
  const cheapLocalTier = selectedSponsor.tier === "T0" || selectedSponsor.tier === "T1";
  if (!cheapLocalTier && runwayMonths < config.runwayThreshold) return builder.build();

  // Parity with the player path (recruitSponsor in sponsorshipMutations):
  // courtship costs the same tier-scaled fee the player pays. Previously
  // the NPC path never charged — an npc-only cheat the parity audit exists
  // to catch. Same cash gate as the player: insufficient funds, no deal.
  const cost = SPONSOR_RECRUITMENT_COSTS[selectedSponsor.tier] ?? 0;
  if (heya.funds < cost) return builder.build();

  const relationship = createSponsorRelationship(
    world,
    selectedSponsor.sponsorId,
    heya.id,
    config.relationshipStrength
  );

  builder.updateHeya(heya.id, { funds: heya.funds - cost });
  builder.merge(addSponsorRelationship(world, selectedSponsor.sponsorId, relationship));

  const reasoning = config.getReasoning
    ? config.getReasoning(oyakata)
    : "Standard sponsor recruitment";

  builder.merge(
    emitSponsorRecruitmentEvent(
      heya.id,
      oyakata.archetype,
      selectedSponsor.displayName,
      selectedSponsor.tier,
      reasoning
    )
  );

  return builder.build();
}
