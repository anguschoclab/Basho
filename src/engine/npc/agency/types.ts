/**
 * types.ts — WS4 rikishi-level agency.
 */

import type { Id } from "@/engine/types/common";

export type RikishiRequestType =
  | "request_rest"
  | "request_intensity"
  | "seek_transfer"
  | "retirement_consideration"
  | "mentor_request"
  | "tactic_dispute";

/** A live request a rikishi has made to their stablemaster. */
export interface RikishiRequest {
  id: string;
  rikishiId: Id;
  heyaId: Id;
  type: RikishiRequestType;
  createdWeek: number;
  /** Banded, player-safe reason label (e.g. "fatigue", "discontent"). */
  reason: string;
}

export type RikishiLoyaltyBand = "loyal" | "wavering" | "restless" | "discontent";

/** Derived weekly disposition — persisted on Rikishi.agency. */
export interface RikishiAgencyState {
  satisfaction: number; // 0-100
  restlessness: number; // 0-100
  loyaltyBand: RikishiLoyaltyBand;
  deniedCount: number;
  grantedCount: number;
  lastRequestWeek?: number;
  lastEvaluatedWeek?: number;
  /**
   * Week of the most recent denial — the bookkeeping the forgiveness decay
   * keys on. Memory reflects RECENT treatment: deniedCount decays one step
   * per weekly evaluation in which no fresh denial occurs, so a reformed
   * stable's past sins stop feeding the restlessness floor.
   */
  lastDeniedWeek?: number;
}
