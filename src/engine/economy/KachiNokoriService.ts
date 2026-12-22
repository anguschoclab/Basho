/**
 * Kachi-nokori (勝ち残り) — Surplus Wins Calculation
 *
 * Kachi-nokori is the surplus of wins above 8 for sekitori rikishi.
 * This is used for:
 * - Post-basho UI display as a player-visible stat
 * - Promotion consideration context
 *
 * NOTE: kachi-nokori is a display stat only. Mochikyukin accumulation uses
 * the real JSA formula — 0.5 points per net win (wins − losses) — which is
 * computed in MochikyukinService from bashoResults.netWins, not from this.
 */

import type { Rikishi } from "@/engine/types/rikishi";
import { isKachiKoshi } from "@/engine/banzuke/banzukeHelpers";

/** Minimum wins for kachi-nokori to be positive (kachikoshi threshold for sekitori) */
export const KACHI_NOKORI_THRESHOLD = 8;

/**
 * Calculate kachi-nokori (surplus wins above 8).
 * For sekitori (makuuchi + juryo), kachikoshi is 8 wins.
 * Returns max(0, wins - 8).
 */
export function calculateKachiNokori(wins: number): number {
  return Math.max(0, wins - KACHI_NOKORI_THRESHOLD);
}

/**
 * Calculate kachi-nokori from a rikishi's basho record.
 * Only applies to sekitori divisions (makuuchi and juryo).
 */
export function getKachiNokoriForRikishi(rikishi: Rikishi): number {
  if (rikishi.division !== "makuuchi" && rikishi.division !== "juryo") {
    return 0;
  }
  const wins = rikishi.currentBashoWins ?? 0;
  return calculateKachiNokori(wins);
}

/**
 * Post-basho UI payload including kachi-nokori.
 * This surfaces the stat for player visibility.
 */
interface PostBashoPayload {
  rikishiId: string;
  shikona: string;
  wins: number;
  losses: number;
  kachiNokori: number;
  isKachikoshi: boolean;
  isMakekoshi: boolean;
}

/**
 * Build a post-basho payload for UI display, including kachi-nokori.
 */
export function buildPostBashoPayload(
  rikishi: Rikishi,
  wins: number,
  losses: number
): PostBashoPayload {
  return {
    rikishiId: rikishi.id,
    shikona: rikishi.shikona ?? rikishi.name ?? rikishi.id,
    wins,
    losses,
    kachiNokori: calculateKachiNokori(wins),
    isKachikoshi: isKachiKoshi(wins, losses, rikishi.rank),
    isMakekoshi: wins < losses,
  };
}
