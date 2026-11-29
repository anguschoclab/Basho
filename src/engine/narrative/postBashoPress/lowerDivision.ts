import type { Rikishi } from "@/engine/types/rikishi";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { rngFromSeed } from "@/engine/core/rng";
import { emitLine } from "@/engine/narrative/postBashoPress/emit";

/**
 * Lower-division champion press lines: first honor (always), career goal
 * (50% chance), coach gratitude (40% chance).
 */
const BASHO_MONTH: Record<string, number> = {
  hatsu: 1,
  haru: 3,
  natsu: 5,
  nagoya: 7,
  aki: 9,
  kyushu: 11,
};

export function generateLowerDivisionChampionLines(
  champion: Rikishi,
  rng: ReturnType<typeof rngFromSeed>,
  bashoName: string,
  year: number,
  options: {
    division?: string;
    playoffPath?: boolean;
    stablemateDecider?: boolean;
    doubtedEntry?: boolean;
  } = {}
): PbpLine[] {
  const lines: PbpLine[] = [];
  const baseId = `press-ld-champion-${champion.id}-${bashoName}-${year}`;
  const divLabel = options.division ?? champion.division ?? "lower division";
  const tokens = { SHIKONA: champion.shikona, rikishiId: champion.id };

  // First honor — always generate for lower division champions
  emitLine(
    lines,
    BardEngine.resolve(rng, "post_basho_press.lower_division.first_honor", {
      ...tokens,
      DIVISION: divLabel,
    }),
    baseId,
    "first-honor"
  );

  // Career goal — 50% chance
  if (rng.next() < 0.5) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.lower_division.career_goal", tokens),
      baseId,
      "career-goal"
    );
  }

  // Coach gratitude — 40% chance
  if (rng.next() < 0.4) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.lower_division.coach_gratitude", tokens),
      baseId,
      "coach"
    );
  }

  // W AA7 — playoff path: this division's yusho went to kettei-sen.
  if (options.playoffPath) {
    emitLine(
      lines,
      BardEngine.resolve(
        rng,
        options.stablemateDecider
          ? "post_basho_press.lower_division.stablemate_decider"
          : "post_basho_press.lower_division.playoff_path",
        { ...tokens, DIVISION: divLabel }
      ),
      baseId,
      "playoff"
    );
  }

  // W AA7 — injury comeback: kyujo stint or a basho largely missed.
  const hadRecentAbsence = (champion.careerHistory ?? []).some((h) => h.absences >= 5);
  if ((champion.consecutiveKyujo ?? 0) >= 1 || hadRecentAbsence || options.doubtedEntry) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.lower_division.injury_comeback", {
        ...tokens,
        DIVISION: divLabel,
      }),
      baseId,
      "comeback"
    );
  }

  // W AA7 — prior title arc: an earlier yusho in a different division.
  const priorTitle = (champion.careerHistory ?? []).find(
    (h) => h.isYusho && h.division !== divLabel
  );
  if (priorTitle) {
    const months =
      (year - priorTitle.year) * 12 +
      ((BASHO_MONTH[bashoName] ?? 0) - (BASHO_MONTH[priorTitle.bashoName] ?? 0));
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.lower_division.prior_title_arc", {
        ...tokens,
        MONTHS: Math.max(1, months),
        DIVISION: priorTitle.division,
      }),
      baseId,
      "prior"
    );
  }

  // W AA7 — debut champion: first recorded basho, with a foreign-debut variant.
  if ((champion.careerHistory?.length ?? 0) <= 1) {
    const path =
      champion.nationality && champion.nationality !== "Japan"
        ? "post_basho_press.lower_division.debut_champion_foreign"
        : "post_basho_press.lower_division.debut_champion";
    if (BardEngine.has(path)) {
      emitLine(
        lines,
        BardEngine.resolve(rng, path, {
          ...tokens,
          ORIGIN: champion.nationality ?? "",
          DIVISION: divLabel,
        }),
        baseId,
        "debut"
      );
    }
  }

  // W AA7 — self-critical seeded variant.
  const persona = champion.pressPersona ?? "neutral";
  if ((persona === "stoic" || persona === "firebrand") && rng.next() < 0.6) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.lower_division.self_critical", tokens),
      baseId,
      "selfcrit"
    );
  }

  return lines;
}
