import type { Id } from "@/engine/types/common";
import type { CivilDate } from "@/engine/calendar/civilDate";

export type PersonId = Id;
export type BloodType = "A" | "B" | "O" | "AB";
export type UranaiTradition =
  | "eto"
  | "nineStarKi"
  | "fourPillars"
  | "western"
  | "sukuyo"
  | "rokuyo"
  | "yakudoshi"
  | "omikuji"
  | "bloodType";

export interface PersonCulturalProfile {
  /** Intrinsic belief strength per tradition, 0–100. */
  belief: Record<UranaiTradition, number>;
  /** Attachment to shrine/temple rituals, 0–100. */
  ritualAffinity: number;
  /** Degree to which omens alter confidence/behavior, 0–100. */
  omenSensitivity: number;
  /** Degree to which reassurance changes behavior after negative readings, 0–100. */
  reassuranceResponse: number;
  /** Pressure to observe customs because others do, 0–100. */
  socialConformity: number;
}

export interface PersonBirthTime {
  hour: number;
  minute: number;
  precision: "exact" | "approximate";
}

export interface PersonIdentity {
  id: PersonId;
  birthDate: CivilDate;
  /** Unknown by default; when absent, Four Pillars readings are partial. */
  birthTime?: PersonBirthTime;
  birthPlacePrecision: "unknown" | "region" | "exact";
  bloodType: BloodType;
  culturalProfile: PersonCulturalProfile;
  provenance: "generated" | "historical" | "player";
}

export interface PersonRoleReference {
  kind:
    | "rikishi"
    | "historicalRikishi"
    | "oyakata"
    | "staff"
    | "staffCandidate"
    | "gyoji"
    | "shimpan"
    | "talentCandidate"
    | "academyProspect"
    | "academyStaff"
    | "globalCupParticipant";
  roleId: Id;
  personId: PersonId;
}
