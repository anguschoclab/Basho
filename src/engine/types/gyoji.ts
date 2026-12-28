/**
 * Gyoji (Referee) and Shimpan (Judge) Entity Types
 *
 * Gyoji are referees who officiate bouts. Their accuracy rating affects
 * mono-ii (judge consultation) reversal rates. Shimpan are the five judges
 * who form the mono-ii panel.
 */

import type { Id } from "@/engine/types/common";
import type { AvatarIdentity } from "@/engine/types/avatar";

/** Gyoji rank — tate-gyoji (top) down to lower ranks. */
export type GyojiRank = "tate" | "fuku-tate" | "sanyaku" | "makuuchi" | "juryo" | "makushita";

/** Shimpan judge role on the mono-ii panel. */
export type ShimpanRole = "chief" | "panelist";

/** Defines the structure for a gyoji (referee) entity. */
export interface Gyoji {
  id: Id;
  name: string;
  rank: GyojiRank;
  /** Accuracy rating 0-100. Higher = fewer reversed calls. */
  accuracy: number;
  /** Years of experience. */
  yearsActive: number;
  /** Approximate age — drives avatar stage (graying, wrinkles). */
  age?: number;
  avatarConfig?: AvatarIdentity;
  /** Number of bouts officiated. */
  boutsOfficiated: number;
  /** Number of calls reversed by mono-ii. */
  callsReversed: number;
  /** Career history entries — basho-by-basho log. */
  careerHistory?: Array<{
    bashoName: string;
    year: number;
    boutsOfficiated: number;
    reversals: number;
  }>;
  /**
   * WS-9 — hereditary tate-gyōji names (Kimura Shōnosuke / Shikimori
   * Inosuke); only the top tier carries a hereditary title.
   */
  hereditaryTitle?: string;
  /** WS-9 — >9 yearly reversals at makuuchi+ → salary cut pending. */
  salaryCutPending?: boolean;
  /** WS-9 — >9 yearly reversals below makuuchi → promotion freeze until year. */
  frozenUntilYear?: number;
  /** W AB13 — personal integrity 30–95, seeded at generation. Lower values
   *  drive the scandal-incident weighting; the top ranks are exempt
   *  regardless (the exposure pattern lives below them). */
  integrity?: number;
  /** W AB13 — a concealed scandal in progress (hidden state). The weekly
   *  scan decrements; discovery at zero triggers the dismissal pipeline. */
  concealedScandal?: {
    type: "embezzlement";
    weeksRemaining: number;
    onsetYear: number;
    onsetWeek: number;
  };
}

/** Defines the structure for a shimpan (judge) entity. */
export interface Shimpan {
  id: Id;
  name: string;
  /** Accuracy rating 0-100. Affects mono-ii panel decisions. */
  accuracy: number;
  /** Years of experience. */
  yearsActive: number;
  /** Approximate age — drives avatar stage. */
  age?: number;
  avatarConfig?: AvatarIdentity;
  /** Number of mono-ii consultations participated in. */
  consultations: number;
  /**
   * WS-8 — Shinpan-bu personnel: ~20 regular shimpan on one-year terms are
   * drawn from sitting oyakata under fixed ichimon quotas. Leadership is a
   * head (ex-Y/Ō) plus two deputies; the rest are members.
   */
  oyakataId?: Id;
  ichimon?: string;
  role?: "head" | "deputy" | "member";
  /** Year appointed to Shinpan-bu (≥5yr post-retirement eligibility). */
  appointedYear?: number;
}

/** A shimpan panel for a single bout's mono-ii. */
export interface ShimpanPanel {
  chief: Shimpan;
  panelists: Shimpan[];
}

/** Result of a mono-ii consultation. */
/** Judges' conference verdicts, including official draw rulings (azukari / itamiwake). */
export type MonoiiOutcome = "upheld" | "reversed" | "rematch" | "azukari" | "itamiwake";

/**
 * Calculate the probability that a gyoji's call is reversed by mono-ii.
 * Lower accuracy → higher reversal probability.
 * Base reversal rate is 25%; each point of accuracy below 50 adds 0.5%.
 */
export function calculateReversalProbability(gyoji: Gyoji, panel: ShimpanPanel | null): number {
  let prob = 0.25;
  // Low accuracy increases reversal chance
  if (gyoji.accuracy < 50) {
    prob += (50 - gyoji.accuracy) * 0.005;
  }
  // High accuracy decreases reversal chance
  if (gyoji.accuracy > 70) {
    prob -= (gyoji.accuracy - 70) * 0.003;
  }
  // Panel accuracy moderates: high-accuracy panel is more likely to reverse bad calls
  if (panel) {
    const panelAvg =
      (panel.chief.accuracy + panel.panelists.reduce((s, p) => s + p.accuracy, 0)) /
      (1 + panel.panelists.length);
    if (panelAvg > 70 && gyoji.accuracy < 50) {
      prob += 0.05; // Sharp panel catches bad calls more often
    }
  }
  return Math.max(0.05, Math.min(0.6, prob));
}

/**
 * Determine the outcome of a mono-ii consultation.
 * Uses the gyoji's accuracy and panel composition to decide.
 *
 * `reversalBonus` widens the reversal band — used for missed-call reviews
 * where the panel convened precisely because the call looked wrong.
 * `suppressRematch` removes the rematch band — used for torinaoshi reruns,
 * which must always produce a decisive call.
 */
export function resolveMonoii(
  gyoji: Gyoji,
  panel: ShimpanPanel | null,
  rng: { next: () => number },
  opts?: { reversalBonus?: number; suppressRematch?: boolean }
): MonoiiOutcome {
  const reversalProb = Math.min(
    0.6,
    calculateReversalProbability(gyoji, panel) + (opts?.reversalBonus ?? 0)
  );
  const roll = rng.next();
  if (roll < reversalProb) return "reversed";
  if (!opts?.suppressRematch && roll < reversalProb + 0.1) return "rematch";
  return "upheld";
}
