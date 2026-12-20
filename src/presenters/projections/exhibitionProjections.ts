/**
 * exhibitionProjections.ts — projects pending exhibition invitations for UI.
 */
import type { WorldState } from "@/engine/types/world";
import type { PendingExhibition } from "@/engine/types/world";
import { formatRegionLabel } from "@/constants/ui/labels";

export interface ExhibitionInvitationDTO {
  id: string;
  region: string;
  prestige: number;
  expiresAtWeek: number;
  /** True countdown: expiresAtWeek - world.week. 0 means "expires this week". */
  weeksRemaining: number;
  requiresRank?: string;
  prestigeLabel: string;
}

export interface ExhibitionProjection {
  invitations: ExhibitionInvitationDTO[];
  hasInvitations: boolean;
}

function prestigeLabel(prestige: number): string {
  if (prestige >= 80) return "Prestigious";
  if (prestige >= 60) return "Notable";
  if (prestige >= 40) return "Standard";
  return "Minor";
}

export function projectExhibitions(world: WorldState, heyaId: string): ExhibitionProjection {
  const pending = world.competition.pendingExhibitions ?? [];
  const invitations = pending
    // Lapsed invitations are dead letters (world.week > expiresAtWeek — the
    // engine's own expiry rule in WorldCircuitService) swept only at the
    // yearly boundary; surfacing them as live offers would be a lie.
    .filter((i) => i.heyaId === heyaId && i.expiresAtWeek >= world.week)
    .map((i: PendingExhibition) => ({
      id: i.id,
      // V22-19 — the DTO is display copy: engine keys may be snake_case
      // (East_Asia), but no consumer should ever render the raw enum key.
      region: formatRegionLabel(i.region),
      prestige: i.prestige,
      expiresAtWeek: i.expiresAtWeek,
      weeksRemaining: i.expiresAtWeek - world.week,
      requiresRank: i.requiresRank,
      prestigeLabel: prestigeLabel(i.prestige),
    }));

  return {
    invitations,
    hasInvitations: invitations.length > 0,
  };
}
