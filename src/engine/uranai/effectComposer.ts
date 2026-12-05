import type { CivilDate } from "@/engine/calendar/civilDate";
import type { PersonIdentity } from "@/engine/types/person";

export interface CulturalEffectInput {
  kind:
    | "ritual_reassurance"
    | "auspicious_day"
    | "inauspicious_day"
    | "consultation"
    | "social_pressure";
  strength: number;
}

export interface ComposedCulturalEffects {
  boutEfficiency: number;
  trainingMultiplier: number;
  socialResponse: number;
  capped: boolean;
  inputCount: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function composeCulturalEffects(args: {
  seed: string;
  personId: string;
  date: CivilDate;
  person?: PersonIdentity;
  inputs: CulturalEffectInput[];
}): ComposedCulturalEffects {
  if (args.inputs.length === 0) {
    return {
      boutEfficiency: 1,
      trainingMultiplier: 1,
      socialResponse: 0,
      capped: false,
      inputCount: 0,
    };
  }
  const sensitivity = (args.person?.culturalProfile.omenSensitivity ?? 50) / 100;
  const reassurance = (args.person?.culturalProfile.reassuranceResponse ?? 50) / 100;
  let signed = 0;
  for (const input of args.inputs) {
    const strength = clamp(input.strength, 0, 1);
    if (input.kind === "ritual_reassurance") signed += 1.2 * strength * (0.4 + reassurance);
    else if (input.kind === "auspicious_day") signed += strength * (0.3 + sensitivity);
    else if (input.kind === "inauspicious_day") signed -= strength * (0.3 + sensitivity);
    else if (input.kind === "consultation") signed += 0.5 * strength * (0.3 + reassurance);
    else if (input.kind === "social_pressure") signed += 0.25 * strength;
  }
  const confidence = clamp(signed, -2, 2);
  return {
    boutEfficiency: clamp(1 + confidence * 0.0025, 0.995, 1.005),
    trainingMultiplier: clamp(1 + confidence * 0.005, 0.99, 1.01),
    socialResponse: clamp(confidence * 1.5, -3, 3),
    capped: confidence !== signed,
    inputCount: args.inputs.length,
  };
}

export function applyCulturalTrainingFactor<T extends Record<string, number>>(
  growth: T,
  multiplier: number
): T {
  const bounded = clamp(multiplier, 0.99, 1.01);
  const out: Record<string, number> = { ...growth };
  for (const key of Object.keys(out)) {
    const value = out[key];
    if (value > 0) out[key] = value * bounded;
  }
  return out as T;
}
