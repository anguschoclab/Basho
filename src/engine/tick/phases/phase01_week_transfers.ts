/**
 * phase01_week_transfers.ts
 * =========================
 * Pipeline Phase: Weekly Transfer Market Tick (C10 — L4B).
 *
 * Advances the transfer market state machine: agency-wire conversion of
 * granted seek_transfer rikishi into listings, state progression, seller
 * acceptance evaluation, in-window completions with exact money movement,
 * and expiry. Negotiation activity freezes during active_basho (window
 * closed); the expiry clock always ticks.
 *
 * Ordering: must follow phase01_week_npc_ai — NPC cognition evaluates
 * buyer interest / proactive listings / cold-feet withdrawals there, and
 * execution writes market state this phase then advances.
 */

import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import { advanceTransferMarket } from "@/engine/transfers/stateMachine";

export function phase01_week_transfers(world: WorldState): StateImpact {
  return advanceTransferMarket(world);
}
