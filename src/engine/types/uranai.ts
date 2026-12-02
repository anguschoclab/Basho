import type { Id } from "@/engine/types/common";
import type { CivilDate } from "@/engine/calendar/civilDate";
import type { UranaiTradition } from "@/engine/types/person";

export type RitualObservance = "respectful" | "casual" | "traditional" | "skeptical";
export interface RitualPolicy {
  observance: RitualObservance;
  weeklyBudgetYen: number;
}

export type CulturalEventKind = "omikuji" | "yakubarai" | "hatsumode" | "anniversary" | "birthday";
export type CulturalRitualKind = "omikuji" | "yakubarai" | "kito" | "oharai";

export interface CulturalPayment {
  id: string;
  heyaId: Id;
  personId?: Id;
  amountYen: number;
  date: CivilDate;
  actionKey: string;
  kind: string;
}

export interface CulturalActionReceipt {
  actionKey: string;
  heyaId: Id;
  targetPersonId?: Id;
  date: CivilDate;
  kind: string;
  tradition?: UranaiTradition;
  resultBand: "accepted" | "rejected" | "completed" | "cancelled";
}

export interface CulturalScheduledAction {
  id: string;
  heyaId: Id;
  targetPersonId?: Id;
  eventKind: CulturalEventKind;
  date: CivilDate;
  actionKey: string;
  status: "scheduled" | "completed" | "cancelled" | "failed";
}

export interface CulturalActiveEffect {
  personId: Id;
  date: CivilDate;
  expiresOn: CivilDate;
  boutEfficiency: number;
  trainingMultiplier: number;
  socialResponse: number;
  sourceActionKey?: string;
}

export interface CulturalKnowledge {
  bloodTypeKnown: boolean;
  birthTimeKnown: boolean;
  beliefBand: "skeptical" | "casual" | "observant" | "devout" | "unknown";
  lastConsultedOn?: CivilDate;
}

export interface HeyaCultureState {
  ritualPolicy?: RitualPolicy;
  payments?: CulturalPayment[];
  knowledge?: Record<Id, CulturalKnowledge>;
  scheduledActions?: CulturalScheduledAction[];
  activeEffects?: Record<Id, CulturalActiveEffect>;
  receipts?: Record<string, CulturalActionReceipt>;
}

export interface CulturalWorldState {
  version: 1;
  heyas: Record<Id, HeyaCultureState>;
  lastPreparedDate?: CivilDate;
}
