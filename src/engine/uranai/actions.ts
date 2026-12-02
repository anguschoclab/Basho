export { quoteCulturalAction, validateCulturalAction } from "@/engine/uranai/culturalActions";
export type { CulturalActionRequest } from "@/engine/uranai/culturalActions";

export function evaluateCulturalActionEligibility(input: {
  actor: "player" | "npc";
  heyaId: string;
  targetPersonId: string;
  funds: number;
  cooldownActive: boolean;
  scheduled: boolean;
}): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.heyaId) reasons.push("missing-heya");
  if (!input.targetPersonId) reasons.push("missing-target");
  if (input.funds < 30_000) reasons.push("insufficient-funds");
  if (input.cooldownActive) reasons.push("cooldown-active");
  if (input.scheduled) reasons.push("already-scheduled");
  return { eligible: reasons.length === 0, reasons };
}
