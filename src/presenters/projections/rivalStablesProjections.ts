/**
 * rivalStablesProjections.ts — projects rival stable data for UI.
 *
 * Avoids direct world.heyas access from pages by wrapping it in a presenter.
 *
 * WS7 — banded rival intel. Honest uncertainty contract:
 *   - tenureSummary + factionPosture + planId come from public record
 *     (tenure ledger, governance rulings, the surfaced feed) — always shown.
 *   - archetypeLabel + mood are private managerial identity — revealed only
 *     when the player has scouting coverage of that stable's roster.
 *   - No raw trait numbers ever reach the DTO.
 */
import type { WorldState } from "@/engine/types/world";
import type { NPCDecisionDTO } from "@/presenters/projections/npcAgentProjections";
import type { AvatarRenderData } from "@/engine/types/avatar";
import { getOyakataForHeya } from "@/engine/core/queries";
import { resolveAvatar, oyakataStageInput } from "@/engine/generation/avatarGenerator";

export interface RivalStableDTO {
  heyaId: string;
  heyaName: string;
  ichimon?: string;
  legacyTier?: string;
  decisionCount: number;
  recentDecisions: NPCDecisionDTO[];
  /** Whether the player has scouting coverage of this stable's roster. */
  scouted: boolean;
  /** Oyakata archetype label — only when scouted. */
  archetypeLabel?: string;
  /** Qualitative oyakata mood — only when scouted. */
  mood?: string;
  /** Public tenure record summary ("12 basho in charge · 2 yusho"). */
  tenureSummary?: string;
  /** Current ichimon posture, public once elected. */
  factionPosture?: string;
  /** Most recent surfaced strategic plan id, if any. */
  planId?: string;
  /** Stablemaster portrait — public knowledge, always shown. */
  oyakataAvatar?: AvatarRenderData;
  /** Stablemaster name — public record. */
  oyakataName?: string;
  /** Stablemaster entity id — enables profile links. */
  oyakataId?: string;
  /** W6.5 — house training-culture reputation. Institutional texture is
   *  public knowledge in sumo (everyone knows which stables train hard), so
   *  this is always shown, scouted or not. */
  cultureLabel?: string;
  /** Which way results are pushing the culture — insider knowledge, scouted
   *  coverage only. Direction words, never raw drift numbers. */
  cultureDriftDirection?: "harsher" | "milder";
  /** Whether a culture regime shift is under way — insider knowledge. */
  cultureInTransition?: boolean;
}

export interface RivalStablesProjection {
  rivals: RivalStableDTO[];
  hasRivals: boolean;
}

/** Player scouting coverage of a rival stable's roster. */
export function hasScoutingCoverage(world: WorldState, heyaId: string): boolean {
  const scouting = world.recruitment.playerKnowledge?.scouting;
  if (!scouting) return false;
  return Object.values(scouting).some(
    (s) => s.publicInfo?.heyaId === heyaId && (s.timesObserved ?? 0) > 0
  );
}

/** Public tenure record — banded text, never raw internals. */
function tenureSummary(world: WorldState, heyaId: string): string | undefined {
  const oya = getOyakataForHeya(world, heyaId);
  if (!oya) return undefined;
  const tenure = oya.tenure;
  if (tenure && tenure.bashoServed > 0) {
    const yusho = tenure.championships > 0 ? ` · ${tenure.championships} yusho` : "";
    return `${tenure.bashoServed} basho in charge${yusho}`;
  }
  if ((oya.yearsInCharge ?? 0) > 0) {
    return `${oya.yearsInCharge} years in charge`;
  }
  return undefined;
}

export function projectRivalStables(
  world: WorldState,
  npcDecisions: NPCDecisionDTO[],
  decisionsByHeya: Record<string, number>
): RivalStablesProjection {
  const rivals: RivalStableDTO[] = [];

  // Group decisions by heya once — order within each heya is preserved, so
  // downstream .find(.planId) sees the same sequence the filter produced.
  const decisionsByHeyaId = new Map<string, NPCDecisionDTO[]>();
  for (const d of npcDecisions) {
    const list = decisionsByHeyaId.get(d.heyaId);
    if (list) list.push(d);
    else decisionsByHeyaId.set(d.heyaId, [d]);
  }

  for (const heya of world.heyas.values()) {
    if (heya.id === world.playerHeyaId) continue;
    const recentDecisions = decisionsByHeyaId.get(heya.id) ?? [];
    const scouted = hasScoutingCoverage(world, heya.id);
    const oyakata = scouted ? getOyakataForHeya(world, heya.id) : undefined;
    // Faces are public record (stablemasters appear at every basho).
    const face = getOyakataForHeya(world, heya.id);
    const posture = heya.ichimon
      ? world.economy.factionPostures?.[heya.ichimon]?.posture
      : undefined;
    rivals.push({
      heyaId: heya.id,
      heyaName: heya.name,
      ichimon: heya.ichimon,
      legacyTier: heya.legacyTier,
      decisionCount: decisionsByHeya[heya.id] ?? 0,
      recentDecisions,
      scouted,
      archetypeLabel: scouted ? oyakata?.archetype : undefined,
      mood: scouted ? oyakata?.mood : undefined,
      tenureSummary: tenureSummary(world, heya.id),
      factionPosture: posture,
      planId: recentDecisions.find((d) => d.planId)?.planId,
      oyakataAvatar: face
        ? resolveAvatar({
            id: face.id,
            stored: face.avatarConfig,
            seedAliases: face.formerRikishiId ? [face.formerRikishiId] : [],
            ...oyakataStageInput(face),
          })
        : undefined,
      oyakataName: face?.name,
      oyakataId: face?.id,
      cultureLabel: heya.trainingPhilosophy?.intensityBias,
      cultureDriftDirection: scouted
        ? (heya.trainingPhilosophy?.intensityDrift ?? 0) > 0.05
          ? "harsher"
          : (heya.trainingPhilosophy?.intensityDrift ?? 0) < -0.05
            ? "milder"
            : undefined
        : undefined,
      cultureInTransition: scouted
        ? heya.trainingPhilosophy?.targetIntensityBias !== undefined
        : undefined,
    });
  }

  return {
    rivals,
    hasRivals: rivals.length > 0,
  };
}
