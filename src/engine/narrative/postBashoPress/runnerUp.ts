import type { Rikishi } from "@/engine/types/rikishi";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { rngFromSeed } from "@/engine/core/rng";
import { emitLine } from "@/engine/narrative/postBashoPress/emit";

/**
 * W AA — jun-yūshō (runner-up) press lines: playoff reflection, the
 * "still a long way to go" humility line, and sanshō-as-consolation when
 * the runner-up also took a special prize.
 */
export function generateRunnerUpLines(
  runnerUp: Rikishi,
  rng: ReturnType<typeof rngFromSeed>,
  bashoName: string,
  year: number,
  extras: { wonPlayoffShikona?: string; prizeName?: string } = {}
): PbpLine[] {
  const lines: PbpLine[] = [];
  const baseId = `press-runnerup-${runnerUp.id}-${bashoName}-${year}`;
  const tokens = {
    SHIKONA: runnerUp.shikona,
    CHAMPION: extras.wonPlayoffShikona ?? "the champion",
    rikishiId: runnerUp.id,
  };

  // Playoff reflection — only when the title was decided kettei-sen.
  if (extras.wonPlayoffShikona) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.runner_up.playoff_loss", tokens),
      baseId,
      "playoff"
    );
  }

  // The runner-up's humility — always.
  emitLine(
    lines,
    BardEngine.resolve(rng, "post_basho_press.runner_up.long_way", tokens),
    baseId,
    "longway"
  );

  // Sanshō consolation — when the runner-up also leaves with a prize.
  if (extras.prizeName) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.runner_up.prize_consolation", {
        ...tokens,
        PRIZE_NAME: extras.prizeName,
      }),
      baseId,
      "consolation"
    );
  }

  return lines;
}
