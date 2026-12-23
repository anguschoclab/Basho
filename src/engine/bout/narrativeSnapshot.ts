/**
 * narrativeSnapshot.ts — D4 bout-narrative relocation: bout-time input capture.
 *
 * Generation of bout narrative is deterministic given its inputs (key-derived
 * rng streams — no sequence coupling), so render-side regeneration is
 * bit-identical BY CONSTRUCTION wherever the captured input set is complete.
 * This module captures exactly that input set at bout resolution time:
 *
 *   - east/west participant partials (the enumerated field set the beats read)
 *   - a world-shaped miniature: scalar context, participant-keyed dynamic
 *     containers, the bounded lookup-closure entities, division-filtered
 *     standings, and participant-relevant event-log entries.
 *
 * The schema's completeness is not trusted to eyeballing: it is proven by
 * tests/unit/engine/bout/narrativeInputReadSet.test.ts (proxy instrumentation
 * asserting generation reads nothing outside the schema) and the capture
 * contract tests in tests/unit/engine/bout/boutSnapshotCapture.test.ts.
 *
 * Capture semantics per container (derived empirically — see
 * scripts/measure/scratch-narrative-readset.ts):
 *   - standings scans skip other divisions, so a division-filtered map
 *     reproduces scan results exactly (relative order of division mates
 *     preserved by filter);
 *   - events.log access is `.find()` for sansho-conditional entries keyed on
 *     participant rikishiId — participant-keyed entries preserve find results;
 *   - boutMetrics/rivalry-pairs/culture reads are participant-keyed;
 *   - world.rikishi/heyas/personIdentities access is single-key .get() over a
 *     bounded closure (mentors, siblings, practice partners, history
 *     opponents, standings entries) — no whole-population scans exist.
 */
import type { Rikishi } from "@/engine/types/rikishi";
import type { BashoState } from "@/engine/types/basho";
import type { BoutResult } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";
import { makeRivalryKey } from "@/engine/narrative/rivalry/state";

export const NARRATIVE_SNAPSHOT_VERSION = 1;

/**
 * The participant field set — mirrors tests/helpers/boutNarrative/
 * narrativeInputSchema.ts exactly. KEEP IN SYNC: the read-set test validates
 * that generation reads nothing outside these fields.
 */
export const SNAPSHOT_RIKISHI_FIELDS = [
  "age",
  "archetypeHistory",
  "backstory",
  "behavior",
  "birthDay",
  "birthMonth",
  "birthYear",
  "bodyType",
  "careerHighlights",
  "careerHistory",
  "careerLosses",
  "careerRecord",
  "careerWins",
  "combatProfile",
  "consecutiveBashoFought",
  "consecutiveKachiKoshi",
  "consecutiveStrongOzeki",
  "consecutiveStrongSekiwake",
  "consecutiveYusho",
  "currentBashoLosses",
  "currentBashoWins",
  "currentInjury",
  "currentLossStreak",
  "currentWinStreak",
  "debutYear",
  "declinePhase",
  "division",
  "divisionRecords",
  "economics",
  "firstFromOriginThisBasho",
  "h2h",
  "height",
  "heyaId",
  "history",
  "id",
  "injured",
  "injuryStatus",
  "isSonOfStablemaster",
  "kyujoReason",
  "lineage",
  "marketability",
  "mentorId",
  "nationality",
  "origin",
  "personId",
  "personalityTraits",
  "practicePartners",
  "pressPersona",
  "rank",
  "rankNumber",
  "recentlyReturnedFromInjury",
  "recruitmentCohortId",
  "sanyakuPromotionThisBasho",
  "schoolOrigin",
  "shikona",
  "shikonaConferredEarly",
  "siblingIds",
  "stats",
  "wasDemotedFromOzeki",
  "weight",
  "weightJourney",
] as const;

export type SnapshotRikishi = Partial<Pick<Rikishi, (typeof SNAPSHOT_RIKISHI_FIELDS)[number] & keyof Rikishi>>;

export interface BoutNarrativeSnapshot {
  version: number;
  east: SnapshotRikishi;
  west: SnapshotRikishi;
  worldMini: {
    year: number;
    playerHeyaId?: string;
    rikishi: Record<string, SnapshotRikishi>;
    heyas: Record<string, unknown>;
    personIdentities: Record<string, unknown>;
    competition: {
      basho?: {
        bashoName?: string;
        day?: number;
        id?: string;
        reenteredOnDay?: unknown;
        standings: Record<string, unknown>;
        boutMetrics: Record<string, unknown>;
      };
      ozekiKadoban?: unknown;
    };
    narrative: {
      rivalriesState?: { pairs: Record<string, unknown> };
      culture?: { heyas: Record<string, unknown> };
      events?: { log: EngineEvent[] };
    };
    history?: {
      records?: { allTime?: { oldestMakuuchiKachiKoshi?: unknown } };
    };
  };
}

function pickFields(r: Rikishi): SnapshotRikishi {
  const out: Record<string, unknown> = {};
  for (const f of SNAPSHOT_RIKISHI_FIELDS) {
    const v = (r as unknown as Record<string, unknown>)[f];
    if (v !== undefined) out[f] = structuredClone(v);
  }
  return out as SnapshotRikishi;
}

/**
 * Thin capture for lookup-closure entities — covers every verified scan
 * usage (division/rank/shikona/wins reads in standings and history scans)
 * without transplanting whole entities. Extended by the capture contract
 * tests if a deeper read surfaces.
 */
function pickThin(r: Rikishi): SnapshotRikishi {
  const out: Record<string, unknown> = {};
  for (const f of [
    "id",
    "division",
    "rank",
    "rankNumber",
    "shikona",
    "currentBashoWins",
    "currentBashoLosses",
    "heyaId",
    "personId",
    "mentorId",
    "siblingIds",
  ] as const) {
    const v = (r as unknown as Record<string, unknown>)[f];
    if (v !== undefined) out[f] = structuredClone(v);
  }
  return out as SnapshotRikishi;
}

/**
 * Capture the bout-time narrative inputs. Must be called at resolution time
 * — the inputs (rivalry heat, standings, boutMetrics, records) mutate as the
 * basho proceeds, and regeneration must reproduce what was true AT the bout.
 */
export function captureNarrativeSnapshot(
  result: BoutResult,
  east: Rikishi,
  west: Rikishi,
  basho: BashoState | undefined,
  world: WorldState
): BoutNarrativeSnapshot {
  void result;
  const divisions = new Set([east.division, west.division]);

  // Lookup closure — single-key .get() targets across the beat surface:
  // mentors, siblings, practice partners, history/h2h opponents, plus every
  // rikishi key the standings scans can touch.
  const closureIds = new Set<string>();
  for (const r of [east, west]) {
    if (r.mentorId) closureIds.add(r.mentorId);
    for (const sib of r.siblingIds ?? []) {
      closureIds.add(sib);
    }
    for (const partner of r.practicePartners ?? []) {
      closureIds.add(partner);
    }
    for (const h of r.history ?? []) {
      if (h?.opponentId) closureIds.add(h.opponentId);
    }
    for (const key of Object.keys(r.h2h ?? {})) {
      closureIds.add(key);
    }
  }
  const standingsMini: Record<string, unknown> = {};
  if (basho?.standings) {
    for (const [rid, rec] of basho.standings as Map<string, unknown>) {
      const entity = world.rikishi.get(rid);
      const division = entity?.division;
      if (division !== undefined && !divisions.has(division)) continue;
      standingsMini[rid] = structuredClone(rec);
      closureIds.add(rid);
    }
  }

  const rikishiMini: Record<string, SnapshotRikishi> = {};
  for (const rid of closureIds) {
    if (rid === east.id || rid === west.id) continue; // participants captured deep
    const entity = world.rikishi.get(rid);
    if (!entity) continue;
    rikishiMini[rid] = pickThin(entity);
  }
  // Participants ride the lookup map too (beats re-get them in scan loops)
  // — thin copy suffices since scan usage is thin; the deep copies are the
  // top-level east/west fields.
  rikishiMini[east.id] = rikishiMini[east.id] ?? pickThin(east);
  rikishiMini[west.id] = rikishiMini[west.id] ?? pickThin(west);

  const heyasMini: Record<string, unknown> = {};
  for (const r of [east, west]) {
    if (!r.heyaId || heyasMini[r.heyaId]) continue;
    const heya = world.heyas.get(r.heyaId);
    if (heya) heyasMini[r.heyaId] = structuredClone(heya);
  }

  const personsMini: Record<string, unknown> = {};
  const personIds = new Set<string>();
  for (const r of [east, west]) {
    if (r.personId) personIds.add(r.personId);
    if (r.mentorId) {
      const mentor = world.rikishi.get(r.mentorId);
      if (mentor?.personId) personIds.add(mentor.personId);
    }
  }
  for (const pid of personIds) {
    const person = world.personIdentities?.get(pid);
    if (person) personsMini[pid] = structuredClone(person);
  }

  const boutMetricsMini: Record<string, unknown> = {};
  const metrics = basho?.boutMetrics as Record<string, unknown> | undefined;
  if (metrics) {
    for (const rid of [east.id, west.id]) {
      if (metrics[rid] !== undefined) boutMetricsMini[rid] = structuredClone(metrics[rid]);
    }
  }

  const pairsMini: Record<string, unknown> = {};
  const pairs = world.narrative?.rivalriesState?.pairs as Record<string, unknown> | undefined;
  if (pairs) {
    const key = makeRivalryKey(east.id, west.id);
    if (pairs[key] !== undefined) pairsMini[key] = structuredClone(pairs[key]);
  }

  const cultureMini: Record<string, unknown> = {};
  const cultureHeyas = world.narrative?.culture?.heyas as Record<string, unknown> | undefined;
  if (cultureHeyas) {
    for (const r of [east, west]) {
      if (r.heyaId && cultureHeyas[r.heyaId] !== undefined) {
        cultureMini[r.heyaId] = structuredClone(cultureHeyas[r.heyaId]);
      }
    }
  }

  const participantIds = new Set([east.id, west.id]);
  const eventsMini = (world.narrative?.events?.log ?? []).filter((e) => {
    const rid = (e.data as Record<string, unknown> | undefined)?.rikishiId;
    return typeof rid === "string" && participantIds.has(rid);
  }).map((e) => structuredClone(e));

  const oldestKachi = (world.history as { records?: { allTime?: { oldestMakuuchiKachiKoshi?: unknown } } } | undefined)
    ?.records?.allTime?.oldestMakuuchiKachiKoshi;

  return {
    version: NARRATIVE_SNAPSHOT_VERSION,
    east: pickFields(east),
    west: pickFields(west),
    worldMini: {
      year: world.year,
      playerHeyaId: world.playerHeyaId,
      rikishi: rikishiMini,
      heyas: heyasMini,
      personIdentities: personsMini,
      competition: {
        basho: basho
          ? {
              bashoName: basho.bashoName,
              day: basho.day,
              id: (basho as { id?: string }).id,
              reenteredOnDay: structuredClone((basho as { reenteredOnDay?: unknown }).reenteredOnDay),
              standings: standingsMini,
              boutMetrics: boutMetricsMini,
            }
          : undefined,
        ozekiKadoban: structuredClone((world.competition as { ozekiKadoban?: unknown } | undefined)?.ozekiKadoban),
      },
      narrative: {
        rivalriesState: pairs ? { pairs: pairsMini } : undefined,
        culture: cultureHeyas ? { heyas: cultureMini } : undefined,
        events: { log: eventsMini },
      },
      history: oldestKachi !== undefined
        ? { records: { allTime: { oldestMakuuchiKachiKoshi: structuredClone(oldestKachi) } } }
        : undefined,
    },
  };
}
