/**
 * calendar.ts — torikumi scheduling types.
 *
 * Types only, no runtime logic: this module is the leaf both the callup
 * planner (`calendar/callups.ts`) and the torikumi helpers
 * (`calendar/torikumiHelpers.ts`) import, so neither needs a back-reference
 * to the other (the previous type-level circular dependency).
 */
import type { Division } from "@/engine/types/banzuke";
import type { MatchSchedule } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";

/** Cross-division callup plan for one basho day, threaded through the
 *  torikumi cascade so each division's card accounts for the rikishi it
 *  lends to or borrows from neighboring divisions. */
export interface DivisionCallupPlan {
  /** Per-division natives withheld from that division's Swiss pool — either
   *  called UP to the division above, or reserved for a fixed cross bout. */
  excludeIds: Map<Division, Set<string>>;
  /** Juryo: makushita callups merged into the juryo Swiss pool. */
  includePool: Map<Division, Rikishi[]>;
  /** Fixed cross-division bouts appended to each receiving division's card. */
  fixedBouts: Map<Division, MatchSchedule[]>;
  /** Ephemeral maezumo entrants to persist via the schedule impact. */
  maezumoToAdd: Rikishi[];
}
