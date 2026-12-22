import type { Id } from "@/engine/types/common";
import type { CivilDate } from "@/engine/calendar/civilDate";
import type { UranaiTradition } from "@/engine/types/person";

export type RitualObservance = "respectful" | "casual" | "traditional" | "skeptical";
export interface RitualPolicy {
  observance: RitualObservance;
  weeklyBudgetYen: number;
}

export type CulturalEventKind =
  | "omikuji"
  | "yakubarai"
  | "hatsumode"
  | "anniversary"
  | "birthday"
  | "setsubun"
  | "shrine_anniversary"
  | "yakudoshi_preparation"
  | "taian_observance"
  | "omisoka"
  | "tanabata"
  | "toji"
  | "sumiyoshi_pilgrimage"
  | "atsuta_dedication"
  | "kushida_observance";
export type CulturalRitualKind =
  "omikuji" | "yakubarai" | "kito" | "oharai" | "ema" | "omamori" | "hamaya" | "goma" | "ofuda";

export type OmikujiFortune =
  "daikichi" | "kichi" | "chukichi" | "shokichi" | "suekichi" | "kyo" | "daikyo";

export interface DirectionalJourneyEvaluation {
  origin: string;
  destination: string;
  bearingDegrees: number;
  direction: string;
  verdict: "favorable" | "neutral" | "caution";
  annualVerdict: "favorable" | "neutral" | "caution";
  monthlyVerdict: "favorable" | "neutral" | "caution";
  malefics: string[];
}

export interface DirectionalReadingSnapshot {
  favorableDirections: string[];
  cautionDirections: string[];
  annualCenter: number;
  monthlyCenter: number;
  centralNatalStarAnnual: boolean;
  centralNatalStarMonthly: boolean;
  journeys: DirectionalJourneyEvaluation[];
}

export interface CulturalReading {
  actionKey: string;
  personId: Id;
  date: CivilDate;
  kind: "consultation" | "ritual";
  tradition?: UranaiTradition;
  ritual?: CulturalRitualKind;
  fortune?: OmikujiFortune;
  rokuyo?: string;
  westernSign?: string;
  horoscopeRank?: number;
  luckyColor?: string;
  luckyItem?: string;
  directional?: DirectionalReadingSnapshot;
  sentiment: "auspicious" | "neutral" | "inauspicious";
  headline: string;
  detail: string;
}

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
  costYen?: number;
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
  payments?: Record<string, CulturalPayment>;
  knowledge?: Record<Id, CulturalKnowledge>;
  scheduledActions?: Record<string, CulturalScheduledAction>;
  activeEffects?: Record<Id, CulturalActiveEffect>;
  receipts?: Record<string, CulturalActionReceipt>;
  readings?: Record<string, CulturalReading>;
  /** Semantic cooldown key → first date the action family is available again. */
  cooldowns?: Record<string, CivilDate>;
  /** Sorted person-pair key → completed weekly interaction count (U20 familiarity; increments once per weekly completion, never on assignment). */
  interactionFamiliarity?: Record<string, number>;
}

export interface CulturalWorldState {
  version: 1;
  heyas: Record<Id, HeyaCultureState>;
  lastPreparedDate?: CivilDate;
}
