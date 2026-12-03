import type { Id } from "@/engine/types/common";
import type { CivilDate } from "@/engine/calendar/civilDate";

export type PersonId = Id;
export type BloodType = "A" | "B" | "O" | "AB";
export type PersonSex = "male" | "female" | "unspecified";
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


export interface PersonBirthPlace {
  country: string;
  region?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  /** Standard-time UTC offset for chart conversion; not a claim about DST observance at birth. */
  timeZoneOffsetMinutes: number;
  precision: "exact" | "city" | "region" | "country";
}

export interface PersonBirthTime {
  hour: number;
  minute: number;
  precision: "exact" | "approximate";
}

export type FamilyRelationKind = "father" | "mother" | "spouse" | "child" | "sibling";

export interface FamilyRelation {
  personId: PersonId;
  relation: FamilyRelationKind;
}

export interface PersonIdentity {
  id: PersonId;
  /** Public display name for people who do not have a separate role entity. */
  displayName?: string;
  /** Canonical persistent family graph edges. Stored on both endpoints so
   * retirement or role transitions cannot orphan the relationship. */
  familyRelations?: FamilyRelation[];
  birthDate: CivilDate;
  /** Unknown by default; when absent, Four Pillars readings are partial. */
  birthTime?: PersonBirthTime;
  birthPlace: PersonBirthPlace;
  /** Coarse observer-facing precision retained separately from the intrinsic place fact. */
  birthPlacePrecision: "unknown" | "region" | "exact";
  /** Sex used only where a tradition itself is sexed (notably yakudoshi ages);
   * unspecified is honest for personnel whose public profile does not state it. */
  sex: PersonSex;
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
