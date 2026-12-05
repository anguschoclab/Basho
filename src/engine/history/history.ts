import { rngForWorld } from "@/engine/core/rng";
import { getTotalBashodays } from "@/engine/calendar/scheduleHelpers";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { generateShikona } from "@/engine/shikona/generateShikona";
import { ensureUniqueShikona } from "@/engine/shikona/uniqueness";
import type { CareerSnapshot } from "@/engine/types/history";
import { createImpactBuilder, type ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { getHeya, getRikishi } from "@/engine/core/queries";
import {
  CAREER_WIN_MILESTONE_THRESHOLDS,
  SHIKONA_CHANGE_BASE_PROBABILITY,
  SHIKONA_CHANGE_PROBABILITY_TRADITIONALIST,
  SHIKONA_CHANGE_PROBABILITY_TYRANT,
  SHIKONA_CHANGE_PROBABILITY_NURTURER,
  SHIKONA_CHANGE_PROBABILITY_SCIENTIST,
  SHIKONA_CHANGE_SANYAKU_BONUS,
  SHIKONA_CHANGE_SEKITORI_PROBABILITY,
} from "@/constants/engine/generation";

/**
 * Generates a career snapshot for a Rikishi based on their current state and the last basho's results.
 */
export function generateCareerSnapshot(world: WorldState, rikishi: Rikishi): CareerSnapshot {
  const lastBasho =
    world.history.ledger.length > 0
      ? world.history.ledger[world.history.ledger.length - 1]
      : undefined;

  const rng = rngForWorld(
    world,
    "history",
    `career_${rikishi.id}_${world.year}_${world.competition.bashoName}`
  );
  const bashoId = lastBasho
    ? lastBasho.id
    : `${world.year}-${world.competition.bashoName || "Honbasho"}`;

  return {
    id: rng.uuid("CH"),
    bashoId,

    year: world.year,
    month: world.calendar?.month ?? 1,
    bashoName: world.competition.bashoName || "Honbasho",

    rank: rikishi.rank,
    division: rikishi.division,
    rankNumber: rikishi.rankNumber ?? 1,
    side: rikishi.side,

    wins: rikishi.currentBashoWins ?? 0,
    losses: rikishi.currentBashoLosses ?? 0,
    // Days missed = scheduled bouts not contested (fusenshō + the
    // unscheduled tail after a withdrawal).
    absences: Math.max(
      0,
      getTotalBashodays(rikishi.division) -
        (rikishi.currentBashoWins ?? 0) -
        (rikishi.currentBashoLosses ?? 0)
    ),

    isYusho: lastBasho?.yusho === rikishi.id,
    isJunYusho: lastBasho?.junYusho?.includes(rikishi.id) || false,
    specialPrizes: {
      shukunsho: (lastBasho?.shukunsho ?? []).includes(rikishi.id),
      kantosho: (lastBasho?.kantosho ?? []).includes(rikishi.id),
      ginosho: (lastBasho?.ginoSho ?? []).includes(rikishi.id),
    },

    weight: rikishi.weight,
    momentum: rikishi.momentum,

    totalEarningsAtBasho: rikishi.economics?.totalEarnings ?? 0,
  };
}

/**
 * Records milestones for all active Rikishi.
 * Returns StateImpact describing milestone updates instead of mutating state.
 *
 * NOTE: careerHistory appending is NOT done here. That is the sole
 * responsibility of publishBanzukeUpdate (which also truncates to 6).
 * The old version of this function appended a duplicate careerSnapshot,
 * causing 2 entries per basho → only 3 bashos of unique history retained
 * after the slice(-6) truncation in publishBanzukeUpdate.
 */
export function runHistoryUpdates(world: WorldState): StateImpact {
  const builder = createImpactBuilder("historyUpdates");

  for (const rikishiId of world.activeRikishiIds) {
    const rikishi = getRikishi(world, rikishiId);
    if (!rikishi) continue;

    // Record milestones
    const milestones = rikishi.milestones || [];
    const year = world.year;
    const month = world.calendar?.month ?? 1;
    const lastBasho =
      world.history.ledger.length > 0
        ? world.history.ledger[world.history.ledger.length - 1]
        : undefined;
    const rng = rngForWorld(world, "history", `milestone_${rikishi.id}`);

    const updatedMilestones = [...milestones];

    // 1. Yusho Milestone
    if (lastBasho?.yusho === rikishi.id) {
      updatedMilestones.push({
        id: rng.uuid("ML"),
        type: "yusho",
        title: "Tournament Champion (優勝)",
        description: `Won the ${world.competition.bashoName || "basho"} with a record of ${rikishi.currentBashoWins}-${rikishi.currentBashoLosses}.`,
        date: { year, month },
      });
    }

    // 2. Career wins milestones (100, 500, etc.)
    // Crossing-detection: a ~15-win basho can skip an exact threshold (95→110).
    // Fire for the highest threshold at-or-below wins that isn't recorded yet.
    const wins = rikishi.careerWins || 0;
    const recordedTitles = new Set(updatedMilestones.map((m) => m.title));
    const hitThreshold = CAREER_WIN_MILESTONE_THRESHOLDS.find(
      (t) => wins >= t && !recordedTitles.has(`${t} Career Wins`)
    );
    if (hitThreshold !== undefined) {
      updatedMilestones.push({
        id: rng.uuid("ML"),
        type: "stats_record",
        title: `${hitThreshold} Career Wins`,
        description: `Reached the landmark of ${hitThreshold} career victories.`,
        date: { year, month },
      });
    }

    // Queue rikishi update — milestones only, NOT careerHistory.
    // careerHistory is appended by publishBanzukeUpdate (with slice(-6)).
    builder.updateRikishi(rikishi.id, {
      milestones: updatedMilestones,
    });
  }

  return builder.build();
}

/**
 * Checks if a rikishi should change their shikona based on rank promotion.
 * Returns `{ shikona, inheritedFrom? }` when a change should occur — the
 * donor name is set when the rikishi assumed a predecessor's name verbatim
 * (AA12 father-name inheritance) — or null if no change.
 */
export function checkShikonaChange(
  world: WorldState,
  rikishi: Rikishi,
  previousRank?: string
): { shikona: string; inheritedFrom?: string } | null {
  const currentRank = rikishi.rank.toLowerCase();
  const prevRank = previousRank?.toLowerCase();

  // W AA12 — makushita → juryo (sekitori debut) is the most common real
  // rename threshold: a fresh juryo man who was never juryo before.
  const promotedToSekitori = !prevRank?.includes("juryo") && rikishi.division === "juryo";

  // Check for juryo → makuuchi promotion. "makuuchi" is a division, never a
  // rank name — the debut rank is maegashira, so match makuuchi rank names
  // (or the division field) instead of a substring that can never appear.
  const promotedToMakuuchi =
    prevRank?.includes("juryo") &&
    (["yokozuna", "ozeki", "sekiwake", "komusubi", "maegashira"].some((r) =>
      currentRank.includes(r)
    ) ||
      rikishi.division === "makuuchi");
  // Check for makuuchi → sanyaku promotion
  const promotedToSanyaku =
    (prevRank?.includes("maegashira") || prevRank?.includes("juryo")) &&
    (currentRank.includes("sekiwake") ||
      currentRank.includes("komusubi") ||
      currentRank.includes("ozeki") ||
      currentRank.includes("yokozuna"));

  if (!promotedToSekitori && !promotedToMakuuchi && !promotedToSanyaku) {
    return null;
  }

  const heya = getHeya(world, rikishi.heyaId);
  if (!heya) return null;

  const oyakata = world.oyakata.get(heya.oyakataId);
  const archetype = oyakata?.archetype;
  const rng = rngForWorld(world, "history", `shikona_change_${rikishi.id}_${world.year}`);

  // W AA12 — verbatim father-name inheritance: a sekitori-debuting son of
  // the stablemaster can assume his father's former ring name whole, the
  // way a real sekitori takes the family name. `ensureUniqueShikona` falls
  // back to a generated name if the donor name is already claimed.
  if (
    promotedToSekitori &&
    rikishi.isSonOfStablemaster &&
    oyakata?.formerShikona &&
    rng.next() < SHIKONA_CHANGE_SEKITORI_PROBABILITY
  ) {
    const inherited = ensureUniqueShikona({
      world,
      proposed: oyakata.formerShikona,
      rng,
      selfId: rikishi.id,
      config: {
        heyaId: rikishi.heyaId,
        nationality: rikishi.nationality,
        rank: rikishi.rank,
      },
    });
    return {
      shikona: inherited,
      inheritedFrom: inherited === oyakata.formerShikona ? oyakata.formerShikona : undefined,
    };
  }

  // Probability by oyakata archetype — sekitori debut gets its own floor.
  let baseProbability = promotedToSekitori
    ? SHIKONA_CHANGE_SEKITORI_PROBABILITY
    : SHIKONA_CHANGE_BASE_PROBABILITY; // 30% base chance

  if (archetype === "traditionalist")
    baseProbability = Math.max(baseProbability, SHIKONA_CHANGE_PROBABILITY_TRADITIONALIST);
  if (archetype === "tyrant")
    baseProbability = Math.max(baseProbability, SHIKONA_CHANGE_PROBABILITY_TYRANT);
  if (archetype === "nurturer")
    baseProbability = Math.max(baseProbability, SHIKONA_CHANGE_PROBABILITY_NURTURER);
  if (archetype === "scientist")
    baseProbability = Math.max(baseProbability, SHIKONA_CHANGE_PROBABILITY_SCIENTIST);

  // Increase probability for sanyaku promotion
  if (promotedToSanyaku) baseProbability += SHIKONA_CHANGE_SANYAKU_BONUS;

  if (rng.next() < baseProbability) {
    // W AA12 — gate restructure: the legacy-pattern path only applies when
    // the oyakata has a former shikona to pattern from; sekitori renames
    // without one fall back to a plain generated name at the same roll.
    const newShikona = generateShikona(
      `${world.seed}::shikona_change_${rikishi.id}_${world.year}`,
      {
        rng,
        heyaId: rikishi.heyaId,
        nationality: rikishi.nationality,
        rank: rikishi.rank,
        legacyShikona: oyakata?.formerShikona,
      }
    );

    return { shikona: newShikona };
  }

  return null;
}

/**
 * Records a shikona change milestone for a rikishi — queued onto `builder`,
 * never mutating the live rikishi (the old in-place pushes leaked into the
 * pre-resolution world and could not be rolled back — S4-3). Any milestone
 * or history already queued for this rikishi in the same batch is composed
 * on, so multiple shikona writes do not last-wins-clobber each other.
 */
export function recordShikonaChange(
  world: WorldState,
  builder: ImpactBuilder,
  rikishiId: string,
  oldShikona: string,
  newShikona: string
): void {
  const rikishi = getRikishi(world, rikishiId);
  if (!rikishi) return;

  const rng = rngForWorld(world, "history", `shikona_milestone_${rikishiId}`);

  const queued = builder.build().entities?.rikishiUpdates?.get(rikishiId);
  const milestones = [
    ...(queued?.milestones ?? rikishi.milestones ?? []),
    {
      id: rng.uuid("ML"),
      type: "shikona_change" as const,
      title: "Shikona Change",
      description: `Changed shikona from ${oldShikona} to ${newShikona}.`,
      date: { year: world.year, month: world.calendar?.month ?? 1 },
    },
  ];
  const shikonaHistory = [
    ...(queued?.shikonaHistory ?? rikishi.shikonaHistory ?? []),
    { shikona: oldShikona, fromYear: world.year },
  ];

  builder.updateRikishi(rikishiId, { milestones, shikonaHistory });
}
