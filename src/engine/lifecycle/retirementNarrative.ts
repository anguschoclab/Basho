import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import type { Rank } from "@/engine/types/banzuke";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngFromSeed } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import type { PressPersona } from "@/engine/types/media";
import {
  determinePostRetirementPath,
  getRetirementNarrative,
} from "@/engine/lifecycle/PostRetirementPath";
import { isYokozunaOrOzekiRank } from "@/constants/engine/rankDisplay";

interface RetirementNarrativeLine {
  text: string;
  section:
    | "ceremony"
    | "career_summary"
    | "legacy"
    | "press_reaction"
    | "oyakata_conversion"
    | "post_retirement_path"
    | "favorite_memory"
    | "memorial"
    | "tribute";
}

/**
 * Generate the multi-section retirement narrative for a departing rikishi.
 *
 * Deterministic: all randomness derives from `rngFromSeed(seed, "retirement",
 * rikishi.id)` — the same seed always produces the same lines. Returns ordered
 * `RetirementNarrativeLine`s (ceremony, career summary, legacy, press persona,
 * oyakata conversion, post-retirement path) for the retirement ceremony UI/log.
 */
export function generateRetirementNarrative(
  rikishi: Rikishi,
  world: WorldState,
  seed: string,
  opts?: { deceased?: boolean; reason?: string }
): RetirementNarrativeLine[] {
  const rng = rngFromSeed(seed, "retirement", rikishi.id);
  const lines: RetirementNarrativeLine[] = [];
  const shikona = rikishi.shikona;
  const heya = world.heyas?.get(rikishi.heyaId);
  const heyaName = heya?.name ?? "his heya";
  const deceased = opts?.deceased === true;
  const youthDropout = opts?.reason === "Left the sport (youth attrition)";

  const careerWins = rikishi.careerWins ?? 0;
  const careerLosses = rikishi.careerLosses ?? 0;
  const bashoCount = rikishi.careerHistory?.length ?? 0;
  const yearsActive = world.year - rikishi.birthYear - 15;
  let yushoCount = 0;
  if (rikishi.careerHistory) {
    for (const h of rikishi.careerHistory) {
      if (h.isYusho) yushoCount++;
    }
  }
  const kinboshiCount = rikishi.economics?.kinboshiCount ?? 0;
  // RANK_HIERARCHY covers every rank (the old 5-name order array left
  // lower-division ranks at indexOf -1, sorting them ABOVE yokozuna).
  const tierOf = (rank: string) => RANK_HIERARCHY[rank as Rank]?.tier ?? 99;
  // careerPeakRank is the lifetime high-water mark — the bounded history
  // only holds the final 6 basho and would miss a peak from years ago.
  const windowBest = rikishi.careerHistory
    ?.map((h) => h.rank)
    .sort((a, b) => tierOf(a) - tierOf(b))[0];
  const highestRank =
    [rikishi.careerPeakRank, windowBest, rikishi.rank]
      .filter((r): r is Rank => r != null)
      .sort((a, b) => tierOf(a) - tierOf(b))[0] ?? rikishi.rank;

  // 1. Ceremony line — youth-dropout walk-aways get their own quieter send-off.
  const ceremonyPath =
    youthDropout && BardEngine.has("events.narrative.retirement_ceremony_youth_dropout")
      ? "events.narrative.retirement_ceremony_youth_dropout"
      : "events.narrative.retirement_ceremony_summary";
  const ceremonyRes = BardEngine.resolve(rng, ceremonyPath, {
    SHIKONA: shikona,
    HEYA: heyaName,
    rikishiId: rikishi.id,
  });
  if (ceremonyRes.text) {
    lines.push({ text: ceremonyRes.text, section: "ceremony" });
  }

  // 2. Career summary
  const careerRes = BardEngine.resolve(rng, "events.narrative.retirement_career_summary", {
    SHIKONA: shikona,
    CAREER_WINS: careerWins.toString(),
    CAREER_LOSSES: careerLosses.toString(),
    BASHO_COUNT: bashoCount.toString(),
    YEARS_ACTIVE: yearsActive.toString(),
    YUSHO_COUNT: yushoCount.toString(),
    KINBOSHI_COUNT: kinboshiCount.toString(),
    rikishiId: rikishi.id,
  });
  if (careerRes.text) {
    lines.push({ text: careerRes.text, section: "career_summary" });
  }

  // 3. Legacy assessment
  const legacyRes = BardEngine.resolve(rng, "events.narrative.retirement_legacy", {
    SHIKONA: shikona,
    HIGHEST_RANK: highestRank,
    rikishiId: rikishi.id,
  });
  if (legacyRes.text) {
    lines.push({ text: legacyRes.text, section: "legacy" });
  }

  emitLegacyVariant(rikishi, rng, lines, { shikona, yearsActive });

  // 4–6. For the deceased: a memorial tribute instead of press reaction,
  // oyakata conversion, and post-retirement path — none apply to the dead.
  if (deceased) {
    emitMemorialLines(world, rikishi, rng, lines, { shikona, heyaName });
  } else {
    // 4. Press reaction (persona-driven)
    const persona: PressPersona = rikishi.pressPersona ?? "neutral";
    const personaPath =
      persona !== "neutral" ? `events.narrative.retirement_press_${persona}` : null;
    if (personaPath && BardEngine.has(personaPath)) {
      const pressRes = BardEngine.resolve(rng, personaPath, {
        SHIKONA: shikona,
        rikishiId: rikishi.id,
      });
      if (pressRes.text) {
        lines.push({ text: pressRes.text, section: "press_reaction" });
      }
    }

    // 5. Oyakata conversion (if eligible: rank yokozuna/ozeki/sekiwake or 200+ career wins, age 28+)
    const age = world.year - rikishi.birthYear;
    const isAccomplished =
      isYokozunaOrOzekiRank(rikishi.rank) ||
      rikishi.rank === "sekiwake" ||
      (rikishi.careerWins ?? 0) >= 200;
    if (age >= 28 && isAccomplished) {
      const oyakataRes = BardEngine.resolve(rng, "events.narrative.retirement_oyakata_conversion", {
        SHIKONA: shikona,
        HEYA: heyaName,
        rikishiId: rikishi.id,
      });
      if (oyakataRes.text) {
        lines.push({ text: oyakataRes.text, section: "oyakata_conversion" });
      }
    }

    // 6. Post-retirement career path (B8)
    const postRetirementPath = determinePostRetirementPath(rikishi, rng);
    const pathNarrative = getRetirementNarrative(rikishi, postRetirementPath);
    if (pathNarrative) {
      lines.push({ text: pathNarrative, section: "post_retirement_path" });
    }
  }

  // 7. Favorite career memory (B7 integration)
  emitFavoriteMemory(world, rikishi, rng, lines, shikona);

  return lines;
}

/**
 * Section 7 — the signature-bout memory when career highlights exist, else
 * the W AA18 humble "first legal drink" memory for careers that left none.
 */
function emitFavoriteMemory(
  world: WorldState,
  rikishi: Rikishi,
  rng: Parameters<typeof BardEngine.resolve>[0],
  lines: RetirementNarrativeLine[],
  shikona: string
): void {
  if (rikishi.careerHighlights && rikishi.careerHighlights.length > 0) {
    const highlight =
      rikishi.careerHighlights.find((h) => h.opponent) ?? rikishi.careerHighlights[0];
    const opponent = highlight.opponent ? world.rikishi.get(highlight.opponent) : undefined;
    const favoriteMemoryRes = BardEngine.resolve(
      rng,
      "events.narrative.retirement_favorite_memory_summary",
      {
        SHIKONA: shikona,
        OPPONENT: opponent?.shikona ?? "a great rival",
        BASHO: highlight.basho ?? "a past tournament",
        rikishiId: rikishi.id,
      }
    );
    if (favoriteMemoryRes.text) {
      lines.push({ text: favoriteMemoryRes.text, section: "favorite_memory" });
    }
    return;
  }
  const drinkRes = BardEngine.resolve(
    rng,
    "events.narrative.retirement_favorite_memory_first_drink",
    { SHIKONA: shikona, rikishiId: rikishi.id }
  );
  if (drinkRes.text) {
    lines.push({ text: drinkRes.text, section: "favorite_memory" });
  }
}

/**
 * W AA18 career-shape variants — one extra legacy line for careers the plain
 * summary undersells: the namesake who never matched the donor name, the
 * media darling who never reached the salary line, the lifer who never rose
 * out of the cellar. Priority order is fixed; at most one variant fires.
 */
function emitLegacyVariant(
  rikishi: Rikishi,
  rng: Parameters<typeof BardEngine.resolve>[0],
  lines: RetirementNarrativeLine[],
  ctx: { shikona: string; yearsActive: number }
): void {
  const peakDiv = rikishi.careerPeakDivision ?? rikishi.division;
  const belowSekitori = peakDiv !== "makuuchi" && peakDiv !== "juryo";
  const variantPath =
    rikishi.shikonaInheritedFrom && belowSekitori
      ? "events.narrative.retirement_namesake_expectation"
      : (rikishi.marketability ?? 0) >= 75 && belowSekitori
        ? "events.narrative.retirement_media_star"
        : (peakDiv === "jonokuchi" || peakDiv === "jonidan") && ctx.yearsActive >= 10
          ? "events.narrative.retirement_never_rose"
          : null;
  if (!variantPath || !BardEngine.has(variantPath)) return;
  const res = BardEngine.resolve(rng, variantPath, {
    SHIKONA: ctx.shikona,
    INHERITED: rikishi.shikonaInheritedFrom ?? "",
    YEARS_ACTIVE: ctx.yearsActive.toString(),
    rikishiId: rikishi.id,
  });
  if (res.text) {
    lines.push({ text: res.text, section: "legacy" });
  }
}

/**
 * W AA16 memorial lines for a rikishi who died in active service — the
 * master's tribute and the stable's mourning replace the press/oyakata/
 * post-path sections (none apply to the dead). Literal template paths so
 * the token-integrity audit can classify every resolve call site.
 */
function emitMemorialLines(
  world: WorldState,
  rikishi: Rikishi,
  rng: Parameters<typeof BardEngine.resolve>[0],
  lines: RetirementNarrativeLine[],
  ctx: { shikona: string; heyaName: string }
): void {
  const heya = world.heyas?.get(rikishi.heyaId);
  const oyakataName = heya?.oyakataId
    ? (world.oyakata?.get(heya.oyakataId)?.name ?? "his stablemaster")
    : "his stablemaster";
  const shared = {
    SHIKONA: ctx.shikona,
    HEYA: ctx.heyaName,
    OYAKATA_NAME: oyakataName,
    ILLNESS: rikishi.seriousIllness?.type ?? "illness",
    rikishiId: rikishi.id,
  };
  const tributeRes = BardEngine.resolve(rng, "events.narrative.memorial_master_tribute", shared);
  if (tributeRes.text) {
    lines.push({ text: tributeRes.text, section: "memorial" });
  }
  const mournsRes = BardEngine.resolve(rng, "events.narrative.memorial_stable_mourns", shared);
  if (mournsRes.text) {
    lines.push({ text: mournsRes.text, section: "memorial" });
  }

  emitExtendedTributeLines(world, rikishi, rng, lines, shared);
}

/**
 * W AB10 — extended tribute coverage for notable deceased, emitted after
 * the universal AA16 memorial lines. Notability: 200+ career wins or yusho
 * evidence anywhere in the record (the elder-stock criterion in the plan
 * is vacuous in this pipeline — active-service deaths never hold myoseki).
 *
 * Every variant is data-gated and silently absent when its chain does not
 * resolve — nothing is invented. The base tribute is the floor when no
 * variant fires, so a notable death is never textureless. The spec's
 * master-tribute variant already ships universally in AA16 (above) and is
 * deliberately not duplicated here.
 */
function emitExtendedTributeLines(
  world: WorldState,
  rikishi: Rikishi,
  rng: Parameters<typeof BardEngine.resolve>[0],
  lines: RetirementNarrativeLine[],
  shared: Record<string, string>
): void {
  const yushoEvidence =
    (rikishi.careerHistory ?? []).some((h) => h.isYusho) ||
    (rikishi.careerHighlights ?? []).some((h) => h.type === "yusho" || h.type === "playoff_win");
  const notable = (rikishi.careerWins ?? 0) >= 200 || yushoEvidence;
  if (!notable) return;

  let emitted = 0;

  // Chairman-cohort texture — every link optional: seated board, chairman,
  // his rikishi past, both debut years, within ±1. Absent data means no line.
  const chairmanDirector = world.economy?.jsaBoard?.directors?.find((d) => d.isChairman);
  const chairmanOya = chairmanDirector ? world.oyakata?.get(chairmanDirector.oyakataId) : undefined;
  const chairmanPastId = chairmanOya?.formerRikishiId;
  const chairmanPast = chairmanPastId
    ? (world.historicalRikishi?.get(chairmanPastId) ?? world.rikishi.get(chairmanPastId))
    : undefined;
  const chairmanDebut = (chairmanPast as { debutYear?: number } | undefined)?.debutYear;
  const chairmanShikona =
    (chairmanPast as { shikona?: string } | undefined)?.shikona ?? chairmanOya?.formerShikona;
  if (
    chairmanDebut !== undefined &&
    rikishi.debutYear !== undefined &&
    Math.abs(chairmanDebut - rikishi.debutYear) <= 1 &&
    chairmanShikona
  ) {
    // Literal keys only — a spread would make the object an opaque bag to
    // the token-integrity audit. The template needs exactly these two.
    const cohortRes = BardEngine.resolve(rng, "events.narrative.tribute_chairman_cohort", {
      SHIKONA: shared.SHIKONA,
      CHAIRMAN_SHIKONA: chairmanShikona,
    });
    if (cohortRes.text) {
      lines.push({ text: cohortRes.text, section: "tribute" });
      emitted++;
    }
  }

  // Legacy recall — real career facts only, priority yusho > kinboshi > upset.
  const highlights = rikishi.careerHighlights ?? [];
  const legacyPath = highlights.some((h) => h.type === "yusho" || h.type === "playoff_win")
    ? "events.narrative.tribute_legacy_yusho"
    : highlights.some((h) => h.type === "kinboshi")
      ? "events.narrative.tribute_legacy_kinboshi"
      : highlights.some((h) => h.type === "upset_over_elite")
        ? "events.narrative.tribute_legacy_upset"
        : undefined;
  if (legacyPath) {
    // Literal-path resolution — the audit requires statically visible paths.
    const legacyRes =
      legacyPath === "events.narrative.tribute_legacy_yusho"
        ? BardEngine.resolve(rng, "events.narrative.tribute_legacy_yusho", shared)
        : legacyPath === "events.narrative.tribute_legacy_kinboshi"
          ? BardEngine.resolve(rng, "events.narrative.tribute_legacy_kinboshi", shared)
          : BardEngine.resolve(rng, "events.narrative.tribute_legacy_upset", shared);
    if (legacyRes.text) {
      lines.push({ text: legacyRes.text, section: "tribute" });
      emitted++;
    }
  }

  // Base tribute — the floor when no variant data existed.
  if (emitted === 0) {
    const baseRes = BardEngine.resolve(rng, "events.narrative.tribute_base", shared);
    if (baseRes.text) {
      lines.push({ text: baseRes.text, section: "tribute" });
    }
  }
}
