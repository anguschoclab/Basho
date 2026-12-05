/**
 * eventProjections.ts
 *
 * Projections for event log, governance, basho results, press conference, and player context.
 * Extracted from uiDigest.ts to eliminate monolithic structure.
 */

import type { WorldState } from "@/engine/types/world";
import type { BashoResult } from "@/engine/types/basho";
import type { EventLogData, GovernanceSummary } from "@/presenters/uiDigestTypes";
import { getPlayerHeya, getHeyaRoster } from "@/engine/core/queries";
import { projectRikishi } from "@/presenters/rikishi/index";
import { EntityCollection } from "@/engine/core/EntityCollection";

/**
 * Project event log data with rikishi/heya lookup functions.
 */
export function projectEventLogData(world: WorldState): EventLogData {
  const rikishiMap = new Map<string, { id: string; shikona: string }>();
  for (const r of EntityCollection.getRikishi(world, { includeRetired: true })) {
    rikishiMap.set(r.id, { id: r.id, shikona: r.shikona });
  }
  const heyaMap = new Map<string, { id: string; name: string }>();
  for (const h of EntityCollection.getHeyas(world)) {
    heyaMap.set(h.id, { id: h.id, name: h.name });
  }
  return {
    events: world.narrative.events?.log ?? [],
    getRikishi: (id: string) => {
      const r = world.rikishi.get(id);
      return r ? projectRikishi(r, world) : null;
    },
    getHeya: (id: string) => world.heyas.get(id),
    rikishiMap,
    heyaMap,
    playerHeyaId: world.playerHeyaId,
  };
}

/**
 * Project governance summary with world stats.
 */
export function projectGovernanceSummary(world: WorldState): GovernanceSummary {
  return {
    governanceLog: world.economy.governanceLog ?? [],
    year: world.year,
    heyasCount: world.heyas.size,
  };
}

/**
 * Project basho results with participant data.
 */
export function projectBashoResults(world: WorldState, lastBasho: BashoResult) {
  const projectCache = new Map<string, ReturnType<typeof projectRikishi>>();
  const cachedProject = (r: { id: string }) => {
    let cached = projectCache.get(r.id);
    if (!cached) {
      cached = projectRikishi(r as Parameters<typeof projectRikishi>[0], world);
      projectCache.set(r.id, cached);
    }
    return cached;
  };

  const getRikishiData = (id: string) => {
    const r = world.rikishi.get(id);
    if (!r) return null;
    const h = r.heyaId ? world.heyas.get(r.heyaId) : null;
    return {
      rikishi: cachedProject(r),
      heyaName: h?.name ?? "Unknown Stable",
    };
  };

  const championBase = lastBasho.yusho ? getRikishiData(lastBasho.yusho) : null;
  // The ceremony is a historical document. Live currentBashoWins/Losses are
  // zeroed when the banzuke is published — in the interactive path that
  // happens synchronously inside END_BASHO, so by recap time they fabricate
  // a 0-0. The honest source is the persisted career snapshot, written in
  // the same publish pass; pre-publish (tick-path post_basho window) the
  // snapshot doesn't exist yet but the live fields are still truthful.
  const championEntity = lastBasho.yusho ? world.rikishi.get(lastBasho.yusho) : undefined;
  const championSnapshot = championEntity?.careerHistory?.find(
    (snap) => snap.year === lastBasho.year && snap.bashoName === lastBasho.bashoName
  );
  const championRecord = championSnapshot
    ? { wins: championSnapshot.wins, losses: championSnapshot.losses }
    : championEntity &&
        (championEntity.currentBashoWins ?? 0) + (championEntity.currentBashoLosses ?? 0) > 0
      ? {
          wins: championEntity.currentBashoWins ?? 0,
          losses: championEntity.currentBashoLosses ?? 0,
        }
      : undefined;
  const champion = championBase
    ? {
        ...championBase,
        record: championRecord,
      }
    : null;
  const isPlayerChampion = champion?.rikishi?.heyaId === world.playerHeyaId;

  const junYusho: { rikishi: ReturnType<typeof projectRikishi>; heyaName: string }[] = [];
  for (const id of lastBasho.junYusho ?? []) {
    const entry = getRikishiData(id);
    if (entry) junYusho.push(entry);
  }

  const kinboshiPairs: Array<{ winnerId: string; loserId: string }> = [];
  const liveMatches = world.competition.basho?.matches || [];
  if (liveMatches.length > 0) {
    for (const m of liveMatches) {
      if (!m.result?.isKinboshi) continue;
      const winnerId = m.result.winnerRikishiId;
      const loserId = m.result.loserRikishiId;
      if (winnerId && loserId) kinboshiPairs.push({ winnerId, loserId });
    }
  } else {
    // Recap renders after END_BASHO has cleared currentBasho. The persisted
    // BashoResult is the surviving historical document, so use its curated
    // kinboshi entries rather than fabricating an empty card.
    for (const entry of lastBasho.keyBouts ?? []) {
      if (entry.label !== "kinboshi") continue;
      const winnerId =
        entry.bout.winnerRikishiId ??
        (entry.bout.winner === "east" ? entry.eastRikishiId : entry.westRikishiId);
      const loserId =
        entry.bout.loserRikishiId ??
        (entry.bout.winner === "east" ? entry.westRikishiId : entry.eastRikishiId);
      if (winnerId && loserId) kinboshiPairs.push({ winnerId, loserId });
    }
  }
  const kinboshi = [];
  for (const pair of kinboshiPairs) {
    const winner = world.rikishi.get(pair.winnerId);
    const loser = world.rikishi.get(pair.loserId);
    if (winner && loser) {
      kinboshi.push({
        winner: cachedProject(winner),
        loser: cachedProject(loser),
      });
    }
  }

  // Each sansho may be shared — project every winner, not just one.
  const ginoSho = (lastBasho.ginoSho ?? [])
    .map((id) => world.rikishi.get(id))
    .filter((r): r is NonNullable<typeof r> => r != null)
    .map(cachedProject);
  const shukunSho = (lastBasho.shukunsho ?? [])
    .map((id) => world.rikishi.get(id))
    .filter((r): r is NonNullable<typeof r> => r != null)
    .map(cachedProject);
  const kantoSho = (lastBasho.kantosho ?? [])
    .map((id) => world.rikishi.get(id))
    .filter((r): r is NonNullable<typeof r> => r != null)
    .map(cachedProject);

  return {
    champion,
    isPlayerChampion,
    junYusho,
    kinboshi,
    ginoSho,
    shukunSho,
    kantoSho,
  };
}

/**
 * Project data for press conference questions.
 */
export function projectPressConferenceData(world: WorldState) {
  const playerHeya = getPlayerHeya(world);
  if (!playerHeya) return null;

  const lastBasho = world.history.ledger[world.history.ledger.length - 1];

  let totalWins = 0;
  let totalLosses = 0;
  // getHeyaRoster is memoized per world+week and already dedupes/resolves.
  for (const r of getHeyaRoster(world, playerHeya.id)) {
    totalWins += r.currentBashoWins ?? 0;
    totalLosses += r.currentBashoLosses ?? 0;
  }
  const winRate = totalWins + totalLosses > 0 ? totalWins / (totalWins + totalLosses) : 0.5;

  return {
    playerHeya,
    lastBasho,
    rosterStats: { totalWins, totalLosses, winRate },
  };
}

/**
 * Project player context for identification.
 */
export function projectPlayerContext(world: WorldState) {
  return {
    playerHeyaId: world.playerHeyaId,
  };
}
