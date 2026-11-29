import type { Rikishi } from "@/engine/types/rikishi";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { rngFromSeed } from "@/engine/core/rng";
import { emitLine } from "@/engine/narrative/postBashoPress/emit";

/**
 * Champion press conference lines: persona opener, walking wounded,
 * perseverance, growth, diary, superstition, clinic visit, title parade,
 * weight journey, master intervention, early struggle, career highlight.
 */
export function generateChampionLines(
  champion: Rikishi,
  rng: ReturnType<typeof rngFromSeed>,
  bashoName: string,
  year: number,
  extras: {
    wonViaPlayoff?: boolean;
    venueFirstTitle?: boolean;
    doubtedEntry?: boolean;
  } = {}
): PbpLine[] {
  const lines: PbpLine[] = [];
  const baseId = `press-champion-${champion.id}-${bashoName}-${year}`;
  const tokens = { SHIKONA: champion.shikona, rikishiId: champion.id };

  // W AA — kettei-sen win: the playoff itself is the first question.
  if (extras.wonViaPlayoff) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.playoff_win", tokens),
      baseId,
      "playoff"
    );
  }

  // Persona-driven opening statement
  const persona = champion.pressPersona ?? "neutral";
  const personaPath = `post_basho_press.champion.persona_${persona}`;
  if (BardEngine.has(personaPath)) {
    emitLine(lines, BardEngine.resolve(rng, personaPath, tokens), baseId, "persona");
  }

  // Walking wounded — if champion was injured during the basho
  if (champion.injured) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.walking_wounded", tokens),
      baseId,
      "ww"
    );
  }

  // Persevered — always generate for champion
  emitLine(
    lines,
    BardEngine.resolve(rng, "post_basho_press.champion.persevered", tokens),
    baseId,
    "persevered"
  );

  // Growth — for younger champions (debut count <= 10)
  let makuuchiCount = 0;
  if (champion.careerHistory) {
    for (const h of champion.careerHistory) {
      if (h.division === "makuuchi") makuuchiCount++;
    }
  }
  if (makuuchiCount <= 10) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.growth", tokens),
      baseId,
      "growth"
    );
  }

  // Diary — 30% chance
  if (rng.next() < 0.3) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.diary", tokens),
      baseId,
      "diary"
    );
  }

  // Superstition — 20% chance
  if (rng.next() < 0.2) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.superstition", tokens),
      baseId,
      "superstition"
    );
  }

  // Clinic visit — if injured
  if (champion.injured) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.clinic_visit", tokens),
      baseId,
      "clinic"
    );
  }

  // Title parade — always generate
  emitLine(
    lines,
    BardEngine.resolve(rng, "post_basho_press.champion.title_parade", tokens),
    baseId,
    "parade"
  );

  // Weight journey — if champion has significant weight gain progress
  if (champion.weightJourney && champion.weightJourney.progressKg >= 15) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.weight_journey", tokens),
      baseId,
      "weight-journey"
    );
  }

  // Master intervention — if oyakata intervened during this basho
  if (champion.interventionUsedThisBasho) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.master_intervention", tokens),
      baseId,
      "intervention"
    );
  }

  // Early struggle — for champions with 5+ basho before first yusho
  const totalBashoCount = champion.careerHistory?.length ?? 0;
  let yushoCount = 0;
  if (champion.careerHistory) {
    for (const h of champion.careerHistory) {
      if (h.isYusho) yushoCount++;
    }
  }
  if (totalBashoCount >= 5 && yushoCount <= 1) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.early_struggle", tokens),
      baseId,
      "struggle"
    );
  }

  // W AA6 — venue-first title: first yusho at this basho venue.
  if (extras.venueFirstTitle) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.venue_first_title", {
        ...tokens,
        BASHO: bashoName,
      }),
      baseId,
      "venue"
    );
  }

  // W AA6 — Emperor's Cup presentation.
  emitLine(
    lines,
    BardEngine.resolve(rng, "post_basho_press.champion.cup_presentation", tokens),
    baseId,
    "cup"
  );

  // W AA6 — next year's goals.
  const wins = champion.currentBashoWins ?? 0;
  emitLine(
    lines,
    BardEngine.resolve(rng, "post_basho_press.champion.next_year_goals", {
      ...tokens,
      TARGET: Math.min(15, wins + 1),
    }),
    baseId,
    "goals"
  );

  // W AA6 — strict self-assessment for hard personas.
  if (persona === "stoic" || persona === "firebrand") {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.strict_self", tokens),
      baseId,
      "strict"
    );
  }

  // W AA6 — doubted entry: kyujo-advised but entered and won it all.
  if (extras.doubtedEntry) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.doubted_entry", tokens),
      baseId,
      "doubted"
    );
  }

  // W AA6 — sibling thanks.
  if (champion.siblingIds && champion.siblingIds.length > 0) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.sibling_thanks", tokens),
      baseId,
      "sibling"
    );
  }

  // W AA6 — form assessment: yokozuna-grade fighting spirit score.
  if ((champion.kihakuIsenScore ?? 0) >= 75) {
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.form_assessment", tokens),
      baseId,
      "form"
    );
  }

  // Career highlight reflection — if champion has recorded career highlights
  if (champion.careerHighlights && champion.careerHighlights.length > 0) {
    const highlight = champion.careerHighlights[champion.careerHighlights.length - 1];
    emitLine(
      lines,
      BardEngine.resolve(rng, "post_basho_press.champion.career_highlight_reflection", {
        SHIKONA: champion.shikona,
        OPPONENT: highlight.opponent ?? "his rival",
        rikishiId: champion.id,
      }),
      baseId,
      "highlight"
    );
  }

  return lines;
}
