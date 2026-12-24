/**
 * bout/narrative/interview.ts — post-bout personality interview beat.
 * Code moved verbatim from generateBoutNarrative; split at natural seams:
 * topic selection, the per-question loop, and follow-up questions.
 */
import { primitiveText } from "@/engine/utils/formatters";
import type { PbpPipeline } from "@/engine/bout/narrative/pipeline";
import {
  countMakuuchiTournaments,
  findDivisionLeadingSibling,
  hasSanyakuToSubJuryoFall,
} from "@/engine/bout/narrative/helpers";
import { getLeaderWins } from "@/engine/bout/boutContention";
import {
  CAREER_WIN_MILESTONES,
  ENERGY_SOURCE_INTERVIEW_CHANCE,
  FIRST_WIN_MENTION_MIN_DAY,
  INTERVIEW_CHANCE,
  MEDIA_SAVVY_POLISHED_THRESHOLD,
  STRESS_TERSE_THRESHOLD,
  TRAIT_MODIFIER_CHANCE,
} from "@/constants/engine/generation";
import {
  CLOSING_DAYS_MIN,
  DEBUT_KACHI_MAX_DAY,
  EARLIEST_KACHI_LOWER_MAX_DAY,
  EARLIEST_KACHI_SEKITORI_MAX_DAY,
  NARRATIVE_MEDIA_SAVVY_CHANCE,
  NARRATIVE_STRESS_TERSE_CHANCE,
  OLDEST_KACHI_KOSHI_MIN_AGE,
  WIN_STREAK_INTERVIEW_MIN,
} from "@/constants/engine/narrative";
import { CONTENTION_WINDOW, FINAL_DAY } from "@/constants/engine/physics";
import { isKachiKoshi, isMakeKoshi, kachiKoshiThreshold } from "@/engine/banzuke/banzukeHelpers";
import { isSanyakuRank, DIVISION_NAMES } from "@/constants/engine/rankDisplay";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngFromSeed, type SeededRNG } from "@/engine/core/rng";
import { recentCulturalReadingForRikishi } from "@/engine/uranai/narrativeReadings";
import type { CulturalReading } from "@/engine/types/uranai";
import { assessAishoCompatibility } from "@/engine/uranai/compatibility";

interface InterviewSetup {
  questionType: string;
  numQuestions: number;
  /** Named sanshō prize a needs_win holder cashed today (AA17 sansho_at_stake). */
  prize?: string;
  /** Recent consultation/ritual outcome the press can ask about. */
  reading?: CulturalReading;
  /** Folklore-only mentor compatibility texture for press questions. */
  mentorName?: string;
  mentorAishoBand?: string;
}

const CAREER_PHASE_MAP: Record<string, string> = {
  "pre-peak": "career_pre_peak",
  peak: "career_peak",
  "early-decline": "career_early_decline",
  "late-decline": "career_late_decline",
  twilight: "career_twilight",
};

/** Ranks whose defeat by a rank-and-filer counts as a giant-killing. */
const GIANT_RANKS = new Set(["yokozuna", "ozeki", "sekiwake", "komusubi"]);

/**
 * The record-based question chain for non-marquee results — streaks,
 * kachi/make-koshi, milestones, debuts, upsets, closing-days pressure.
 */
function selectStandardQuestionType(p: PbpPipeline, winnerAge: number): string {
  const { day, loserRikishi, result, seed, winnerRikishi, winnerWins, world } = p;
  const makuuchiTournaments = countMakuuchiTournaments(winnerRikishi.careerHistory);
  const hitMilestone = CAREER_WIN_MILESTONES.includes((winnerRikishi.careerWins ?? 0) + 1);
  const loserLossesAfter = (loserRikishi.currentBashoLosses ?? 0) + 1;
  const loserWinsAfter = loserRikishi.currentBashoWins ?? 0;
  // W N — "you've now defeated two consecutive Yokozuna": back-to-back
  // sanyaku scalps is the press's first question (metrics are pre-bout, so
  // this win makes it prior+1).
  const sanyakuStreak =
    (world?.competition.basho?.boutMetrics?.[winnerRikishi.id]?.sanyakuWinStreak ?? 0) +
    (isSanyakuRank(loserRikishi.rank ?? "") ? 1 : 0);
  if (sanyakuStreak >= 2 && BardEngine.has("interview.questions.sanyaku_streak")) {
    return "sanyaku_streak";
  }
  if (
    // W AA — "where does the energy come from?" for veteran winners.
    winnerAge >= OLDEST_KACHI_KOSHI_MIN_AGE &&
    rngFromSeed(seed, "pbp", "interview-type-extra").next() < ENERGY_SOURCE_INTERVIEW_CHANCE &&
    BardEngine.has("interview.questions.energy_source")
  ) {
    return "energy_source";
  }
  if (
    // W Z — "your little brother is at the top of the leaderboard in
    // Juryo too": the specific sibling-lead question outranks the
    // generic closing-days one.
    world.competition.basho &&
    getLeaderWins(world.competition.basho, world, winnerRikishi.division) - (winnerWins + 1) <=
      CONTENTION_WINDOW &&
    findDivisionLeadingSibling(world, winnerRikishi) &&
    BardEngine.has("interview.questions.sibling_lead")
  ) {
    return "sibling_lead";
  }
  if (
    // W P — "only N days left": the leader/chaser question late in the basho.
    day >= CLOSING_DAYS_MIN &&
    world.competition.basho &&
    getLeaderWins(world.competition.basho, world, winnerRikishi.division) - (winnerWins + 1) <=
      CONTENTION_WINDOW &&
    BardEngine.has("interview.questions.closing_days")
  ) {
    return "closing_days";
  }
  if (
    // W P — "you've won N consecutive bouts — how do you evaluate?"
    (winnerRikishi.currentWinStreak ?? 0) + 1 >= WIN_STREAK_INTERVIEW_MIN &&
    BardEngine.has("interview.questions.win_streak")
  ) {
    return "win_streak";
  }
  if (isKachiKoshi(winnerWins + 1, winnerRikishi.currentBashoLosses ?? 0, winnerRikishi.rank)) {
    return selectKachiKoshiType(p, makuuchiTournaments);
  }
  if (hitMilestone) return "milestone";
  if (isMakeKoshi(loserWinsAfter, loserLossesAfter, loserRikishi.rank)) return "make_koshi";
  if (winnerWins === 0 && day >= FIRST_WIN_MENTION_MIN_DAY) return "first_win";
  if (
    makuuchiTournaments <= 1 &&
    winnerRikishi.rank !== "yokozuna" &&
    winnerRikishi.rank !== "ozeki"
  ) {
    return "debut_win";
  }
  if (result.upset) return "upset";
  if (
    // W AA — senshuraku momentum: a winner finishing 8-7 or better gets the
    // "how does it feel to end like this?" question ahead of generic asks.
    day === FINAL_DAY &&
    winnerWins + 1 >= 7 &&
    BardEngine.has("interview.questions.final_day_momentum")
  ) {
    return "final_day_momentum";
  }
  if (loserLossesAfter >= 8) {
    // Loser confirmed make-koshi but didn't trigger the specific make_koshi type above
    return "general_loss";
  }
  return "general_win";
}

function selectInterviewType(p: PbpPipeline): InterviewSetup {
  const { ctx, day, loserRikishi, result, winnerLosses, winnerRikishi, winnerWins, world } = p;
  const winnerAge = result.winner === "east" ? p.eastAge : p.westAge;
  const culturalReading = recentCulturalReadingForRikishi(world, winnerRikishi);

  // Determine interview question type — every branch assigns before the
  // cascade overrides below may overwrite.
  let questionType: string;
  // W AA — a playoff win is THE story: kettei-sen tops the marquee chain.
  let marquee = false;
  if (result.isPlayoff) {
    questionType = "title_playoff";
    marquee = true;
  } else if (result.isKinboshi) {
    // Marquee results outrank the record-based questions. A kinboshi over a
    // yokozuna is the headline even when the bout ended in hansoku — the gold
    // star is what the press asks about first.
    questionType = "kinboshi";
    marquee = true;
  } else if (result.foulReview?.confirmed) {
    questionType = "hansoku";
    marquee = true;
  } else if (
    result.upset &&
    GIANT_RANKS.has(loserRikishi.rank) &&
    !GIANT_RANKS.has(winnerRikishi.rank)
  ) {
    questionType = "giant_killer";
    marquee = true;
  } else {
    questionType = selectStandardQuestionType(p, winnerAge);

    // 7-7 pressure question: winner was at 7-7 before this bout
    if (
      winnerWins === 7 &&
      winnerLosses === 7 &&
      BardEngine.has("interview.questions.seven_seven")
    ) {
      questionType = "seven_seven";
    }
    // Weight journey question: winner has active weight journey with significant progress
    if (
      winnerRikishi.weightJourney &&
      winnerRikishi.weightJourney.progressKg >= 10 &&
      !winnerRikishi.weightJourney.stalled &&
      BardEngine.has("interview.questions.weight_journey")
    ) {
      questionType = "weight_journey";
    }
    // Career highlight question: winner has career highlights recorded
    if (
      winnerRikishi.careerHighlights &&
      winnerRikishi.careerHighlights.length > 0 &&
      BardEngine.has("interview.questions.career_highlight")
    ) {
      questionType = "career_highlight";
    }
    // Fighting name meaning question: winner has shikona conferred early
    if (
      winnerRikishi.shikonaConferredEarly &&
      BardEngine.has("interview.questions.fighting_name_meaning")
    ) {
      questionType = "fighting_name_meaning";
    }
    // A paid cultural consultation/ritual is a deliberate player/NPC action,
    // so the press may notice it — but only when nothing more newsworthy
    // (kachi-koshi, milestones, streaks, weight journey, etc.) is available.
    if (
      culturalReading &&
      (questionType === "general_win" || questionType === "debut_win") &&
      BardEngine.has("interview.questions.uranai_reading")
    ) {
      questionType = "uranai_reading";
    } else if (questionType === "general_win" || questionType === "debut_win") {
      const mentor = winnerRikishi.mentorId ? world.rikishi.get(winnerRikishi.mentorId) : undefined;
      const winnerPerson = winnerRikishi.personId
        ? world.personIdentities?.get(winnerRikishi.personId)
        : undefined;
      const mentorPerson = mentor?.personId
        ? world.personIdentities?.get(mentor.personId)
        : undefined;
      if (
        mentor &&
        winnerPerson &&
        mentorPerson &&
        BardEngine.has("interview.questions.mentor_aisho")
      ) {
        const compatibility = assessAishoCompatibility(winnerPerson, mentorPerson, {
          includeBloodTypeFolklore: false,
        });
        if (compatibility.band === "harmonious" || compatibility.band === "volatile") {
          questionType = "mentor_aisho";
        }
      }
    }
  }

  // W AA — "did you know the prize was at stake?": the winner held today's
  // needs_win committee conditional and cashed it. Outranks every
  // record-based pick but never the marquee headline (kinboshi, playoff…).
  let prize: string | undefined;
  if (!marquee && BardEngine.has("interview.questions.sansho_at_stake")) {
    const ev = (p.dayContext.sanshoConditionalByRikishi.get(winnerRikishi.id) ?? []).find(
      (e) => e.data?.condition === "needs_win" && e.day === day // perf-hotspots: ignore — per-rikishi list is ≤ few entries
    );
    if (ev) {
      questionType = "sansho_at_stake";
      prize = primitiveText(ev.data?.prize, "a prize");
    }
  }

  // Career phase question (6.1): use declinePhase for phase-specific question
  const numQuestions = ctx.voiceStyle === "dramatic" ? 4 : 3;

  return { questionType, numQuestions, prize, reading: culturalReading };
}

/**
 * Pick the specific kachi-koshi interview variant — oldest-ever, road-back,
 * debut, earliest — falling back to the generic kachi_koshi question.
 * Extracted from `selectInterviewType` to keep that cascade under the
 * function-length budget.
 */
function selectKachiKoshiType(p: PbpPipeline, makuuchiTournaments: number): string {
  const { day, result, winnerRikishi, winnerWins, world } = p;
  const winnerAge = result.winner === "east" ? p.eastAge : p.westAge;
  const prevOldest = world?.history.records?.allTime?.oldestMakuuchiKachiKoshi?.[0];
  const kkThreshold = kachiKoshiThreshold(winnerRikishi.rank);
  const earliestMaxDay =
    kkThreshold >= 8 ? EARLIEST_KACHI_SEKITORI_MAX_DAY : EARLIEST_KACHI_LOWER_MAX_DAY;
  if (
    winnerRikishi.division === "makuuchi" &&
    winnerWins + 1 === kkThreshold &&
    winnerAge >= OLDEST_KACHI_KOSHI_MIN_AGE &&
    (!prevOldest || winnerAge > prevOldest.value) &&
    BardEngine.has("interview.questions.oldest_kachi")
  ) {
    return "oldest_kachi";
  }
  if (
    // W P — "once in sanyaku, dropped all the way down, now back with a
    // winning record": the road-back question outranks generic KK asks.
    hasSanyakuToSubJuryoFall(winnerRikishi.careerHistory) &&
    BardEngine.has("interview.questions.road_back")
  ) {
    return "road_back";
  }
  if (
    makuuchiTournaments <= 1 &&
    day <= DEBUT_KACHI_MAX_DAY &&
    BardEngine.has("interview.questions.debut_kachikoshi")
  ) {
    return "debut_kachikoshi";
  }
  if (winnerWins + 1 === kkThreshold && day <= earliestMaxDay && makuuchiTournaments >= 2) {
    return "earliest_kachi";
  }
  return "kachi_koshi";
}

function runInterviewLoop(p: PbpPipeline, setup: InterviewSetup): void {
  const { day, loserRikishi, push, result, seed, winnerRikishi, winnerWins, world } = p;
  const { questionType, numQuestions } = setup;
  const persona = winnerRikishi.pressPersona ?? "neutral";
  const personaPath = `interview.${persona}`;
  const interviewPath = BardEngine.has(personaPath) ? personaPath : "interview.neutral";
  const questionPath = `interview.questions.${questionType}`;
  const hasQuestionTemplate = BardEngine.has(questionPath);
  // W Z — sibling-lead questions carry the brother's name/division tokens.
  const leadSibling =
    questionType === "sibling_lead" ? findDivisionLeadingSibling(world, winnerRikishi) : undefined;
  const mentor =
    questionType === "mentor_aisho" && winnerRikishi.mentorId
      ? world.rikishi.get(winnerRikishi.mentorId)
      : undefined;
  const winnerPerson =
    questionType === "mentor_aisho" && winnerRikishi.personId
      ? world.personIdentities?.get(winnerRikishi.personId)
      : undefined;
  const mentorPerson = mentor?.personId ? world.personIdentities?.get(mentor.personId) : undefined;
  const mentorAishoBand =
    winnerPerson && mentorPerson
      ? assessAishoCompatibility(winnerPerson, mentorPerson, { includeBloodTypeFolklore: false })
          .band
      : "";

  for (let q = 0; q < numQuestions; q++) {
    const qRng = rngFromSeed(seed, "pbp", `interview-q${q}`);
    // Question
    if (hasQuestionTemplate) {
      push(
        BardEngine.resolve(qRng, questionPath, {
          SHIKONA: winnerRikishi.shikona,
          KIMARITE: result.kimariteName ?? result.kimarite,
          OPPONENT: loserRikishi.shikona,
          OPPONENT_RANK: loserRikishi.rank ?? "",
          MILESTONE: ((winnerRikishi.careerWins ?? 0) + 1).toString(),
          WINS: (winnerWins + 1).toString(),
          DAY: day.toString(),
          AGE: (result.winner === "east" ? p.eastAge : p.westAge).toString(),
          SIBLING: leadSibling?.sibling.shikona ?? "",
          SIBLING_DIVISION:
            (leadSibling ? DIVISION_NAMES[leadSibling.sibling.division] : undefined) ??
            leadSibling?.sibling.division ??
            "",
          SIBLING_WINS: (leadSibling?.wins ?? 0).toString(),
          PRIZE: setup.prize ?? "",
          READING_HEADLINE: setup.reading?.headline ?? "",
          READING_DETAIL: setup.reading?.detail ?? "",
          MENTOR: mentor?.shikona ?? "",
          AISHO_BAND: mentorAishoBand,
          rikishiId: winnerRikishi.id,
        }).text,
        "interview",
        ["interview"]
      );
    }
    // Answer (persona-driven)
    push(
      BardEngine.resolve(qRng, interviewPath, {
        SHIKONA: winnerRikishi.shikona,
        KIMARITE: result.kimariteName ?? result.kimarite,
        OPPONENT: loserRikishi.shikona,
        WINS: (winnerWins + 1).toString(),
        rikishiId: winnerRikishi.id,
      }).text,
      "interview",
      ["interview"]
    );

    // Trait modifier (probabilistic)
    if (winnerRikishi.personalityTraits && winnerRikishi.personalityTraits.length > 0) {
      if (qRng.next() < TRAIT_MODIFIER_CHANCE) {
        const trait =
          winnerRikishi.personalityTraits[qRng.int(0, winnerRikishi.personalityTraits.length - 1)];
        const modifierPath = `interview.modifiers.${trait}`;
        if (BardEngine.has(modifierPath)) {
          push(
            BardEngine.resolve(qRng, modifierPath, {
              SHIKONA: winnerRikishi.shikona,
              OPPONENT: loserRikishi.shikona,
              rikishiId: winnerRikishi.id,
            }).text,
            "interview",
            ["interview"]
          );
        }
      }
    }

    // Behavior stat modifiers — stress makes answers terse, mediaSavvy makes them polished
    // These are handled by selecting shorter/longer variants via RNG biasing
    const stressLevel = winnerRikishi.behavior?.stress ?? 0;
    const mediaSavvyLevel = winnerRikishi.behavior?.mediaSavvy ?? 0;
    if (stressLevel >= STRESS_TERSE_THRESHOLD && qRng.next() < NARRATIVE_STRESS_TERSE_CHANCE) {
      const tersePath = "interview.modifiers.laconic";
      if (BardEngine.has(tersePath)) {
        push(
          BardEngine.resolve(qRng, tersePath, {
            SHIKONA: winnerRikishi.shikona,
            OPPONENT: loserRikishi.shikona,
            rikishiId: winnerRikishi.id,
          }).text,
          "interview",
          ["interview"]
        );
      }
    } else if (
      mediaSavvyLevel >= MEDIA_SAVVY_POLISHED_THRESHOLD &&
      qRng.next() < NARRATIVE_MEDIA_SAVVY_CHANCE
    ) {
      // Media-savvy rikishi add a polished follow-up
      const polishedPath = "interview.modifiers.philosophical";
      if (BardEngine.has(polishedPath)) {
        push(
          BardEngine.resolve(qRng, polishedPath, {
            SHIKONA: winnerRikishi.shikona,
            OPPONENT: loserRikishi.shikona,
            rikishiId: winnerRikishi.id,
          }).text,
          "interview",
          ["interview"]
        );
      }
    }
  }
}

function askCareerPhaseQuestion(p: PbpPipeline): void {
  const { ctx, loserRikishi, push, result, seed, winnerRikishi, winnerWins } = p;
  const careerPhaseQuestion = CAREER_PHASE_MAP[ctx.careerPhase];
  const careerPhaseQuestionPath = `interview.questions.${careerPhaseQuestion}`;
  const hasCareerPhaseQuestion = careerPhaseQuestion
    ? BardEngine.has(careerPhaseQuestionPath)
    : false;
  if (!hasCareerPhaseQuestion) return;
  const persona = winnerRikishi.pressPersona ?? "neutral";
  const personaPath = `interview.${persona}`;
  const interviewPath = BardEngine.has(personaPath) ? personaPath : "interview.neutral";

  const cpRng = rngFromSeed(seed, "pbp", "interview-career-phase");
  push(
    BardEngine.resolve(cpRng, careerPhaseQuestionPath, {
      SHIKONA: winnerRikishi.shikona,
      KIMARITE: result.kimariteName ?? result.kimarite,
      OPPONENT: loserRikishi.shikona,
      WINS: (winnerWins + 1).toString(),
      rikishiId: winnerRikishi.id,
    }).text,
    "interview",
    ["interview", "career_phase"]
  );
  push(
    BardEngine.resolve(cpRng, interviewPath, {
      SHIKONA: winnerRikishi.shikona,
      KIMARITE: result.kimariteName ?? result.kimarite,
      OPPONENT: loserRikishi.shikona,
      WINS: (winnerWins + 1).toString(),
      rikishiId: winnerRikishi.id,
    }).text,
    "interview",
    ["interview", "career_phase"]
  );
}

function askRivalryQuestion(p: PbpPipeline): void {
  const { loserRikishi, pair, push, result, seed, winnerRikishi, winnerWins } = p;
  // Rivalry question (7.2): add a rivalry-specific question when meetings >= 3
  if (!pair || pair.meetings < 3) return;
  const persona = winnerRikishi.pressPersona ?? "neutral";
  const personaPath = `interview.${persona}`;
  const interviewPath = BardEngine.has(personaPath) ? personaPath : "interview.neutral";

  const rvRng = rngFromSeed(seed, "pbp", "interview-rivalry");
  push(
    BardEngine.resolve(rvRng, "interview.questions.rivalry_renewed", {
      SHIKONA: winnerRikishi.shikona,
      OPPONENT: loserRikishi.shikona,
      rikishiId: winnerRikishi.id,
    }).text,
    "interview",
    ["interview", "rivalry"]
  );
  push(
    BardEngine.resolve(rvRng, interviewPath, {
      SHIKONA: winnerRikishi.shikona,
      KIMARITE: result.kimariteName ?? result.kimarite,
      OPPONENT: loserRikishi.shikona,
      WINS: (winnerWins + 1).toString(),
      rikishiId: winnerRikishi.id,
    }).text,
    "interview",
    ["interview", "rivalry"]
  );
}

function beatInterview(p: PbpPipeline): void {
  if (p.result.isDraw) return;
  const { seed } = p;
  // 18. Post-bout interview (personality-driven, multi-question, RNG-gated)
  // W AA — playoff winners are ALWAYS interviewed (kettei-sen is the story
  // of the tournament; the chance gate is bypassed entirely).
  const interviewRng: SeededRNG = rngFromSeed(seed, "pbp", "interview-gate");
  if (!p.result.isPlayoff && interviewRng.next() >= INTERVIEW_CHANCE) return;

  const setup = selectInterviewType(p);
  runInterviewLoop(p, setup);
  askCareerPhaseQuestion(p);
  askRivalryQuestion(p);
}

export function narrateInterview(p: PbpPipeline): void {
  beatInterview(p);
}
