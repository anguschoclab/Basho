import type { PersonIdentity } from "@/engine/types/person";
import {
  calculateEtoProfile,
  calculateNineStarKi,
  calculateSukuyo,
  calculateWesternSign,
  sukuyoRelationship,
  type SukuyoMansion,
  type SukuyoRelationship,
} from "@/engine/uranai/calculations";

export type CompatibilityBand =
  "harmonious" | "supportive" | "neutral" | "challenging" | "volatile";

export interface AishoCompatibility {
  score: number;
  band: CompatibilityBand;
  dimensions: {
    eto: string;
    nineStarKi: string;
    western: string;
    sukuyo: string;
    bloodType?: string;
  };
  explanation: string;
  /** Astrology never rewrites talent, health, eligibility, or objective personality. */
  objectiveAbilityEffect: false;
}

export interface AishoCompatibilityScore {
  score: number;
  band: CompatibilityBand;
  mansionA: SukuyoMansion;
  mansionB: SukuyoMansion;
  ab: SukuyoRelationship;
  ba: SukuyoRelationship;
}

const GENERATING: Record<string, string> = {
  water: "wood",
  wood: "fire",
  fire: "earth",
  earth: "metal",
  metal: "water",
};
const CONTROLLING: Record<string, string> = {
  water: "fire",
  fire: "metal",
  metal: "wood",
  wood: "earth",
  earth: "water",
};
const WESTERN_ELEMENT: Record<string, "fire" | "earth" | "air" | "water"> = {
  aries: "fire",
  leo: "fire",
  sagittarius: "fire",
  taurus: "earth",
  virgo: "earth",
  capricorn: "earth",
  gemini: "air",
  libra: "air",
  aquarius: "air",
  cancer: "water",
  scorpio: "water",
  pisces: "water",
};
const ANIMALS = [
  "rat",
  "ox",
  "tiger",
  "rabbit",
  "dragon",
  "snake",
  "horse",
  "goat",
  "monkey",
  "rooster",
  "dog",
  "pig",
];

function band(score: number): CompatibilityBand {
  if (score >= 2) return "harmonious";
  if (score >= 0.75) return "supportive";
  if (score <= -2) return "volatile";
  if (score <= -0.75) return "challenging";
  return "neutral";
}

function bloodTypeDelta(a: string, b: string): number {
  if (a === b) return 0;
  const pair = [a, b].sort().join("-");
  if (pair === "A-O" || pair === "AB-B") return 0.5;
  if (pair === "A-B" || pair === "AB-O") return -0.5;
  return 0;
}

function bloodTypeNote(a: string, b: string): string {
  if (a === b) return `${a}-${b} same-type familiarity`;
  const pair = [a, b].sort().join("-");
  if (pair === "A-O" || pair === "AB-B") return `${a}-${b} folk-complementary pairing`;
  if (pair === "A-B" || pair === "AB-O") return `${a}-${b} folk-challenging pairing`;
  return `${a}-${b} neutral folk pairing`;
}

interface PersonCompatibilityProfile {
  birthDate: { year: number; month: number; day: number };
  animal: string;
  nineElement: string;
  westernSign: keyof typeof WESTERN_ELEMENT;
  westernElement: "fire" | "earth" | "air" | "water";
  mansionInfo: SukuyoMansion;
}

const compatibilityProfiles = new WeakMap<PersonIdentity, PersonCompatibilityProfile>();
const pairScoreCache = new WeakMap<
  PersonIdentity,
  WeakMap<
    PersonIdentity,
    { withBlood?: AishoCompatibilityScore; withoutBlood?: AishoCompatibilityScore }
  >
>();

function compatibilityProfile(person: PersonIdentity): PersonCompatibilityProfile {
  const cached = compatibilityProfiles.get(person);
  const birthDate = person.birthDate;
  if (
    cached &&
    cached.birthDate.year === birthDate.year &&
    cached.birthDate.month === birthDate.month &&
    cached.birthDate.day === birthDate.day
  ) {
    return cached;
  }
  const westernSign = calculateWesternSign(birthDate) as keyof typeof WESTERN_ELEMENT;
  const profile: PersonCompatibilityProfile = {
    birthDate: { year: birthDate.year, month: birthDate.month, day: birthDate.day },
    animal: calculateEtoProfile(birthDate).solarAnimal,
    nineElement: calculateNineStarKi(birthDate).annualStar.element,
    westernSign,
    westernElement: WESTERN_ELEMENT[westernSign],
    mansionInfo: calculateSukuyo(birthDate).mansionInfo,
  };
  compatibilityProfiles.set(person, profile);
  return profile;
}

interface PairEvaluation extends AishoCompatibilityScore {
  etoRelation: "shared" | "trine" | "opposition" | "neutral";
  nineRelation: "shared" | "generating" | "controlling" | "neutral";
  westernRelation: "shared" | "sympathetic" | "contrasting";
  animalA: string;
  animalB: string;
  nineElementA: string;
  nineElementB: string;
  westernSignA: keyof typeof WESTERN_ELEMENT;
  westernSignB: keyof typeof WESTERN_ELEMENT;
  bloodNote?: string;
}

function evaluatePair(
  a: PersonIdentity,
  b: PersonIdentity,
  options: { includeBloodTypeFolklore?: boolean }
): PairEvaluation {
  const profileA = compatibilityProfile(a);
  const profileB = compatibilityProfile(b);

  const diff = Math.abs(ANIMALS.indexOf(profileA.animal) - ANIMALS.indexOf(profileB.animal)) % 12;
  let etoDelta = 0;
  let etoRelation: PairEvaluation["etoRelation"] = "neutral";
  if (diff === 0) {
    etoDelta = 0.25;
    etoRelation = "shared";
  } else if (diff === 4 || diff === 8) {
    etoDelta = 1;
    etoRelation = "trine";
  } else if (diff === 6) {
    etoDelta = -1.25;
    etoRelation = "opposition";
  }

  let nineDelta = profileA.nineElement === profileB.nineElement ? 0.25 : 0;
  let nineRelation: PairEvaluation["nineRelation"] =
    profileA.nineElement === profileB.nineElement ? "shared" : "neutral";
  if (
    GENERATING[profileA.nineElement] === profileB.nineElement ||
    GENERATING[profileB.nineElement] === profileA.nineElement
  ) {
    nineDelta = 0.75;
    nineRelation = "generating";
  } else if (
    CONTROLLING[profileA.nineElement] === profileB.nineElement ||
    CONTROLLING[profileB.nineElement] === profileA.nineElement
  ) {
    nineDelta = -0.75;
    nineRelation = "controlling";
  }

  const westernHarmony =
    profileA.westernSign === profileB.westernSign ||
    profileA.westernElement === profileB.westernElement ||
    ((profileA.westernElement === "fire" || profileA.westernElement === "air") &&
      (profileB.westernElement === "fire" || profileB.westernElement === "air")) ||
    ((profileA.westernElement === "earth" || profileA.westernElement === "water") &&
      (profileB.westernElement === "earth" || profileB.westernElement === "water"));
  const westernDelta =
    profileA.westernSign === profileB.westernSign ? 0.75 : westernHarmony ? 0.5 : -0.25;
  const westernRelation: PairEvaluation["westernRelation"] =
    profileA.westernSign === profileB.westernSign
      ? "shared"
      : westernHarmony
        ? "sympathetic"
        : "contrasting";

  const ab = sukuyoRelationship(profileA.mansionInfo, profileB.mansionInfo);
  const ba = sukuyoRelationship(profileB.mansionInfo, profileA.mansionInfo);
  const sukuyoDelta =
    ab.family === "eishin"
      ? 0.75
      : ab.family === "mei"
        ? 0.4
        : ab.family === "yusui"
          ? 0.25
          : ab.family === "gyotai"
            ? 0
            : ab.family === "kisei"
              ? -0.15
              : -0.5;

  let score = etoDelta + nineDelta + westernDelta + sukuyoDelta;
  let bloodNote: string | undefined;
  if (options.includeBloodTypeFolklore) {
    score += bloodTypeDelta(a.bloodType, b.bloodType);
    bloodNote = `${bloodTypeNote(a.bloodType, b.bloodType)}; blood type is social folklore, not objective personality`;
  }

  const rounded = Math.round(score * 100) / 100;
  return {
    score: rounded,
    band: band(rounded),
    mansionA: profileA.mansionInfo,
    mansionB: profileB.mansionInfo,
    ab,
    ba,
    etoRelation,
    nineRelation,
    westernRelation,
    animalA: profileA.animal,
    animalB: profileB.animal,
    nineElementA: profileA.nineElement,
    nineElementB: profileB.nineElement,
    westernSignA: profileA.westernSign,
    westernSignB: profileB.westernSign,
    bloodNote,
  };
}

/** Narrative-free pair scorer for weekly interaction hot paths. */
export function scoreAishoCompatibility(
  a: PersonIdentity,
  b: PersonIdentity,
  options: { includeBloodTypeFolklore?: boolean } = {}
): AishoCompatibilityScore {
  const [first, second] = a.id <= b.id ? [a, b] : [b, a];
  let inner = pairScoreCache.get(first);
  if (!inner) {
    inner = new WeakMap();
    pairScoreCache.set(first, inner);
  }
  let entry = inner.get(second);
  if (!entry) {
    entry = {};
    inner.set(second, entry);
  }
  const cacheKey = options.includeBloodTypeFolklore ? "withBlood" : "withoutBlood";
  const cached = entry[cacheKey];
  if (cached) {
    if (a === first) return cached;
    return {
      score: cached.score,
      band: cached.band,
      mansionA: cached.mansionB,
      mansionB: cached.mansionA,
      ab: cached.ba,
      ba: cached.ab,
    };
  }

  const evaluation = evaluatePair(first, second, options);
  const score = {
    score: evaluation.score,
    band: evaluation.band,
    mansionA: evaluation.mansionA,
    mansionB: evaluation.mansionB,
    ab: evaluation.ab,
    ba: evaluation.ba,
  };
  entry[cacheKey] = score;
  if (a === first) return score;
  return {
    score: score.score,
    band: score.band,
    mansionA: score.mansionB,
    mansionB: score.mansionA,
    ab: score.ba,
    ba: score.ab,
  };
}

/** Assess aishō strictly as cultural folklore and social vocabulary. */
export function assessAishoCompatibility(
  a: PersonIdentity,
  b: PersonIdentity,
  options: { includeBloodTypeFolklore?: boolean } = {}
): AishoCompatibility {
  const evaluation = evaluatePair(a, b, options);
  const etoNote =
    evaluation.etoRelation === "shared"
      ? `shared ${evaluation.animalA} year`
      : evaluation.etoRelation === "trine"
        ? `${evaluation.animalA}/${evaluation.animalB} trine harmony`
        : evaluation.etoRelation === "opposition"
          ? `${evaluation.animalA}/${evaluation.animalB} opposition`
          : `${evaluation.animalA}/${evaluation.animalB} neutral branches`;
  const nineNote =
    evaluation.nineRelation === "shared"
      ? `shared ${evaluation.nineElementA} star element`
      : evaluation.nineRelation === "generating"
        ? `${evaluation.nineElementA}/${evaluation.nineElementB} generating cycle`
        : evaluation.nineRelation === "controlling"
          ? `${evaluation.nineElementA}/${evaluation.nineElementB} controlling cycle`
          : "no strong elemental relation";
  const westernNote =
    evaluation.westernRelation === "shared"
      ? `shared ${evaluation.westernSignA}`
      : evaluation.westernRelation === "sympathetic"
        ? `${evaluation.westernSignA}/${evaluation.westernSignB} sympathetic elements`
        : `${evaluation.westernSignA}/${evaluation.westernSignB} contrasting elements`;
  const sukuyoNote = `${evaluation.mansionA.han}/${evaluation.mansionB.han}: A→B ${evaluation.ab.role}, B→A ${evaluation.ba.role}, ${evaluation.ab.family}/${evaluation.ab.distanceBand}; directional folklore, not a relationship verdict`;

  return {
    score: evaluation.score,
    band: evaluation.band,
    dimensions: {
      eto: etoNote,
      nineStarKi: nineNote,
      western: westernNote,
      sukuyo: sukuyoNote,
      bloodType: evaluation.bloodNote,
    },
    explanation: `Traditional compatibility folklore reads this pairing as ${evaluation.band} (${etoNote}; ${nineNote}; ${westernNote}; ${sukuyoNote}${evaluation.bloodNote ? `; ${evaluation.bloodNote}` : ""}). It is cultural vocabulary only and never an objective ability or personality judgment.`,
    objectiveAbilityEffect: false,
  };
}
