import { SeededRNG } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Sponsor, KoenkaiBandType, SponsorRelationship } from "@/engine/types/sponsors";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import { Id } from "@/engine/types/common";
import { getHeya } from "@/engine/core/queries";
import {
  computeHeyaPrestigeScore,
  computeStarPower,
  recalculateKoenkaiBand,
  targetKoenkaiBandFromPrestige,
} from "@/engine/economy/sponsorshipQueries";
import {
  CHURNED_SPONSOR_SATISFACTION_CAP,
  KOENKAI_BAND_MEMBER_CAPACITY,
  KOENKAI_CAPACITY_FILL_PER_BASHO,
  KOENKAI_MEMBER_STRENGTH,
  SPONSOR_CHURN_THRESHOLD_ANONYMOUS_PATRON,
  SPONSOR_CHURN_THRESHOLD_DEFAULT,
  SPONSOR_CHURN_THRESHOLD_LOCAL_BUSINESS,
  SPONSOR_CHURN_THRESHOLD_NATIONAL_BRAND,
  SPONSOR_RESIGN_COOLDOWN_WEEKS,
  SPONSOR_NEW_ENTRANT_CHANCE_PER_BASHO,
} from "@/constants/engine/economyExtended";
import { generateSponsor } from "@/engine/generation/SponsorGenerator";
import { rngForWorld } from "@/engine/core/rng";
import { SPONSOR_RECRUITMENT_COSTS } from "@/constants/engine/economic";
import { STAR_POWER_SATISFACTION_WEIGHT } from "@/constants/engine/sponsors";

const BAND_ORDER: KoenkaiBandType[] = ["none", "weak", "moderate", "strong", "powerful"];
const BAND_INDEX = new Map(BAND_ORDER.map((b, i) => [b, i]));

/**
 * Recruit a new sponsor for a heya.
 * Returns StateImpact describing the recruitment instead of mutating directly.
 */
export function recruitSponsor(
  world: WorldState,
  heyaId: Id,
  sponsorId: Id,
  rng: SeededRNG
): StateImpact {
  const builder = createImpactBuilder("recruitSponsor");
  const pool = world.economy.sponsorPool;
  if (!pool) return builder.build();

  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const sponsor = pool.sponsors.get(sponsorId);
  if (!sponsor || !sponsor.active) return builder.build();

  // The koenkai map is keyed by koenkaiId (WorldFactory links it via heya.koenkaiId).
  const koenkai = heya.koenkaiId != null ? pool.koenkais.get(heya.koenkaiId) : undefined;
  if (!koenkai) return builder.build();

  // Check if heya already has this sponsor
  const existingRel = koenkai.members.find((m) => m.sponsorId === sponsorId);
  if (existingRel) return builder.build();

  // Re-sign cooldown: a sponsor that churned away from this heya cannot be
  // re-courted until SPONSOR_RESIGN_COOLDOWN_WEEKS have passed. Same rule the
  // NPC path enforces via filterEligibleSponsors.
  if (
    sponsor.departedHeyaId === heyaId &&
    (world.week ?? 0) - (sponsor.departedAtTick ?? 0) < SPONSOR_RESIGN_COOLDOWN_WEEKS
  ) {
    return builder.build();
  }

  const cost = SPONSOR_RECRUITMENT_COSTS[sponsor.tier] || 0;

  // Check if heya has sufficient funds
  if (heya.funds < cost) return builder.build();

  // Deduct recruitment cost
  builder.updateHeya(heyaId, { funds: heya.funds - cost });

  // Create sponsor relationship
  const newRel: SponsorRelationship = {
    relId: rng.uuid("SR"),
    sponsorId,
    targetType: "heya",
    targetId: heyaId,
    role: "koenkai_member",
    strength: 2,
    startedAtTick: world.week || 0,
  };

  builder.updateKoenkai(koenkai.koenkaiId, {
    members: [...koenkai.members, newRel],
    lastChangedTick: world.week || 0,
  });

  // Mirror onto sponsor.relationships so sponsor-side queries
  // (countSponsors / filterEligibleSponsors / projections) see the member.
  builder.updateSponsor(sponsorId, {
    relationships: [...(sponsor.relationships ?? []), newRel],
  });

  builder.logEvent(
    "RECRUIT_DISCOVERED",
    "narrative",
    {
      heyaId,
      sponsorId,
      sponsorName: sponsor.displayName,
      tier: sponsor.tier,
    },
    { heyaId, importance: "minor" }
  );

  return builder.build();
}

/**
 * Update Rikishi popularity and sponsor triggers based on achievements.
 */
export function applyAchievementImpact(
  _world: WorldState,
  rikishi: Rikishi,
  awardType: "kinboshi" | "ginboshi" | "sansho"
): StateImpact {
  const builder = createImpactBuilder("applyAchievementImpact");
  if (!rikishi.economics) return builder.build();

  let popBoost = 0;
  if (awardType === "kinboshi") popBoost = 20;
  else if (awardType === "ginboshi") popBoost = 8;
  else if (awardType === "sansho") popBoost = 12;

  const newPopularity = Math.min(100, (rikishi.economics.popularity || 0) + popBoost);

  builder.updateRikishi(rikishi.id, {
    economics: {
      ...rikishi.economics,
      popularity: newPopularity,
    },
  });

  return builder.build();
}

/**
 * Process Sponsor Churn (Addendum D).
 * Runs post-basho to evaluate satisfaction and relationship longevity.
 * Returns StateImpact describing sponsor churn changes instead of mutating state.
 * Note: sponsorPool mutations are still direct and will be migrated in Phase 4.
 */
export function processSponsorChurn(world: WorldState, _rng?: SeededRNG): StateImpact {
  const builder = createImpactBuilder("processSponsorChurn");
  const allChurned: string[] = [];
  let totalRetained = 0;

  for (const [koenkaiId, koenkai] of world.economy.sponsorPool?.koenkais || []) {
    const membersToRemove: string[] = [];

    const heya = getHeya(world, koenkai.heyaId);
    if (!heya) continue;

    const prestigeScore = computeHeyaPrestigeScore(heya, world);
    const starPower = computeStarPower(heya, world);
    const satisfaction = prestigeScore + starPower * STAR_POWER_SATISFACTION_WEIGHT;

    for (const member of koenkai.members) {
      const sponsor = world.economy.sponsorPool?.sponsors.get(member.sponsorId);
      if (!sponsor) continue;

      // Satisfaction-based churn: sponsors leave if satisfaction is below their threshold
      const threshold =
        sponsor.category === "local_business"
          ? SPONSOR_CHURN_THRESHOLD_LOCAL_BUSINESS
          : sponsor.category === "national_brand"
            ? SPONSOR_CHURN_THRESHOLD_NATIONAL_BRAND
            : sponsor.category === "anonymous_patron"
              ? SPONSOR_CHURN_THRESHOLD_ANONYMOUS_PATRON
              : SPONSOR_CHURN_THRESHOLD_DEFAULT;

      const shouldChurn = satisfaction < threshold;

      if (shouldChurn) {
        membersToRemove.push(member.sponsorId);
        allChurned.push(sponsor.displayName || sponsor.sponsorId);
      } else {
        totalRetained++;
      }
    }

    if (membersToRemove.length > 0) {
      const removeSet = new Set(membersToRemove);
      const updatedMembers = koenkai.members.filter((m) => !removeSet.has(m.sponsorId));

      const newBand = recalculateKoenkaiBand(heya, world);

      builder.updateKoenkai(koenkaiId, {
        members: updatedMembers,
        strengthBand: newBand,
      });

      for (const sponsorId of membersToRemove) {
        const sponsor = world.economy.sponsorPool?.sponsors.get(sponsorId);
        // Churn is free-agency, not death: the sponsor leaves this heya but
        // stays active in the pool, available to others. Previously churn
        // marked active:false — since filterEligibleSponsors skips inactive
        // sponsors and nothing regenerates the pool, every churn event
        // permanently destroyed league sponsor income (a one-way valve:
        // league sponsorTier fell from 7,625k/wk at worldgen to 1,875k/wk
        // by year 2, digging the insolvency holes). Satisfaction sours on
        // the exit, making the departed a weaker re-recruitment pick.
        builder.updateSponsor(sponsorId, {
          satisfaction: Math.min(sponsor?.satisfaction ?? 50, CHURNED_SPONSOR_SATISFACTION_CAP),
          relationships: (sponsor?.relationships ?? []).filter(
            (r) => !(r.targetType === "heya" && r.targetId === heya.id)
          ),
          // Remember the departure so neither recruitment path can re-sign
          // this sponsor to the same heya inside the cooldown window —
          // free-agency introduced the churn/re-sign loop this guards.
          departedHeyaId: heya.id,
          departedAtTick: world.week ?? 0,
        });
      }

      builder.updateHeya(heya.id, { koenkaiBand: newBand });
    }
  }

  // New-entrant trickle: genuinely new sponsors enter the pool over the
  // campaign. Without this the worldgen population is the only population
  // that ever exists. Full object written through the update path — the
  // resolver creates the entity when no prior version exists.
  if (world.economy.sponsorPool) {
    const entrantRng = rngForWorld(world, "sponsorEntrants", `week_${world.week ?? 0}`);
    if (entrantRng.next() < SPONSOR_NEW_ENTRANT_CHANCE_PER_BASHO) {
      const roll = entrantRng.next();
      const tier = roll < 0.45 ? "T0" : roll < 0.8 ? "T1" : roll < 0.95 ? "T2" : "T3";
      const existingIds = new Set(world.economy.sponsorPool.sponsors.keys());
      const entrant = generateSponsor(entrantRng, tier, world.week ?? 0, existingIds);
      (builder.updateSponsor as (id: string, u: Record<string, unknown>) => unknown)(
        entrant.sponsorId,
        entrant as unknown as Record<string, unknown>
      );
    }
  }

  builder.addMetadata("churned", allChurned);
  builder.addMetadata("retained", totalRetained);

  return builder.build();
}

/**
 * Post-basho koenkai band adjustment based on roster prestige.
 *
 * For each koenkai, computes the target band from heya prestige and corrects
 * the current strengthBand if it has drifted. When the band is downgraded,
 * the weakest members are trimmed. When upgraded, eligible inactive sponsors
 * are recruited (up to 2 per basho) if the pool has candidates.
 */
export function adjustKoenkaiBandToPrestige(world: WorldState): StateImpact {
  const builder = createImpactBuilder("adjustKoenkaiBandToPrestige");

  // Sponsors that already hold a koenkai seat — plus every sponsor claimed
  // during THIS pass. The `active: true` marks for new picks live only in the
  // queued impact, so without pass-level tracking a second upgrading koenkai
  // re-picks the same inactive sponsor: duplicate memberships, identical
  // `sr_${sponsorId}_${day}` rel ids, and a clobbered sponsor.relationships
  // list (each updateSponsor write replaces the previous one's array).
  const claimedSponsorIds = new Set<string>();
  for (const [, koenkai] of world.economy.sponsorPool?.koenkais || []) {
    for (const m of koenkai.members) claimedSponsorIds.add(m.sponsorId);
  }

  for (const [koenkaiId, koenkai] of world.economy.sponsorPool?.koenkais || []) {
    const heya = getHeya(world, koenkai.heyaId);
    if (!heya) continue;

    const prestige = computeHeyaPrestigeScore(heya, world);
    const targetBand = targetKoenkaiBandFromPrestige(prestige);
    const currentBand = koenkai.strengthBand;
    const currentIdx = BAND_INDEX.get(currentBand) ?? -1;
    const targetIdx = BAND_INDEX.get(targetBand) ?? -1;

    let updatedMembers = koenkai.members;
    const trimmedSponsorIds = new Set<string>();
    let dirty = false;
    let recruited = 0;

    // Recruitment closure shared by the upgrade path and the capacity fill.
    // Eligibility is seating-based, NOT the `active` flag: every sponsor is
    // created active (worldgen AND the entrant trickle) and churn keeps them
    // active as free agents, so an `!s.active` filter passes literally
    // nobody — the dead success-coupling measured in probe-sekitori-roi.
    // Double-seating is prevented by `claimedSponsorIds`, prefilled with
    // every sponsor holding a seat in ANY koenkai league-wide plus this
    // pass's picks. Sponsors whose churn threshold exceeds the heya's
    // current satisfaction are skipped — they would leave at the next
    // review, an oscillation loop wasting the free-agent pool.
    const satisfaction = prestige + computeStarPower(heya, world) * STAR_POWER_SATISFACTION_WEIGHT;
    const recruitUpTo = (count: number): void => {
      if (count <= 0) return;
      const existingSponsorIds = new Set(updatedMembers.map((m) => m.sponsorId));
      const picked: Sponsor[] = [];
      for (const s of world.economy.sponsorPool?.sponsors.values() ?? []) {
        if (picked.length >= count) break;
        const churnThreshold =
          s.category === "local_business"
            ? SPONSOR_CHURN_THRESHOLD_LOCAL_BUSINESS
            : s.category === "national_brand"
              ? SPONSOR_CHURN_THRESHOLD_NATIONAL_BRAND
              : s.category === "anonymous_patron"
                ? SPONSOR_CHURN_THRESHOLD_ANONYMOUS_PATRON
                : SPONSOR_CHURN_THRESHOLD_DEFAULT;
        if (
          (s.tier === "T1" || s.tier === "T2" || s.tier === "T3") &&
          !existingSponsorIds.has(s.sponsorId) &&
          !claimedSponsorIds.has(s.sponsorId) &&
          satisfaction >= churnThreshold
        ) {
          picked.push(s);
          claimedSponsorIds.add(s.sponsorId);
        }
      }

      for (const sponsor of picked) {
        const newRel: SponsorRelationship = {
          relId: `sr_${sponsor.sponsorId}_${world.dayIndexGlobal ?? 0}_${updatedMembers.length}`,
          sponsorId: sponsor.sponsorId,
          targetType: "heya",
          targetId: heya.id,
          role: "koenkai_member",
          strength: KOENKAI_MEMBER_STRENGTH as 1 | 2 | 3 | 4 | 5,
          // Contract time is week-based everywhere in the sponsor system —
          // writing the day index here put these memberships ~7x further in
          // the "past" than every organically recruited one.
          startedAtTick: world.week ?? 0,
        };
        updatedMembers = [...updatedMembers, newRel];
        builder.updateSponsor(sponsor.sponsorId, {
          active: true,
          relationships: [...(sponsor.relationships ?? []), newRel],
        });
        recruited++;
        dirty = true;
      }
    };

    if (currentIdx > targetIdx) {
      // Band downgrade — trim weakest members proportional to gap
      const gap = currentIdx - targetIdx;
      const removeCount = Math.min(updatedMembers.length, gap);
      if (removeCount > 0) {
        const sorted = [...updatedMembers].sort((a, b) => (a.strength ?? 1) - (b.strength ?? 1));
        const removed = sorted.slice(0, removeCount);
        for (const m of removed) trimmedSponsorIds.add(m.sponsorId);
        updatedMembers = sorted.slice(removeCount);
        dirty = true;
      }
    } else if (currentIdx < targetIdx) {
      // Band upgrade — immediate recruitment keyed to the jump.
      const gap = targetIdx - currentIdx;
      recruitUpTo(Math.min(gap, KOENKAI_CAPACITY_FILL_PER_BASHO));
    }

    // Organic capacity fill: a stable's supporter network grows toward its
    // band-implied capacity even without a band transition. Without this,
    // recruitment fired only on upward transitions — post-churn depletion
    // at a stable band could never refill, collapsing the member economy
    // (measured: members fell ~4/heya at worldgen to ~0.3 after 3 years).
    const capacity = KOENKAI_BAND_MEMBER_CAPACITY[targetBand] ?? 0;
    const deficit = capacity - updatedMembers.length;
    if (deficit > 0) {
      recruitUpTo(Math.min(deficit, KOENKAI_CAPACITY_FILL_PER_BASHO - recruited));
    }

    if (currentIdx !== targetIdx) dirty = true;
    if (!dirty) continue;

    for (const sponsorId of trimmedSponsorIds) {
      const sponsor = world.economy.sponsorPool?.sponsors.get(sponsorId);
      builder.updateSponsor(sponsorId, {
        relationships: (sponsor?.relationships ?? []).filter(
          (r) => !(r.targetType === "heya" && r.targetId === heya.id)
        ),
      });
    }

    builder.updateKoenkai(koenkaiId, {
      members: updatedMembers,
      strengthBand: targetBand,
    });
    builder.updateHeya(heya.id, { koenkaiBand: targetBand });
  }

  return builder.build();
}
