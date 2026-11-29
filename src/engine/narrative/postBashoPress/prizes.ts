import type { Rikishi } from "@/engine/types/rikishi";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { rngFromSeed } from "@/engine/core/rng";
import { emitLine } from "@/engine/narrative/postBashoPress/emit";

/**
 * Special prize winner lines: veteran emotional, fought-the-match,
 * rival frustration, fighting-name vindication, cohort pride.
 */
export function generatePrizeWinnerLines(
  winner: Rikishi,
  rng: ReturnType<typeof rngFromSeed>,
  bashoName: string,
  year: number
): PbpLine[] {
  const lines: PbpLine[] = [];
  const baseId = `press-prize-${winner.id}-${bashoName}-${year}`;
  const tokens = { SHIKONA: winner.shikona, rikishiId: winner.id };

  // Veteran emotional — for older rikishi (30+ years old)
  const age = (winner.birthYear ?? 1995) <= year - 30;
  if (age) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.prize_winner.veteran_emotional", tokens),
      baseId,
      "veteran"
    );
  }

  // Fought match not situation — always generate
  emitLine(
    lines,
    BardEngine.resolve(rng, "post_basho_press.prize_winner.fought_match_not_situation", tokens),
    baseId,
    "fought"
  );

  // Rival frustration — 25% chance
  if (rng.next() < 0.25) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.prize_winner.rival_frustration", tokens),
      baseId,
      "rival"
    );
  }

  // Fighting name vindication — if shikona was conferred early (before sekitori)
  if (winner.shikonaConferredEarly) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.prize_winner.fighting_name_vindication", tokens),
      baseId,
      "fighting-name"
    );
  }

  // Cohort pride — if recruitmentCohortId is set
  if (winner.recruitmentCohortId) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.prize_winner.cohort_pride", tokens),
      baseId,
      "cohort"
    );
  }

  // W AA — repeat honor: "his second Kanto-sho" — the career counters were
  // already incremented by awardSansho, so a counter ≥2 marks a repeat.
  const sp = winner.stats?.achievements?.specialPrizes;
  if (sp) {
    const counts: [number, string][] = [
      [sp.shukunSho ?? 0, "Shukun-sho"],
      [sp.kantoSho ?? 0, "Kanto-sho"],
      [sp.ginoSho ?? 0, "Gino-sho"],
    ];
    const repeat = counts.find(([n]) => n >= 2);
    if (repeat) {
      emitLine(
        lines,
        BardEngine.resolve(rng, "post_basho_press.prize_winner.repeat_honor", {
          ...tokens,
          PRIZE_NAME: repeat[1],
          ORDINAL: repeat[0].toString(),
          ORDINAL_WORD: ordinalWord(repeat[0]),
        }),
        baseId,
        "repeat"
      );
    }
  }

  return lines;
}

const PRESS_ORDINAL_WORDS = [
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

function ordinalWord(n: number): string {
  return PRESS_ORDINAL_WORDS[n - 1] ?? `${n}th`;
}

/**
 * Yokozuna bid commentary for a strong Ozeki: continuation statement and
 * (at 13+ wins) score-threshold rhetoric.
 */
export function generateYokozunaBidLines(
  rikishi: Rikishi,
  rng: ReturnType<typeof rngFromSeed>,
  bashoName: string,
  year: number,
  wins: number
): PbpLine[] {
  const lines: PbpLine[] = [];
  const baseId = `press-ydc-bid-${rikishi.id}-${bashoName}-${year}`;
  const tokens = { SHIKONA: rikishi.shikona, rikishiId: rikishi.id };

  // Continuation statement
  emitLine(
    lines,
    BardEngine.resolve(rng, "post_basho_press.ydc_bid.continuation", tokens),
    baseId,
    "continuation"
  );

  // Score threshold — if 13+ wins
  if (wins >= 13) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.ydc_bid.score_threshold", tokens),
      baseId,
      "score"
    );
  }

  return lines;
}

/**
 * Ozeki stake claim for a strong sekiwake/komusubi.
 */
export function generateOzekiStakeLines(
  rikishi: Rikishi,
  rng: ReturnType<typeof rngFromSeed>,
  bashoName: string,
  year: number
): PbpLine[] {
  const lines: PbpLine[] = [];
  const baseId = `press-ozeki-stake-${rikishi.id}-${bashoName}-${year}`;

  emitLine(
    lines,
    BardEngine.resolve(rng, "post_basho_press.ozeki_stake", {
      SHIKONA: rikishi.shikona,
      rikishiId: rikishi.id,
    }),
    baseId,
    "stake"
  );

  return lines;
}
