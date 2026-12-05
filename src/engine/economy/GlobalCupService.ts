/**
 * GlobalCupService.ts
 * ==================
 * Orchestrates the "Worlds Exhibition" off-season tournament.
 * (Phase 3: Global Circuit & Rivalry Dynamics)
 */

import { WorldState } from "@/engine/types/world";
import { Rikishi } from "@/engine/types/rikishi";
import { createImpactBuilder, ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { StateImpact } from "@/engine/core/StateImpact";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { isForeign } from "@/engine/utils/identity";
import type {
  GlobalCupMatch,
  GlobalCupParticipant,
  GlobalCupState,
  GlobalCupHistoryEntry,
  GlobalCupBoutResult,
} from "@/engine/types/globalCup";
import { getRikishi } from "@/engine/core/queries";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { SeededRNG } from "@/engine/core/rng";

function findTalentCandidate(world: WorldState, id: string) {
  const candidates = world.recruitment.talentPool?.candidates;
  if (!candidates) return undefined;
  return Object.values(candidates).find((c) => c.candidateId === id || c.personId === id);
}

function personIdForParticipant(
  world: WorldState,
  participant: Omit<GlobalCupParticipant, "personId">
): string {
  const rikishi = world.rikishi.get(participant.rikishiId);
  if (rikishi?.personId) return rikishi.personId;
  if (rikishi) return `person:rikishi:${rikishi.id}`;
  const candidate = findTalentCandidate(world, participant.rikishiId);
  if (candidate?.personId) return candidate.personId;
  return `person:globalCup:${participant.rikishiId}`;
}

function withPersonIds(
  world: WorldState,
  participants: Array<Omit<GlobalCupParticipant, "personId">>
): GlobalCupParticipant[] {
  return participants.map((p) => ({ ...p, personId: personIdForParticipant(world, p) }));
}

function upsertParticipantIdentities(
  world: WorldState,
  participants: GlobalCupParticipant[],
  builder: ReturnType<typeof createImpactBuilder>
): void {
  for (const participant of participants) {
    const personId = participant.personId;
    if (!personId || world.personIdentities?.has(personId)) continue;
    const rikishi = world.rikishi.get(participant.rikishiId);
    const candidate = rikishi ? undefined : findTalentCandidate(world, participant.rikishiId);
    const fallbackAge = new SeededRNG(`globalcup-age:${world.seed}:${participant.rikishiId}`).int(
      23,
      31
    );
    const birthYear = rikishi?.birthYear ?? candidate?.birthYear ?? world.year - fallbackAge;
    const birthDate =
      rikishi?.birthMonth && rikishi.birthDay
        ? { year: rikishi.birthYear, month: rikishi.birthMonth, day: rikishi.birthDay }
        : undefined;
    builder.upsertPersonIdentity(
      createPersonIdentity({
        id: personId,
        seed: world.seed,
        birthYear,
        birthDate,
        birthplaceContext: "active_rikishi",
        originHint: rikishi?.origin ?? candidate?.originRegion ?? participant.nationality,
      })
    );
  }
}

/**
 * Selection: Top 6 JSA Rikishi (by Rank) + 2 International Challengers.
 */
function selectParticipants(world: WorldState): GlobalCupParticipant[] {
  const pool: Rikishi[] = [];
  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (r && !r.injured) pool.push(r);
  }
  pool.sort((a, b) => {
    const rankVal = (r: Rikishi) =>
      r.rank === "yokozuna"
        ? 100
        : r.rank === "ozeki"
          ? 80
          : r.rank === "sekiwake"
            ? 60
            : r.rank === "komusubi"
              ? 40
              : r.rankNumber
                ? 20 - r.rankNumber / 10
                : 0;
    return rankVal(b) - rankVal(a);
  });

  const jsaElites: GlobalCupParticipant[] = pool.slice(0, 6).map((r, i) => ({
    rikishiId: r.id,
    shikona: r.shikona || r.name || "Unknown",
    rank: r.rank || "Maegashira",
    heyaId: r.heyaId,
    nationality: r.nationality || "Japan",
    isChallenger: false,
    seed: i + 1,
  }));

  const talentPool = world.recruitment.talentPool;
  const foreignCandidates = [];
  if (talentPool) {
    for (const c of Object.values(talentPool.candidates)) {
      if (isForeign(c) && c.availabilityState === "available") {
        foreignCandidates.push(c);
      }
    }
  }
  const sortedForeignCandidates = [...foreignCandidates].sort(
    (a, b) => (b.talentSeed ?? 0) - (a.talentSeed ?? 0)
  );

  // Pick or generate challenger 1
  let c1: GlobalCupParticipant;
  if (sortedForeignCandidates.length > 0) {
    const best = sortedForeignCandidates[0];
    c1 = {
      rikishiId: best.candidateId,
      shikona: best.name,
      rank: "Ozeki",
      nationality: best.nationality,
      isChallenger: true,
      seed: 7,
    };
  } else {
    c1 = {
      rikishiId: `challenger_${world.year}_1`,
      shikona: "Giant of the Steppe",
      rank: "Ozeki",
      nationality: "Mongolia",
      isChallenger: true,
      seed: 7,
    };
  }

  // Pick or generate challenger 2
  let c2: GlobalCupParticipant;
  if (sortedForeignCandidates.length > 1) {
    const best = sortedForeignCandidates[1];
    c2 = {
      rikishiId: best.candidateId,
      shikona: best.name,
      rank: "Ozeki",
      nationality: best.nationality,
      isChallenger: true,
      seed: 8,
    };
  } else {
    c2 = {
      rikishiId: `challenger_${world.year}_2`,
      shikona: "Estonian Colossus",
      rank: "Ozeki",
      nationality: "Estonia",
      isChallenger: true,
      seed: 8,
    };
  }

  return withPersonIds(world, [...jsaElites, c1, c2]);
}

/**
 * Phase 1: Initialize the tournament on Day 1 of the year-end tick.
 */
function initializeTournament(world: WorldState): StateImpact {
  const builder = createImpactBuilder("GlobalCupService.initializeTournament");
  const participants = selectParticipants(world);
  upsertParticipantIdentities(world, participants, builder);

  // Cannot run a meaningful tournament without a full bracket.
  if (participants.length < 8) {
    return builder.build();
  }

  const bracket: GlobalCupMatch[] = [];
  // Quarterfinals: 1v8, 2v7, 3v6, 4v5
  const pairings = [
    [0, 7],
    [1, 6],
    [2, 5],
    [3, 4],
  ];
  pairings.forEach((pair, i) => {
    bracket.push({
      id: `gc_${world.year}_qf_${i}`,
      round: "quarterfinal",
      matchNumber: i + 1,
      eastRikishiId: participants[pair[0]].rikishiId,
      westRikishiId: participants[pair[1]].rikishiId,
      day: world.dayIndexGlobal,
    });
  });

  const state: GlobalCupState = {
    year: world.year,
    phase: "quarterfinals",
    isActive: true,
    participants,
    bracket,
    startedAtWeek: world.week,
  };

  builder.updateCompetition({ globalCup: state });
  builder.logEvent(
    "GLOBAL_CUP_START",
    "narrative",
    {
      incident: `The Worlds Exhibition ${world.year} has begun! 8 elite wrestlers enter the dohyo.`,
    },
    { importance: "headline" }
  );

  return builder.build();
}

function simulateMatch(world: WorldState, match: GlobalCupMatch): GlobalCupBoutResult {
  const rng = RNGRegistry.getSystemRNG(world, "global_cup", `match_${match.id}`);
  const east = getRikishi(world, match.eastRikishiId);
  const west = getRikishi(world, match.westRikishiId);

  // Simplistic simulation for Global Cup (Option B)
  // In production, this would call the full bout resolver.
  const eastPower = east?.stats?.power ?? 70;
  const westPower = west?.stats?.power ?? 70;
  const total = eastPower + westPower;
  const roll = rng.next() * total;

  return {
    winner: (roll < eastPower ? "east" : "west") as "east" | "west",
    winningKimarite: "yorikiri",
    duration: 12,
  };
}

function finalizeTournament(
  world: WorldState,
  builder: InstanceType<typeof ImpactBuilder>,
  winnerId: string,
  winnerName: string,
  participantIds: string[]
) {
  builder.logEvent(
    "GLOBAL_CUP_FINALE",
    "narrative",
    {
      winnerId,
      winnerName,
      incident: `The Worlds Exhibition has concluded. ${winnerName} has been crowned the Global Champion of ${world.year}.`,
    },
    { importance: "headline" }
  );

  // History update
  const chronicle = world.narrative.chronicle || {
    eraLabels: [],
    topChampions: [],
    greatestRivalries: [],
    globalCups: [],
  };
  const historyEntry: GlobalCupHistoryEntry = {
    year: world.year,
    championId: winnerId,
    championName: winnerName,
    participantCount: 8,
    participantIds,
    wasPlayerChampion: world.rikishi.get(winnerId)?.heyaId === world.playerHeyaId,
  };

  builder.updateNarrative({
    chronicle: {
      ...chronicle,
      globalCups: [...(chronicle.globalCups || []), historyEntry],
    },
  });
}

/**
 * Phase 2 & 3: Advance tournament (process current round, build next).
 */
function advanceTournament(world: WorldState): StateImpact {
  const builder = createImpactBuilder("GlobalCupService.advanceTournament");
  const state = world.competition.globalCup;
  if (!state || !state.isActive) return builder.build();

  const nextBracket = state.bracket.map((match) => ({ ...match }));
  const currentRound = state.phase;

  // 1. Resolve current matches if not already resolved
  const unresolved = nextBracket.filter(
    (m) =>
      m.round === currentRound.slice(0, -1) ||
      (currentRound === "quarterfinals" && m.round === "quarterfinal") ||
      (currentRound === "semifinals" && m.round === "semifinal") ||
      (currentRound === "finale" && m.round === "final")
  );

  unresolved.forEach((match) => {
    if (match.winnerRikishiId) return;
    const result = simulateMatch(world, match);
    match.winnerRikishiId = result.winner === "east" ? match.eastRikishiId : match.westRikishiId;
    match.result = result;
  });

  const getWinner = (m: (typeof unresolved)[number]) => m.winnerRikishiId || "";

  // 2. Transition phase
  if (currentRound === "quarterfinals") {
    // Build Semifinals
    const winners = unresolved.map(getWinner);
    const semis: GlobalCupMatch[] = [
      {
        id: `gc_${world.year}_sf_1`,
        round: "semifinal",
        matchNumber: 1,
        eastRikishiId: winners[0],
        westRikishiId: winners[3],
        day: world.dayIndexGlobal,
      },
      {
        id: `gc_${world.year}_sf_2`,
        round: "semifinal",
        matchNumber: 2,
        eastRikishiId: winners[1],
        westRikishiId: winners[2],
        day: world.dayIndexGlobal,
      },
    ];
    builder.updateCompetition({
      globalCup: {
        ...state,
        phase: "semifinals",
        bracket: [...nextBracket, ...semis],
      },
    });
  } else if (currentRound === "semifinals") {
    // Build Finale
    const winners = unresolved.map(getWinner);
    const finale: GlobalCupMatch = {
      id: `gc_${world.year}_f`,
      round: "final",
      matchNumber: 1,
      eastRikishiId: winners[0],
      westRikishiId: winners[1],
      day: world.dayIndexGlobal,
    };
    builder.updateCompetition({
      globalCup: {
        ...state,
        phase: "finale",
        bracket: [...nextBracket, finale],
      },
    });
  } else if (currentRound === "finale") {
    // Complete
    const winnerId = getWinner(unresolved[0]);
    const winner = state.participants.find((p) => p.rikishiId === winnerId);

    finalizeTournament(
      world,
      builder,
      winnerId,
      winner?.shikona || "Unknown",
      state.participants.map((p) => p.rikishiId)
    );
    builder.updateCompetition({
      globalCup: {
        ...state,
        phase: "complete",
        isActive: false,
        championId: winnerId,
      },
    });
  }

  return builder.build();
}

/**
 * Namespace preserving the public GlobalCupService.* surface.
 */
export const GlobalCupService = {
  selectParticipants,
  initializeTournament,
  advanceTournament,
  simulateMatch,
  finalizeTournament,
};
