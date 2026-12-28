import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { Rikishi } from "@/engine/types/rikishi";
import { TalentPoolType, TalentCandidate, TalentPoolState } from "@/engine/types/talent";
import { convertCandidateToRikishi } from "@/engine/generation/CandidateBuilder";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { getHeya } from "@/engine/core/queries";
import { assessMaezumo } from "@/engine/generation/MaezumoService";
import { countsAsForeign } from "@/engine/utils/citizenshipUtils";
import {
  candidateConsumesForeignSlot,
  isCandidateAgeEligible,
  isCandidateForeignBlocked,
} from "@/engine/generation/talentPoolReads";
import { mintFamilyBonds } from "@/engine/generation/FamilyBondService";
import { emitSigningAnnouncement } from "@/engine/media/signingAnnouncement";
import { queueRikishiFamilyNetwork } from "@/engine/generation/FamilyNetworkService";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { publicOriginForBirthplace } from "@/engine/generation/birthplaceDistribution";
import { ensureUniqueShikona } from "@/engine/shikona/uniqueness";
import {
  MAKUSHITA_TSUKEDASHI_RANK,
  SANDANME_TSUKEDASHI_RANK,
} from "@/constants/engine/recruitment";


/** Debut placement for a freshly converted rikishi: tsukedashi credential
 *  holders enter the banzuke directly at their credential slot; everyone
 *  else is unranked until the maezumo preliminary next basho. Mutates the
 *  in-construction rikishi BEFORE addRikishi. */
function applyDebutPlacement(
  rikishi: Rikishi,
  candidate: TalentCandidate,
  world: WorldState
): void {
  if (candidate.tsukedashi) {
    // Tsukedashi debut: qualified amateurs enter the banzuke directly —
    // Ms60 (makushita) or Sd80 (sandanme), no maezumo prelims. The
    // `isMaezumo && maezumoCompleted` pair marks a credential holder
    // awaiting debut: excluded from the running card and the prelims,
    // graduated at the next publish into his TD slot (real debut is
    // always next basho, never mid-card).
    const isMakushita = candidate.tsukedashi === "makushita";
    rikishi.division = isMakushita ? "makushita" : "sandanme";
    rikishi.rank = rikishi.division;
    rikishi.rankNumber = isMakushita ? MAKUSHITA_TSUKEDASHI_RANK : SANDANME_TSUKEDASHI_RANK;
    rikishi.maezumoCompleted = true;
    rikishi.isMaezumo = true;
  } else {
    // Apply maezumo assessment to determine initial jonokuchi rankNumber
    const maezumoResult = assessMaezumo(rikishi, world.seed ?? "default");
    if (maezumoResult.rankNumber !== undefined) {
      rikishi.rankNumber = maezumoResult.rankNumber;
    }
    // §3 maezumo — the shin-deshi is unranked until he fights his
    // preliminary next basho and graduates onto the jonokuchi banzuke.
    rikishi.isMaezumo = true;
    rikishi.maezumoCompleted = false;
  }
}

/**
 * Internal helper for materialization that tracks state updates during a loop.
 */
export function materializeCandidateToRikishiInternal(
  world: WorldState,
  candidateId: Id,
  heyaId: Id,
  candidates: Record<Id, TalentCandidate>,
  pools: Record<TalentPoolType, TalentPoolState>
): {
  impact: StateImpact;
  nextCandidates: Record<Id, TalentCandidate>;
  nextPools: Record<TalentPoolType, TalentPoolState>;
  /** Set when a new rikishi entity was actually minted (undefined when the
   *  already-materialized guard short-circuited). */
  newRikishiId?: string;
} {
  const builder = createImpactBuilder("materializeCandidateToRikishiInternal");
  const candidate = candidates[candidateId];
  if (!candidate) return { impact: builder.build(), nextCandidates: candidates, nextPools: pools };
  let newRikishiId: string | undefined;

  // Already-materialized guard: the rikishi id is the candidate's personId,
  // so a stale "signed" candidate whose personId is already a live rikishi
  // must not mint a duplicate entity or re-append the roster slot. The
  // candidate is still stripped from the pools below.
  if (!world.rikishi.has(candidate.personId)) {
    const rng = RNGRegistry.getSystemRNG(world, "scouting", `materialize_${candidateId}`);
    const person =
      world.personIdentities?.get(candidate.personId) ??
      createPersonIdentity({
        id: candidate.personId,
        seed: world.seed,
        birthYear: candidate.birthYear,
        birthplaceContext: "active_rikishi",
        originHint: candidate.originRegion,
      });
    if (!world.personIdentities?.has(candidate.personId)) {
      builder.upsertPersonIdentity(person);
    }
    const converted = convertCandidateToRikishi({
      candidate,
      rng,
      currentYear: world.year,
      heyaId,
    });
    const rikishi = {
      ...converted,
      personId: candidate.personId,
      birthYear: person.birthDate.year,
      birthMonth: person.birthDate.month,
      birthDay: person.birthDate.day,
      origin: publicOriginForBirthplace(person.birthPlace),
    };

    // Live-name guard: a candidate name colliding with an active or retired
    // rikishi re-rolls before the entity lands — duplicate shikona corrupt
    // lineage surfaces (chronicle, retirement feeds, founder lineage).
    const uniqueName = ensureUniqueShikona({
      world,
      proposed: rikishi.shikona,
      rng,
      config: { nationality: rikishi.nationality },
    });
    if (uniqueName !== rikishi.shikona) {
      rikishi.shikona = uniqueName;
      rikishi.name = uniqueName;
    }

    applyDebutPlacement(rikishi, candidate, world);

    // W AB5 — the foreign-slot queue: a slot-consuming recruit materializing
    // into an occupied stable waits as a trainee rather than being turned
    // away. Trainees are not banzuke-registered — the slot frees them, not
    // the other way round. Read AFTER debut placement so the count reflects
    // only already-registered foreigners (the signee never counts himself).
    if (candidateConsumesForeignSlot(candidate) && isCandidateForeignBlocked(world, candidate, heyaId)) {
      rikishi.isTrainee = true;
      rikishi.traineeSinceYear = world.year;
    }

    const { familyAnchorBirthYear, familyBirthPlace } = mintFamilyBonds(
      world,
      builder,
      rikishi,
      candidate,
      heyaId,
      rng,
      person
    );
    const familyWorld = {
      ...world,
      personIdentities: new Map(world.personIdentities ?? []),
    };
    familyWorld.personIdentities.set(person.id, person);
    queueRikishiFamilyNetwork(familyWorld, builder, rikishi, {
      ...(familyAnchorBirthYear !== undefined ? { familyAnchorBirthYear } : {}),
      ...(familyBirthPlace !== undefined ? { familyBirthPlace } : {}),
    });

    builder.addRikishi(rikishi);
    newRikishiId = rikishi.id;
    const heya = getHeya(world, heyaId);
    if (heya) {
      builder.updateHeya(heyaId, {
        rikishiIds: [...(heya.rikishiIds || []), rikishi.id],
        // §5.x established channel: whichever path minted the foreigner
        // (NPC bid, direct pick, player offer), the amateur-network
        // pipeline is now live — see `Heya.hadForeigner`.
        ...(candidateConsumesForeignSlot(candidate) ? { hadForeigner: true } : {}),
      });
    }

    // W AB4 — signing-announcement coverage. Emitted at materialization so
    // player and NPC signings surface identically; the frequency gate inside
    // keeps ordinary jonokuchi entrants silent. The `person` object in scope
    // pre-dates this materialization's family-network build — its edges are
    // exactly the established-family substrate the legacy scan reads.
    if (heya) {
      emitSigningAnnouncement(world, builder, {
        rikishi,
        candidate,
        heya,
        preexistingPerson: person,
      });
    }
  }

  // Purely remove candidate from pools/candidates tracking
  const { [candidateId]: _, ...nextCandidates } = candidates;

  const nextPools = { ...pools };
  for (const pt of Object.keys(nextPools) as TalentPoolType[]) {
    nextPools[pt] = {
      ...nextPools[pt],
      candidatesVisible: nextPools[pt].candidatesVisible.filter(
        (cid: string) => cid !== candidateId
      ),
      candidatesHidden: nextPools[pt].candidatesHidden.filter((cid: string) => cid !== candidateId),
    };
  }

  return { impact: builder.build(), nextCandidates, nextPools, newRikishiId };
}

/**
 * Converts a signed candidate into a full Rikishi entity and adds them to the world.
 * Standardized pure implementation used for both NPC fast-path and weekly resolution.
 * Returns StateImpact describing rikishi materialization instead of mutating directly.
 */
/**
 * Finalizes all "signed" candidates by converting them into full Rikishi entities.
 * This ensures recruits are actually added to stable rosters and the world state.
 *
 * Scans BOTH the main talentPool and the candidatePool watchlist: the
 * poaching pipeline resolves deadlines to `signed` on candidatePool copies,
 * which mirror a main-pool candidate id — so a materialized watchlist entry
 * also consumes the main-pool copy (the same person cannot sign twice).
 */
/** Strip a candidate id out of a pool's candidate record + visibility lists. */
function stripCandidateFromPool(
  id: Id,
  candidates: Record<Id, TalentCandidate>,
  pools: Record<TalentPoolType, TalentPoolState>
) {
  const { [id]: _removed, ...nextCandidates } = candidates;
  const nextPools = { ...pools };
  for (const pt of Object.keys(nextPools) as TalentPoolType[]) {
    nextPools[pt] = {
      ...nextPools[pt],
      candidatesVisible: nextPools[pt].candidatesVisible.filter((cid) => cid !== id),
      candidatesHidden: nextPools[pt].candidatesHidden.filter((cid) => cid !== id),
    };
  }
  return { nextCandidates, nextPools };
}

interface FinalizeContext {
  world: WorldState;
  builder: ReturnType<typeof createImpactBuilder>;
  foreignOccupied: Set<Id>;
  mintedPersonIds: Set<string>;
}

/**
 * Materialize one signed candidate out of the given pool records.
 * Returns the updated records plus whether the entry was consumed.
 */
function processSignedCandidate(
  id: Id,
  candidates: Record<Id, TalentCandidate>,
  pools: Record<TalentPoolType, TalentPoolState>,
  ctx: FinalizeContext
): {
  candidates: Record<Id, TalentCandidate>;
  pools: Record<TalentPoolType, TalentPoolState>;
  consumed: boolean;
} {
  const { world, builder, foreignOccupied, mintedPersonIds } = ctx;
  const candidate = candidates[id];
  if (!candidate || candidate.availabilityState !== "signed") {
    return { candidates, pools, consumed: false };
  }
  if (candidate.competingSuitors.length === 0) {
    return { candidates, pools, consumed: false };
  }
  const winner = candidate.competingSuitors[0];
  const heyaId = winner.heyaId;
  if (!world.heyas.has(heyaId)) {
    return { candidates, pools, consumed: false };
  }

  // The person was already materialized via another pool copy this pass —
  // consume the duplicate entry without minting a second rikishi.
  if (mintedPersonIds.has(candidate.personId)) {
    const stripped = stripCandidateFromPool(id, candidates, pools);
    return { candidates: stripped.nextCandidates, pools: stripped.nextPools, consumed: true };
  }

  if (candidateConsumesForeignSlot(candidate) && foreignOccupied.has(heyaId)) {
    return {
      candidates: {
        ...candidates,
        [id]: {
          ...candidate,
          availabilityState: "available" as const,
          competingSuitors: [],
        },
      },
      pools,
      consumed: true,
    };
  }

  // Last-line age gate (V20-E15): a signed candidate who aged past
  // eligibility while talks resolved is released back to the pool rather
  // than materializing an illegal debut.
  if (!isCandidateAgeEligible(world, candidate)) {
    return {
      candidates: {
        ...candidates,
        [id]: {
          ...candidate,
          availabilityState: "available" as const,
          competingSuitors: [],
        },
      },
      pools,
      consumed: true,
    };
  }

  const resolution = materializeCandidateToRikishiInternal(world, id, heyaId, candidates, pools);
  builder.merge(resolution.impact);
  if (resolution.newRikishiId) mintedPersonIds.add(candidate.personId);
  if (candidateConsumesForeignSlot(candidate)) foreignOccupied.add(heyaId);
  return { candidates: resolution.nextCandidates, pools: resolution.nextPools, consumed: true };
}

/**
 * Converts signed candidates into roster rikishi at their destination heyas — shared by the plain and bidding NPC recruitment paths.
 */
export function finalizeSignedCandidates(world: WorldState): StateImpact {
  const builder = createImpactBuilder("finalizeSignedCandidates");
  const tp = world.recruitment.talentPool;
  const cp = world.recruitment.candidatePool;
  if (!tp && !cp) return builder.build();

  let tpCandidates: Record<Id, TalentCandidate> = { ...(tp?.candidates ?? {}) };
  let tpPools: Record<TalentPoolType, TalentPoolState> = {
    ...(tp?.pools ?? {}),
  } as Record<TalentPoolType, TalentPoolState>;
  let tpChanged = false;

  let cpCandidates: Record<Id, TalentCandidate> = { ...(cp?.candidates ?? {}) };
  let cpPools: Record<TalentPoolType, TalentPoolState> = {
    ...(cp?.pools ?? {}),
  } as Record<TalentPoolType, TalentPoolState>;
  let cpChanged = false;

  // §5.4 last-line guard: regardless of which path signed a candidate, a heya
  // can never materialize a second slot-consuming foreigner. Excess signings
  // fall through — the candidate returns to the pool for next cycle.
  const foreignOccupied = new Set<Id>();
  for (const r of world.rikishi.values()) {
    if (!r.isRetired && r.heyaId && countsAsForeign(r, world.year)) {
      foreignOccupied.add(r.heyaId);
    }
  }

  // personIds minted during THIS pass — the rikishi map on `world` is the
  // pre-impact snapshot, so a candidate copied into both pools would
  // otherwise mint a second rikishi for the same person in one batch.
  const ctx: FinalizeContext = { world, builder, foreignOccupied, mintedPersonIds: new Set() };

  if (tp) {
    for (const id in tp.candidates) {
      if (!Object.prototype.hasOwnProperty.call(tp.candidates, id)) continue;
      const res = processSignedCandidate(id, tpCandidates, tpPools, ctx);
      tpCandidates = res.candidates;
      tpPools = res.pools;
      if (res.consumed) tpChanged = true;
    }
  }

  if (cp) {
    for (const id in cp.candidates) {
      if (!Object.prototype.hasOwnProperty.call(cp.candidates, id)) continue;
      const res = processSignedCandidate(id, cpCandidates, cpPools, ctx);
      cpCandidates = res.candidates;
      cpPools = res.pools;
      if (!res.consumed) continue;
      cpChanged = true;
      // The watchlist copy mirrors a main-pool candidate id — once it is
      // consumed here, the main-pool entry must go too (same person).
      if (tp && tpCandidates[id] && res.candidates[id] === undefined) {
        const stripped = stripCandidateFromPool(id, tpCandidates, tpPools);
        tpCandidates = stripped.nextCandidates;
        tpPools = stripped.nextPools;
        tpChanged = true;
      }
    }
  }

  // Only emit pool updates if we actually materialized someone.
  // Otherwise this overwrites upstream talent pool changes (e.g. from
  // fillVacanciesForNPCWithBidding) via Object.assign in the impact merge.
  if (tpChanged && tp) {
    builder.updateRecruitment({
      talentPool: {
        ...tp,
        candidates: tpCandidates,
        pools: tpPools,
      },
    });
  }
  if (cpChanged && cp) {
    builder.updateRecruitment({
      candidatePool: {
        ...cp,
        candidates: cpCandidates,
        pools: cpPools,
      },
    });
  }

  return builder.build();
}
