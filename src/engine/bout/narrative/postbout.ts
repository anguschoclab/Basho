/**
 * bout/narrative/postbout.ts — extracted beats from generateBoutNarrative.
 * Code moved verbatim; dependencies arrive via the shared PbpPipeline.
 */
import type { PbpPipeline } from "@/engine/bout/narrative/pipeline";
import {
  CAREER_BOUT_MILESTONES,
  CAREER_WIN_MILESTONES,
} from "@/constants/engine/generation";
import {
  KACHI_DROUGHT_MIN_BASHO,
  OLDEST_KACHI_KOSHI_MIN_AGE,
} from "@/constants/engine/narrative";
import { isKachiKoshi, isMakeKoshi, kachiKoshiThreshold } from "@/engine/banzuke/banzukeHelpers";
import { countKachiKoshiDrought } from "@/engine/bout/narrative/helpers";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { BoutTactic } from "@/engine/types/combat";

const TACTIC_LABELS: Record<BoutTactic, string> = {
  STANDARD: "standard approach",
  YOTSU_BELT: "belt game",
  OSHI_THRUST: "thrusting attack",
  HENKA: "sidestep gambit",
  DEFENSIVE_PULL: "pull-and-counter plan",
  ALL_OUT: "all-out assault",
  NEKODAMASHI: "nekodamashi feint",
};

function beatPostBoutTacticVerdict(p: PbpPipeline): void {
  const { result, east, west, world, push, postBoutRng } = p;
  if (!result.tactics || !world.playerHeyaId) return;
  const side =
    east.heyaId === world.playerHeyaId
      ? "east"
      : west.heyaId === world.playerHeyaId
        ? "west"
        : undefined;
  if (!side) return;
  const tactic = result.tactics[side];
  if (!tactic || tactic === "STANDARD") return;
  const won = result.winner === side;
  const label = TACTIC_LABELS[tactic];
  push(
    BardEngine.resolve(
      postBoutRng,
      won ? "post_bout.tactic_verdict.success" : "post_bout.tactic_verdict.failure",
      { LABEL: label }
    ).text,
    "post_bout",
    []
  );
}

function beatPostBoutReaction(p: PbpPipeline): void {
  const { loserRikishi, postBoutRng, push, result, winnerRikishi } = p;
  // 12. Post-bout reaction
  push(
    BardEngine.resolve(postBoutRng, "post_bout.reaction", {
      WINNER: winnerRikishi.shikona,
      LOSER: loserRikishi.shikona,
      KIMARITE: result.kimariteName ?? result.kimarite,
      winnerId: winnerRikishi.id,
      loserId: loserRikishi.id,
    }).text,
    "post_bout",
    result.upset ? ["upset"] : []
  );
}

function beatPostBoutRecords(p: PbpPipeline): void {
  const {
    loserLosses,
    loserRikishi,
    loserWins,
    postBoutRng,
    push,
    winnerLosses,
    winnerRikishi,
    winnerWins,
  } = p;
  // 12b. Post-bout records update

  push(
    BardEngine.resolve(postBoutRng, "post_bout.records.winner_improves", {
      WINNER: winnerRikishi.shikona,
      WINNER_WINS: (winnerWins + 1).toString(),
      WINNER_LOSSES: winnerLosses.toString(),
      winnerId: winnerRikishi.id,
    }).text,
    "post_bout",
    []
  );
  push(
    BardEngine.resolve(postBoutRng, "post_bout.records.loser_falls", {
      LOSER: loserRikishi.shikona,
      LOSER_WINS: loserWins.toString(),
      LOSER_LOSSES: (loserLosses + 1).toString(),
      loserId: loserRikishi.id,
    }).text,
    "post_bout",
    []
  );
}

function beatBothEven(p: PbpPipeline): void {
  const {
    day,
    loserLosses,
    loserRikishi,
    loserWins,
    postBoutRng,
    push,
    winnerLosses,
    winnerRikishi,
    winnerWins,
  } = p;
  // 12c. Both even after this bout
  if (winnerWins + 1 === loserWins && winnerLosses === loserLosses + 1) {
    push(
      BardEngine.resolve(postBoutRng, "post_bout.records.both_even", {
        WINNER: winnerRikishi.shikona,
        LOSER: loserRikishi.shikona,
        WINNER_WINS: (winnerWins + 1).toString(),
        WINNER_LOSSES: winnerLosses.toString(),
        DAY: day.toString(),
        winnerId: winnerRikishi.id,
        loserId: loserRikishi.id,
      }).text,
      "post_bout",
      []
    );
  }
}

function beatPostBoutCareerImpact(p: PbpPipeline): void {
  const { bashoInfo, day, postBoutRng, push, winnerRikishi } = p;
  // 13. Post-bout career impact (milestone reached with this win)
  for (const milestone of CAREER_WIN_MILESTONES) {
    if ((winnerRikishi.careerWins ?? 0) + 1 === milestone) {
      // Check if it's also the winner's birthday for a combo line
      const isBirthday =
        bashoInfo &&
        winnerRikishi.birthMonth &&
        winnerRikishi.birthDay &&
        winnerRikishi.birthMonth === bashoInfo.month &&
        winnerRikishi.birthDay === day;
      if (isBirthday) {
        push(
          BardEngine.resolve(postBoutRng, "post_bout.birthday_milestone", {
            SHIKONA: winnerRikishi.shikona,
            MILESTONE: milestone.toString(),
            rikishiId: winnerRikishi.id,
          }).text,
          "post_bout",
          ["milestone", "birthday"]
        );
      } else {
        push(
          BardEngine.resolve(postBoutRng, "post_bout.career_milestone", {
            SHIKONA: winnerRikishi.shikona,
            MILESTONE: milestone.toString(),
            rikishiId: winnerRikishi.id,
          }).text,
          "post_bout",
          ["milestone"]
        );
      }
      break;
    }
  }
}

function beatPostBoutBoutMilestone(p: PbpPipeline): void {
  const { postBoutRng, push, winnerRikishi } = p;
  // 13b. Post-bout career bout count milestone (Gap 1)
  {
    const winnerCareerBouts = (winnerRikishi.careerWins ?? 0) + (winnerRikishi.careerLosses ?? 0);
    for (const milestone of CAREER_BOUT_MILESTONES) {
      if (winnerCareerBouts + 1 === milestone) {
        push(
          BardEngine.resolve(postBoutRng, "post_bout.career_bout_milestone", {
            SHIKONA: winnerRikishi.shikona,
            MILESTONE: milestone.toString(),
            rikishiId: winnerRikishi.id,
          }).text,
          "post_bout",
          ["milestone"]
        );
        break;
      }
    }
  }
}

function beatOldestKachiRecord(p: PbpPipeline): void {
  const { eastAge, postBoutRng, push, result, westAge, winnerRikishi, world } = p;
  if (winnerRikishi.division !== "makuuchi") return;
  const winnerAge = result.winner === "east" ? eastAge : westAge;
  if (winnerAge < OLDEST_KACHI_KOSHI_MIN_AGE) return;
  const prevBest = world.history.records?.allTime?.oldestMakuuchiKachiKoshi?.[0];
  if (prevBest && winnerAge <= prevBest.value) return;

  if (prevBest && prevBest.rikishiId !== winnerRikishi.id) {
    push(
      BardEngine.resolve(postBoutRng, "post_bout.oldest_kachi_record", {
        SHIKONA: winnerRikishi.shikona,
        AGE: winnerAge.toString(),
        PREV_HOLDER: prevBest.shikona,
        rikishiId: winnerRikishi.id,
      }).text,
      "post_bout",
      ["milestone", "veteran", "oldest_kachi_record"]
    );
  } else {
    push(
      BardEngine.resolve(postBoutRng, "post_bout.oldest_kachi_milestone", {
        SHIKONA: winnerRikishi.shikona,
        AGE: winnerAge.toString(),
        rikishiId: winnerRikishi.id,
      }).text,
      "post_bout",
      ["milestone", "veteran", "oldest_kachi_record"]
    );
  }
}

function beatKachiDroughtBroken(p: PbpPipeline): void {
  const { postBoutRng, push, winnerRikishi } = p;
  const drought = countKachiKoshiDrought(winnerRikishi.careerHistory);
  if (drought < KACHI_DROUGHT_MIN_BASHO) return;
  push(
    BardEngine.resolve(postBoutRng, "post_bout.kachi_drought_broken", {
      SHIKONA: winnerRikishi.shikona,
      COUNT: (drought + 1).toString(),
      rikishiId: winnerRikishi.id,
    }).text,
    "post_bout",
    ["kachi_koshi", "kachi_drought"]
  );
}

function beatPostBoutKachi(p: PbpPipeline): void {
  const {
    bashoInfo,
    day,
    loserLosses,
    loserRikishi,
    postBoutRng,
    push,
    winnerRikishi,
    winnerWins,
  } = p;
  // 14. Post-bout kachi-koshi / make-koshi confirmation
  if (isKachiKoshi(winnerWins + 1, winnerRikishi.currentBashoLosses ?? 0, winnerRikishi.rank)) {
    push(
      BardEngine.resolve(postBoutRng, "post_bout.kachi_koshi", {
        SHIKONA: winnerRikishi.shikona,
        WINS: (winnerWins + 1).toString(),
        rikishiId: winnerRikishi.id,
      }).text,
      "post_bout",
      ["kachi_koshi"]
    );

    if (winnerWins + 1 === kachiKoshiThreshold(winnerRikishi.rank)) {
      beatOldestKachiRecord(p);
      beatKachiDroughtBroken(p);
    }

    // 14b. Consecutive kachi-koshi storyline
    const kachiStreak = winnerRikishi.consecutiveKachiKoshi ?? 0;
    if (kachiStreak >= 3) {
      const ordinals = [
        "",
        "first",
        "second",
        "third",
        "fourth",
        "fifth",
        "sixth",
        "seventh",
        "eighth",
        "ninth",
        "tenth",
      ];
      const ordinal = kachiStreak < ordinals.length ? ordinals[kachiStreak] : `${kachiStreak}th`;
      push(
        BardEngine.resolve(postBoutRng, "post_bout.storylines.consecutive_kachi", {
          SHIKONA: winnerRikishi.shikona,
          STREAK: kachiStreak.toString(),
          ORDINAL: ordinal,
          rikishiId: winnerRikishi.id,
        }).text,
        "post_bout",
        ["consecutive_kachi"]
      );
    }

    // 14c. Birthday kachi-koshi — winner gets kachi-koshi on their birthday
    if (bashoInfo && winnerRikishi.birthMonth && winnerRikishi.birthDay) {
      if (winnerRikishi.birthMonth === bashoInfo.month && winnerRikishi.birthDay === day) {
        push(
          BardEngine.resolve(postBoutRng, "post_bout.birthday_kachi", {
            SHIKONA: winnerRikishi.shikona,
            rikishiId: winnerRikishi.id,
          }).text,
          "post_bout",
          ["birthday", "kachi_koshi"]
        );
      }
    }
  }
  if (isMakeKoshi(loserRikishi.currentBashoWins ?? 0, loserLosses + 1, loserRikishi.rank)) {
    push(
      BardEngine.resolve(postBoutRng, "post_bout.make_koshi", {
        SHIKONA: loserRikishi.shikona,
        LOSSES: (loserLosses + 1).toString(),
        rikishiId: loserRikishi.id,
      }).text,
      "post_bout",
      ["make_koshi"]
    );
  }
}

export function narratePostBout(p: PbpPipeline): void {
  beatPostBoutTacticVerdict(p);
  beatPostBoutReaction(p);
  beatPostBoutRecords(p);
  beatBothEven(p);
  beatPostBoutCareerImpact(p);
  beatPostBoutBoutMilestone(p);
  beatPostBoutKachi(p);
}






















/** W P — kimarite whose replay is narrated as an overcommit/overlean finish. */



































