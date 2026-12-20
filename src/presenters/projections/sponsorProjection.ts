/**
 * sponsorProjection.ts
 *
 * Sponsor-related projection functions.
 * Extracted from uiDigest.ts to separate concerns.
 *
 * Canonical-field discipline (V22-20): sponsors are identified by
 * `sponsorId`/`displayName` and relationships by `relId`/`startedAtTick` —
 * there are no legacy `.id`/`.name`/`.since` aliases in the engine types, and
 * projecting them renders undefined identity fields downstream (including the
 * RENEW_SPONSOR command payload). Contract time is week-based: open-ended
 * relationships carry no `endsAtTick` and must project as `weeksRemaining:
 * null`, never a fabricated zero-week expiry.
 */

import type { WorldState } from "@/engine/types/world";
import type {
  Sponsor,
  SponsorCategory,
  SponsorPool,
  SponsorRelationship,
  SponsorRole,
  SponsorTier,
} from "@/engine/types/sponsors";
import { SPONSOR_TIER_INCOME } from "@/engine/economy/SponsorshipService";
import { KOENKAI_MONTHLY_INCOME } from "@/engine/economy/sponsorshipQueries";
import { SPONSOR_RENEWAL_WINDOW_WEEKS } from "@/constants/engine/time";
import { KOENKAI_INCOME_SPLIT } from "@/constants/engine/economic";
import { getPlayerHeya } from "@/engine/core/queries";

/** One active sponsor row as consumed by the contracts panel and hub sections. */
export interface SponsorDigestRow {
  sponsorId: string;
  sponsorName: string;
  name: string;
  relId: string;
  tier: SponsorTier;
  power: number;
  monthlyIncome: number;
  /** Null for open-ended contracts — there is no end date to count down to. */
  weeksRemaining: number | null;
  isExpiringSoon: boolean;
  loyalty: number;
  since: number;
  category: SponsorCategory;
  role: SponsorRole;
  satisfaction: number;
}

/** Sponsor digest returned by projectSponsorUIDigest. */
export interface SponsorUIDigest {
  koenkaiName: string;
  power: string;
  activeSponsors: SponsorDigestRow[];
  totalMonthlyIncome: number;
  expiringCount: number;
  koenkaiIncome: number;
}

/** Total ordering over the full tier union — T5 strongest, T0 weakest. */
const TIER_ORDER: Record<SponsorTier, number> = {
  T5: 0,
  T4: 1,
  T3: 2,
  T2: 3,
  T1: 4,
  T0: 5,
};

type TargetMap = Map<string, Array<{ sponsor: Sponsor; rel: SponsorRelationship }>>;

const sponsorRelationshipsCache = new WeakMap<Map<string, Sponsor>, TargetMap>();

/** Relationships are targeted by the composite (targetType, targetId) pair. */
function targetKey(rel: SponsorRelationship): string {
  return `${rel.targetType}:${rel.targetId}`;
}

function buildAndSortActiveSponsors(
  pool: SponsorPool,
  playerHeyaId: string,
  world: WorldState
): SponsorDigestRow[] {
  const activeSponsors: SponsorDigestRow[] = [];
  const sponsorMap = pool.sponsors;

  let relMap = sponsorRelationshipsCache.get(sponsorMap);
  if (!relMap) {
    relMap = new Map();
    for (const sponsor of sponsorMap.values()) {
      if (!sponsor.active) continue;
      for (const rel of sponsor.relationships) {
        const key = targetKey(rel);
        let list = relMap.get(key);
        if (!list) {
          list = [];
          relMap.set(key, list);
        }
        list.push({ sponsor, rel });
      }
    }
    sponsorRelationshipsCache.set(sponsorMap, relMap);
  }

  const targetRels = relMap.get(`heya:${playerHeyaId}`);
  if (targetRels) {
    for (const { sponsor, rel } of targetRels) {
      activeSponsors.push(buildSponsorData(sponsor, rel, world));
    }
  }

  activeSponsors.sort((a, b) => {
    const tierDiff = TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
    if (tierDiff !== 0) return tierDiff;
    return b.power - a.power;
  });

  return activeSponsors;
}

function buildSponsorData(
  sponsor: Sponsor,
  rel: SponsorRelationship,
  world: WorldState
): SponsorDigestRow {
  // endsAtTick is a monotonic WEEK counter (SponsorContractService sets
  // week + 52). Open-ended relationships carry no end date — they project as
  // weeksRemaining null and can never be "expiring soon"; only finite
  // contracts inside the renewal window are.
  const weeksRemaining =
    rel.endsAtTick === undefined ? null : Math.max(0, rel.endsAtTick - (world.week ?? 0));
  const isExpiringSoon = weeksRemaining !== null && weeksRemaining <= SPONSOR_RENEWAL_WINDOW_WEEKS;
  const monthlyIncome = SPONSOR_TIER_INCOME[sponsor.tier] ?? 0;

  return {
    sponsorId: sponsor.sponsorId,
    sponsorName: sponsor.displayName,
    name: sponsor.displayName,
    relId: rel.relId,
    tier: sponsor.tier,
    power: rel.strength,
    monthlyIncome,
    weeksRemaining,
    isExpiringSoon,
    loyalty: sponsor.loyalty,
    since: rel.startedAtTick,
    category: sponsor.category,
    role: rel.role,
    satisfaction: sponsor.satisfaction ?? 0,
  };
}

function calculateKoenkaiIncome(heya: { koenkaiBand?: string }): number {
  if (!heya.koenkaiBand) return 0;
  // Engine-authoritative table (0 / 500k / 1.5M / 3.5M / 7M per band) — the
  // old 200k×{0,.5,1,2,4} multiplier understated income 5-8x. The heya is
  // credited only KOENKAI_INCOME_SPLIT.heyaPortion of the gross (the rest is
  // distributed to sekitori), so show the credited share, not the gross.
  const gross =
    KOENKAI_MONTHLY_INCOME[heya.koenkaiBand as keyof typeof KOENKAI_MONTHLY_INCOME] ?? 0;
  return Math.floor(gross * KOENKAI_INCOME_SPLIT.heyaPortion);
}

/**
 * Project sponsorship management data.
 */
export function projectSponsorUIDigest(world: WorldState): SponsorUIDigest | null {
  const playerHeyaId = world.playerHeyaId;
  if (!playerHeyaId) return null;
  const heya = getPlayerHeya(world);
  if (!heya) return null;

  const pool = world.economy.sponsorPool;
  if (!pool) return null;

  const activeSponsors = buildAndSortActiveSponsors(pool, playerHeyaId, world);
  const koenkaiIncome = calculateKoenkaiIncome(heya);
  const koenkaiStrength = heya.koenkaiBand ?? "none";

  let totalMonthlyIncome = koenkaiIncome;
  let expiringCount = 0;
  for (const s of activeSponsors) {
    totalMonthlyIncome += s.monthlyIncome;
    if (s.isExpiringSoon) expiringCount++;
  }

  return {
    koenkaiName: `${heya.name} Supporters Association`,
    power: koenkaiStrength,
    activeSponsors,
    totalMonthlyIncome,
    expiringCount,
    koenkaiIncome,
  };
}
