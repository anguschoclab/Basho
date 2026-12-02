import type { CivilDate } from "@/engine/calendar/civilDate";
import { formatCivilDate, isValidCivilDate } from "@/engine/calendar/civilDate";
import type { CulturalRitualKind, CulturalEventKind } from "@/engine/types/uranai";
import type { UranaiTradition } from "@/engine/types/person";

export interface CulturalActionInput {
  kind: "consultation" | "ritual" | "scheduled_event";
  tradition?: UranaiTradition;
  ritual?: CulturalRitualKind;
  eventKind?: CulturalEventKind;
  actorHeyaId: string;
  targetPersonId: string;
  date: CivilDate;
}

const COSTS = {
  consultation: 30_000,
  ritual: 150_000,
  scheduled_event: 20_000,
} as const;

export function quoteCulturalAction(input: CulturalActionInput) {
  return {
    costYen: COSTS[input.kind],
    cooldownDays: input.kind === "consultation" ? 28 : input.kind === "ritual" ? 90 : 7,
    actionKey: `${input.kind}:${input.actorHeyaId}:${input.targetPersonId}:${input.tradition ?? input.ritual ?? input.eventKind ?? "none"}:${formatCivilDate(input.date)}`,
  };
}

export function validateCulturalAction(input: CulturalActionInput): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.actorHeyaId) reasons.push("missing-actor-heya");
  if (!input.targetPersonId) reasons.push("missing-target-person");
  if (!isValidCivilDate(input.date)) reasons.push("invalid-date");
  if (input.kind === "consultation" && !input.tradition) reasons.push("missing-tradition");
  if (input.kind === "ritual" && !input.ritual) reasons.push("missing-ritual");
  if (input.kind === "scheduled_event" && !input.eventKind) reasons.push("missing-event-kind");
  return { ok: reasons.length === 0, reasons };
}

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
  if (input.funds < COSTS.consultation) reasons.push("insufficient-funds");
  if (input.cooldownActive) reasons.push("cooldown-active");
  if (input.scheduled) reasons.push("already-scheduled");
  return { eligible: reasons.length === 0, reasons };
}
