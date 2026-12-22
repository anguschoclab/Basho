/**
 * YokozunaService.ts
 * ==================
 * Manages the high-stakes politics of Yokozuna promotion and the YDC.
 * (Phase Q: Promotion Politics)
 */

import { WorldState } from "@/engine/types/world";
import { isKachiKoshi as isKachiKoshiCanonical } from "@/engine/banzuke/banzukeHelpers";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Id } from "@/engine/types/common";
import type { BashoPerformance } from "@/engine/types/banzuke";
import { createImpactBuilder, type ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { StateImpact } from "@/engine/core/StateImpact";
import { getRikishi } from "@/engine/core/queries";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngFromSeed, rngForWorld, type SeededRNG } from "@/engine/core/rng";
import { YDC_ETIQUETTE_CHANCE } from "@/constants/engine/narrative";

const YDC_CHAIRMAN_SURNAMES = [
  "Hanzawa",
  "Morita",
  "Tanahashi",
  "Kuroda",
  "Nakamura",
  "Ishikawa",
  "Fujimoto",
  "Otsuka",
  "Yamamoto",
  "Sato",
];
const YDC_CHAIRMAN_GIVEN_NAMES = [
  "Tadashi",
  "Katsuyoshi",
  "Masahiro",
  "Hirofumi",
  "Noboru",
  "Shigeru",
  "Tatsuo",
  "Kenshin",
  "Yoshiaki",
  "Renji",
];

/**
 * W AA15 — the chairman's favorite: a seeded pick among active yokozuna,
 * keyed off the same year-basho basis as the chairman name so the pairing
 * is stable within a council session. Returns null with no active yokozuna.
 */
function getChairmanFavorite(world: WorldState): Id | null {
  const active = [...world.activeRikishiIds]
    .map((id) => getRikishi(world, id))
    .filter((r): r is Rikishi => !!r && r.rank === "yokozuna");
  if (active.length === 0) return null;
  const rng = rngForWorld(
    world,
    "narrative",
    `ydc_favorite_${world.year}-${world.competition.bashoName ?? "hatsu"}`
  );
  return active[Math.floor(rng.next() * active.length)].id;
}

function getChairmanName(worldSeed: string): string {
  const rng = rngFromSeed(`ydc-chairman-${worldSeed}`, "narrative", "chairman");
  const surname = rng.pick(YDC_CHAIRMAN_SURNAMES);
  const given = rng.pick(YDC_CHAIRMAN_GIVEN_NAMES);
  return `${given} ${surname}`;
}

interface YDCCandidate {
  rikishiId: string;
  name: string;
  performances: BashoPerformance[];
  sentiment: number; // 0..100
  recommendation: "promote" | "watch" | "reject";
  reasons: string[];
}

/**
 * Evaluates an Ozeki for potential Yokozuna promotion.
 * Standard requirement: 2 consecutive Yusho.
 * "Equivalent" requirement: 1 Yusho + 1 Jun-Yusho + High Dignity (Media/Reputation).
 */
function evaluateCandidate(world: WorldState, rikishi: Rikishi): YDCCandidate | null {
  if (rikishi.rank !== "yokozuna" && rikishi.rank !== "ozeki") {
    // Only Ozeki can be candidates, but let's check recent history
  }
  if (rikishi.rank !== "ozeki") return null;

  const history = world.history.ledger.slice(-2); // Last 2 basho
  if (history.length < 2) return null;

  // Real championship detection: a yusho is a tournament WIN, not a big
  // scoreline — a 14-1 jun-yusho is not a title (S7-28). Build the
  // performance record from the BashoResult history.
  const winsLast = rikishi.currentBashoWins ?? 0;
  const lastTwo = history as {
    yusho?: string;
    junYusho?: string[];
    bashoName?: string;
    year?: number;
  }[];
  const isYushoLast = lastTwo[lastTwo.length - 1]?.yusho === rikishi.id;
  const performances: BashoPerformance[] = lastTwo.map((rec, i) => ({
    rikishiId: rikishi.id,
    wins: i === lastTwo.length - 1 ? winsLast : 0,
    losses: i === lastTwo.length - 1 ? (rikishi.currentBashoLosses ?? 0) : 0,
    yusho: rec.yusho === rikishi.id,
    junYusho: rec.junYusho?.includes(rikishi.id) ?? false,
  }));
  const yushoCount = performances.filter((p) => p.yusho).length;
  const junYushoCount = performances.filter((p) => p.junYusho).length;

  // We'll need a way to look back further, but for this Phase P logic:
  const reputation = rikishi.economics?.popularity ?? 50;

  let sentiment = 0;
  const reasons: string[] = [];

  // Base sentiment on wins
  sentiment += (winsLast - 8) * 5;

  if (isYushoLast) {
    sentiment += 40;
    reasons.push("Recent Tournament Champion");
  }
  if (!isYushoLast && junYushoCount > 0) {
    sentiment += 20;
    reasons.push("Recent Runner-Up Finish");
  }
  if (yushoCount >= 2) {
    sentiment += 15;
    reasons.push("Back-to-Back Championships");
  }

  // Add Political/Dignity factors
  sentiment += reputation / 4;
  if (reputation > 80) reasons.push("High Public Dignity (Hinkaku)");

  let recommendation: "promote" | "watch" | "reject" = "reject";
  if (sentiment >= 85) recommendation = "promote";
  else if (sentiment >= 65) recommendation = "watch";

  return {
    rikishiId: rikishi.id,
    name: rikishi.shikona,
    performances,
    sentiment,
    recommendation,
    reasons,
  };
}

type YdcCategory = "discipline" | "promotion";

/** Resolve a YDC template and log the statement event when it has text. */
function emitYdcStatement(
  builder: ImpactBuilder,
  ydcRng: SeededRNG,
  rikishi: Rikishi,
  chairmanName: string,
  references: string[],
  opts: {
    templatePath: string;
    category: YdcCategory;
    status: string;
    incident: string;
    importance: "major" | "notable" | "minor";
    privateSentiment: string;
    extraData?: Record<string, unknown>;
    extraVars?: Record<string, string>;
  }
): string {
  const line = BardEngine.resolve(ydcRng, opts.templatePath, {
    SHIKONA: rikishi.shikona,
    rikishiId: rikishi.id,
    CHAIRMAN: chairmanName,
    ...opts.extraVars,
  });
  if (!line.text) return line.text;
  builder.logEvent(
    "GOVERNANCE_RULING",
    opts.category,
    {
      rikishiId: rikishi.id,
      shikona: rikishi.shikona,
      status: opts.status,
      incident: opts.incident,
      statement: line.text,
      chairmanName,
      references,
      publicStatement: line.text,
      privateSentiment: opts.privateSentiment,
      ...opts.extraData,
    },
    { rikishiId: rikishi.id, heyaId: rikishi.heyaId, importance: opts.importance }
  );
  return line.text;
}

/**
 * Build the references list + derived metrics shared by every YDC statement
 * for one yokozuna: kinboshi conceded (from real match records), the AA15
 * early-collapse→kachi-koshi "comeback resolve" flag, and the natural
 * reference strings each template may cite.
 */
function buildYdcReferences(
  world: WorldState,
  rikishi: Rikishi,
  flags: {
    isKachiKoshi: boolean;
    kihakuScore: number;
    absentFinalDay: boolean;
    isMakeKoshi: boolean;
    consecutiveMK: number;
  }
): {
  references: string[];
  kinboshiConceded: number;
  comebackResolve: boolean;
  earlyLosses: number;
} {
  const { isKachiKoshi, kihakuScore, absentFinalDay, isMakeKoshi, consecutiveMK } = flags;

  // Count kinboshi conceded this basho from the real match records — a
  // yokozuna who hands out gold stars draws direct council criticism.
  const kinboshiConceded = (world.competition.basho?.matches ?? []).filter(
    (m) =>
      m.result?.isKinboshi === true &&
      (m.result.loserRikishiId === rikishi.id ||
        m.result.awards?.some((a) => a.type === "kinboshi" && a.loserId === rikishi.id))
  ).length;

  const references: string[] = [];
  // W AA15 — an early-collapse → winning-record turnaround: ≥2 losses in
  // the first five days but still kachi-koshi shows comeback resolve.
  const earlyLosses = (world.competition.basho?.matches ?? []).filter(
    (m) => m.day <= 5 && m.result?.loserRikishiId === rikishi.id
  ).length;
  const comebackResolve = earlyLosses >= 2 && isKachiKoshi;
  if (isKachiKoshi && kihakuScore >= 75) references.push("Kihaku Isen");
  if (comebackResolve) references.push("early losses");
  if (absentFinalDay) references.push("absence on final day");
  if (isMakeKoshi) references.push("make-koshi record");
  if (consecutiveMK >= 2) references.push("promotion pledge");
  if (kinboshiConceded > 0) {
    references.push(`${kinboshiConceded} kinboshi conceded to maegashira`);
  }
  return { references, kinboshiConceded, comebackResolve, earlyLosses };
}

/** All YDC accountability statements for a single active yokozuna. */
function evaluateOneYokozuna(
  rikishi: Rikishi,
  world: WorldState,
  chairmanName: string,
  builder: ImpactBuilder,
  isChairmanFavorite = false
) {
  const wins = rikishi.currentBashoWins ?? 0;
  const losses = rikishi.currentBashoLosses ?? 0;
  const isMakeKoshi = losses > wins;
  const isKachiKoshi = isKachiKoshiCanonical(wins, losses, "yokozuna");
  const absentFinalDay = rikishi.absentFinalDay === true;
  const consecutiveMK = rikishi.consecutiveMakeKoshi ?? 0;
  const kihakuScore = rikishi.kihakuIsenScore ?? 50;

  const ydcRng = rngFromSeed(
    `ydc-${rikishi.id}-${world.year}-${world.competition.bashoName ?? "hatsu"}`,
    "narrative",
    "ydc"
  );

  const { references, kinboshiConceded, comebackResolve, earlyLosses } = buildYdcReferences(
    world,
    rikishi,
    { isKachiKoshi, kihakuScore, absentFinalDay, isMakeKoshi, consecutiveMK }
  );

  // W AA15 — the resolve statement: pulling kachi-koshi out of an 0-2 or
  // worse opening week is the kind of fight the council wants to name.
  if (comebackResolve) {
    emitYdcStatement(builder, ydcRng, rikishi, chairmanName, references, {
      templatePath: "ydc_accountability.comeback_resolve",
      category: "promotion",
      status: "comeback_resolve",
      incident: "YDC Comeback Resolve",
      importance: "notable",
      privateSentiment: "quiet respect",
      extraData: { earlyLosses },
      extraVars: { COUNT: String(earlyLosses) },
    });
  }

  // Kinboshi criticism: conceding 2+ gold stars in a single basho is a
  // dignity failure regardless of the win-loss record.
  if (kinboshiConceded >= 2) {
    emitYdcStatement(builder, ydcRng, rikishi, chairmanName, references, {
      templatePath: "ydc_accountability.kinboshi_criticism",
      category: "discipline",
      status: "kinboshi_criticism",
      incident: "YDC Kinboshi Criticism",
      importance: "major",
      privateSentiment: "displeasure",
      extraData: { kinboshiConceded },
      extraVars: { COUNT: String(kinboshiConceded) },
    });
  }

  // Praise for high fighting spirit and kachi-koshi
  if (isKachiKoshi && kihakuScore >= 75) {
    emitYdcStatement(builder, ydcRng, rikishi, chairmanName, references, {
      templatePath: "ydc_accountability.praise",
      category: "promotion",
      status: "praise",
      incident: "YDC Praise",
      importance: "notable",
      privateSentiment: "genuine satisfaction",
      extraData: { score: kihakuScore },
    });
  }

  // Absence criticism for missing final day
  if (absentFinalDay) {
    emitYdcStatement(builder, ydcRng, rikishi, chairmanName, references, {
      templatePath: "ydc_accountability.absence_criticism",
      category: "discipline",
      status: "absence_criticism",
      incident: "YDC Absence Criticism",
      importance: "major",
      privateSentiment: "displeasure",
    });
  }

  if (isMakeKoshi) {
    // Warning for make-koshi
    const templatePath =
      consecutiveMK >= 2 ? "ydc_accountability.demand_reflection" : "ydc_accountability.warning";
    const warningText = emitYdcStatement(builder, ydcRng, rikishi, chairmanName, references, {
      templatePath,
      category: "discipline",
      status: consecutiveMK >= 2 ? "demand_reflection" : "warning",
      incident: "YDC Warning",
      importance: "major",
      privateSentiment: consecutiveMK >= 2 ? "frustration" : "concern",
      extraData: { consecutiveMakeKoshi: consecutiveMK },
    });

    // Private cynicism for repeated make-koshi — divergence between public and private sentiment
    if (consecutiveMK >= 3) {
      const cynicismLine = BardEngine.resolve(ydcRng, "ydc_accountability.private_cynicism", {
        SHIKONA: rikishi.shikona,
        rikishiId: rikishi.id,
        CHAIRMAN: chairmanName,
      });
      if (cynicismLine.text) {
        builder.logEvent(
          "GOVERNANCE_RULING",
          "discipline",
          {
            rikishiId: rikishi.id,
            shikona: rikishi.shikona,
            status: "private_cynicism",
            incident: "YDC Private Cynicism",
            statement: cynicismLine.text,
            consecutiveMakeKoshi: consecutiveMK,
            chairmanName,
            references,
            publicStatement: warningText,
            privateSentiment: cynicismLine.text,
          },
          { rikishiId: rikishi.id, heyaId: rikishi.heyaId, importance: "minor" }
        );
      }
    }
  } else if (isKachiKoshi && kihakuScore < 75 && kihakuScore >= 50) {
    // W AA15 — the chairman's favorite gets noticeably warmer language for
    // the same record; a pundit dissents elsewhere in the council's notes.
    emitYdcStatement(builder, ydcRng, rikishi, chairmanName, references, {
      templatePath: isChairmanFavorite
        ? "ydc_accountability.biased_praise"
        : "ydc_accountability.encouragement",
      category: "promotion",
      status: isChairmanFavorite ? "biased_praise" : "encouragement",
      incident: isChairmanFavorite ? "YDC Biased Praise" : "YDC Encouragement",
      importance: "minor",
      privateSentiment: isChairmanFavorite ? "favoritism" : "cautious optimism",
      extraData: { score: kihakuScore },
    });
  }
}

/**
 * Evaluate active Yokozuna for YDC accountability statements.
 * Generates public and private YDC statements based on:
 * - Win/loss record (make-koshi triggers warning)
 * - absentFinalDay (triggers absence criticism)
 * - kihakuIsenScore (high score triggers praise)
 * - consecutiveMakeKoshi (high count triggers private cynicism)
 */
function evaluateActiveYokozuna(
  world: WorldState,
  builder: ReturnType<typeof createImpactBuilder>
): void {
  const chairmanName = getChairmanName(`${world.year}-${world.competition.bashoName ?? "hatsu"}`);
  const favoriteId = getChairmanFavorite(world);

  const kkYokozuna: Rikishi[] = [];
  for (const rikishiId of world.activeRikishiIds) {
    const rikishi = getRikishi(world, rikishiId);
    if (!rikishi || rikishi.rank !== "yokozuna") continue;
    evaluateOneYokozuna(rikishi, world, chairmanName, builder, rikishi.id === favoriteId);
    if ((rikishi.currentBashoWins ?? 0) > (rikishi.currentBashoLosses ?? 0)) {
      kkYokozuna.push(rikishi);
    }
  }

  // W AA15 — aspiration: two (or more) kachi-koshi yokozuna at once is the
  // era the council wants to see again — one shared agenda-level event.
  if (kkYokozuna.length >= 2) {
    const rng = rngForWorld(world, "narrative", "ydc_aspiration");
    const line = BardEngine.resolve(rng, "ydc_accountability.aspiration", {
      CHAIRMAN: chairmanName,
      COUNT: String(kkYokozuna.length),
    });
    if (line.text) {
      builder.logEvent(
        "GOVERNANCE_RULING",
        "promotion",
        {
          status: "aspiration",
          incident: "YDC Aspiration",
          statement: line.text,
          chairmanName,
          yokozunaIds: kkYokozuna.map((r) => r.id),
        },
        { importance: "notable" }
      );
    }
  }

  // W AA15 — chairman's-bias dissent: when the favorite drew biased praise,
  // a pundit note flags the double standard for an equally-clean rival.
  const favorite = favoriteId ? getRikishi(world, favoriteId) : undefined;
  const favoriteDrewBias =
    !!favorite &&
    (favorite.currentBashoWins ?? 0) > (favorite.currentBashoLosses ?? 0) &&
    (favorite.kihakuIsenScore ?? 50) >= 50;
  if (favoriteDrewBias) {
    for (const rival of kkYokozuna) {
      if (rival.id === favoriteId) continue;
      if ((rival.kihakuIsenScore ?? 50) < 50) continue;
      const rng = rngForWorld(world, "narrative", `ydc_dissent_${rival.id}`);
      const line = BardEngine.resolve(rng, "ydc_accountability.dissent", {
        SHIKONA: rival.shikona,
        FAVORITE: favorite?.shikona ?? "",
        rikishiId: rival.id,
      });
      if (line.text) {
        builder.logEvent(
          "GOVERNANCE_RULING",
          "discipline",
          {
            status: "dissent",
            incident: "YDC Dissent",
            statement: line.text,
            shikona: rival.shikona,
            rikishiId: rival.id,
            privateSentiment: "raised eyebrows",
          },
          { rikishiId: rival.id, heyaId: rival.heyaId, importance: "minor" }
        );
      }
    }
  }
}

/**
 * Process the YDC Meeting during the post-basho transition.
 */
function processYDCCouncil(world: WorldState): StateImpact {
  const builder = createImpactBuilder("processYDCCouncil");

  // Find Ozeki candidates
  for (const rikishiId of world.activeRikishiIds) {
    const rikishi = getRikishi(world, rikishiId);
    if (!rikishi || rikishi.rank !== "ozeki") continue;
    const evaluation = evaluateCandidate(world, rikishi);
    if (evaluation && evaluation.recommendation !== "reject") {
      builder.logEvent(
        "GOVERNANCE_RULING",
        "promotion",
        {
          rikishiId: rikishi.id,
          status: evaluation.recommendation,
          incident:
            evaluation.recommendation === "promote"
              ? `The YDC recommends ${rikishi.shikona} for promotion to Yokozuna.`
              : `The YDC is monitoring ${rikishi.shikona} for potential promotion.`,
          score: Math.floor(evaluation.sentiment),
        },
        { heyaId: rikishi.heyaId, importance: "headline" }
      );

      if (evaluation.recommendation === "promote") {
        // High-stakes promotion trigger
        // Note: Banzuke update will handle the actual rank flip next cycle
        builder.addMetadata("yokozuna_recommendation", rikishi.id);
      }
    }
  }

  // YDC Accountability: evaluate existing Yokozuna for warnings, encouragement, or retirement pressure
  evaluateActiveYokozuna(world, builder);

  // W AA15 — rare council agenda item: crowd etiquette (the silence before
  // the tachiai, cushion-throwing after upsets).
  const etiquetteRng = rngForWorld(world, "narrative", "ydc_etiquette");
  if (etiquetteRng.next() < YDC_ETIQUETTE_CHANCE) {
    const chairmanName = getChairmanName(`${world.year}-${world.competition.bashoName ?? "hatsu"}`);
    const line = BardEngine.resolve(etiquetteRng, "ydc_accountability.fan_etiquette", {
      CHAIRMAN: chairmanName,
    });
    if (line.text) {
      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          status: "fan_etiquette",
          incident: "YDC Fan Etiquette Agenda",
          statement: line.text,
          chairmanName,
        },
        { importance: "minor" }
      );
    }
  }

  return builder.build();
}

/**
 * Namespace preserving the public YokozunaService.* surface.
 */
export const YokozunaService = {
  evaluateCandidate,
  processYDCCouncil,
  evaluateActiveYokozuna,
};
