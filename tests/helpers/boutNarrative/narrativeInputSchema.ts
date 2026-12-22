/**
 * narrativeInputSchema.ts — first-guess input schema for bout-narrative
 * regeneration, derived empirically by proxy instrumentation
 * (scripts/measure/scratch-narrative-readset.ts — ~1,542 paths over diverse
 * in-vivo bouts) and iterated to green against narrativeInputReadSet.test.ts.
 *
 * Semantics per entry:
 * - `subtree` — capture the value/subtree wholesale at this path.
 * - `keyed` — dynamic-key container; capture only the keys generation will
 *   look up, resolved at capture time (participants + lookup closure).
 * - `filtered` — scan-semantics container (standings, events log); capture
 *   a miniature preserving relative order of entries the scan predicates
 *   can match (division mates / participant-relevant events).
 *
 * The schema's teeth: narrativeInputReadSet.test.ts asserts generation reads
 * NOTHING outside these prefixes. If it holds, capturing exactly these paths
 * at bout time makes render-side regeneration bit-identical BY CONSTRUCTION.
 *
 * NOTE: `result.*` is absent deliberately — BoutResult is already persisted
 * in full; it needs no snapshot capture.
 */
export interface NarrativeInputSchemaEntry {
  prefix: string;
  capture: "subtree" | "keyed" | "filtered";
  note?: string;
}

const RIKISHI_FIELDS = [
  "age",
  "archetypeHistory",
  "backstory",
  "behavior",
  "birthDay",
  "birthYear",
  "birthMonth",
  "bodyType",
  "careerHighlights",
  "careerHistory",
  "careerLosses",
  "careerRecord",
  "careerWins",
  "combatProfile",
  "consecutiveBashoFought",
  "currentInjury",
  "consecutiveKachiKoshi",
  "consecutiveStrongOzeki",
  "consecutiveStrongSekiwake",
  "consecutiveYusho",
  "currentBashoLosses",
  "currentBashoWins",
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
  "lineage",
  "marketability",
  "mentorId",
  "nationality",
  "origin",
  "personId",
  "personalityTraits",
  "practicePartners",
  "kyujoReason",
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

export const NARRATIVE_INPUT_SCHEMA: readonly NarrativeInputSchemaEntry[] = [
  // Participant entities — the enumerated field set. h2h/history/divisionRecords
  // are covered by their parent prefix (subtree capture).
  ...RIKISHI_FIELDS.flatMap((f) => [
    { prefix: `east.${f}`, capture: "subtree" as const },
    { prefix: `west.${f}`, capture: "subtree" as const },
  ]),

  // World — scalar context
  { prefix: "world.year", capture: "subtree" },
  { prefix: "world.playerHeyaId", capture: "subtree" },

  // World — entity lookup closure (single-key .get() access only, verified
  // by grep over the beat modules: mentors, siblings, practice partners,
  // history opponents, leaders, participant heyas, person identities).
  { prefix: "world.rikishi", capture: "keyed", note: "lookup closure: thin division/rank/shikona for standings-scan entries; deep for mentor/sibling/history-opponent reads" },
  { prefix: "world.heyas", capture: "keyed", note: "participant heyas" },
  { prefix: "world.personIdentities", capture: "keyed", note: "persons of participants + mentors" },

  // World — basho context
  { prefix: "world.competition.basho.bashoName", capture: "subtree" },
  { prefix: "world.competition.basho.day", capture: "subtree" },
  { prefix: "world.competition.basho.id", capture: "subtree" },
  { prefix: "world.competition.basho.reenteredOnDay", capture: "subtree" },
  { prefix: "world.competition.basho.standings", capture: "filtered", note: "division-filtered miniature — scans skip other divisions, relative order of division mates preserved" },
  { prefix: "world.competition.basho.boutMetrics", capture: "keyed", note: "participant keys only — metrics[r.id]/winner/loser verified participant-scoped" },
  { prefix: "world.competition.ozekiKadoban", capture: "subtree" },

  // All-time records consulted by record-watch beats (oldest-kachi etc.) —
  // leaf subtrees only, not the whole records archive.
  { prefix: "world.history.records.allTime.oldestMakuuchiKachiKoshi", capture: "subtree" },

  // World — narrative state
  { prefix: "world.narrative.rivalriesState.pairs", capture: "keyed", note: "participants' pair key" },
  { prefix: "world.narrative.culture.heyas", capture: "keyed", note: "participant heya culture readings" },
  { prefix: "world.narrative.events.log", capture: "filtered", note: "miniature of participant-relevant entries (sansho-conditional etc.), relative order preserved — .find() results reproduce exactly" },
];
