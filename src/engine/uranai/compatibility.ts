import type { PersonIdentity } from "@/engine/types/person";
import { calculateEtoProfile, calculateNineStarKi, calculateSukuyo, calculateWesternSign, sukuyoRelationship } from "@/engine/uranai/calculations";

export type CompatibilityBand = "harmonious" | "supportive" | "neutral" | "challenging" | "volatile";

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

const GENERATING: Record<string, string> = { water: "wood", wood: "fire", fire: "earth", earth: "metal", metal: "water" };
const CONTROLLING: Record<string, string> = { water: "fire", fire: "metal", metal: "wood", wood: "earth", earth: "water" };
const WESTERN_ELEMENT: Record<string, "fire" | "earth" | "air" | "water"> = {
  aries: "fire", leo: "fire", sagittarius: "fire",
  taurus: "earth", virgo: "earth", capricorn: "earth",
  gemini: "air", libra: "air", aquarius: "air",
  cancer: "water", scorpio: "water", pisces: "water",
};

function band(score: number): CompatibilityBand {
  if (score >= 2) return "harmonious";
  if (score >= 0.75) return "supportive";
  if (score <= -2) return "volatile";
  if (score <= -0.75) return "challenging";
  return "neutral";
}

function bloodTypeFolklore(a: string, b: string): { delta: number; note: string } {
  if (a === b) return { delta: 0, note: `${a}-${b} same-type familiarity` };
  const pair = [a, b].sort().join("-");
  if (pair === "A-O" || pair === "AB-B") return { delta: 0.5, note: `${a}-${b} folk-complementary pairing` };
  if (pair === "A-B" || pair === "AB-O") return { delta: -0.5, note: `${a}-${b} folk-challenging pairing` };
  return { delta: 0, note: `${a}-${b} neutral folk pairing` };
}

/** Assess aishō strictly as cultural folklore and social vocabulary. */
export function assessAishoCompatibility(
  a: PersonIdentity,
  b: PersonIdentity,
  options: { includeBloodTypeFolklore?: boolean } = {}
): AishoCompatibility {
  const animalA = calculateEtoProfile(a.birthDate).solarAnimal;
  const animalB = calculateEtoProfile(b.birthDate).solarAnimal;
  const animals = ["rat","ox","tiger","rabbit","dragon","snake","horse","goat","monkey","rooster","dog","pig"];
  const diff = Math.abs(animals.indexOf(animalA) - animals.indexOf(animalB)) % 12;
  let etoDelta = 0;
  let etoNote = `${animalA}/${animalB} neutral branches`;
  if (diff === 0) { etoDelta = 0.25; etoNote = `shared ${animalA} year`; }
  else if (diff === 4 || diff === 8) { etoDelta = 1; etoNote = `${animalA}/${animalB} trine harmony`; }
  else if (diff === 6) { etoDelta = -1.25; etoNote = `${animalA}/${animalB} opposition`; }

  const nineA = calculateNineStarKi(a.birthDate).annualStar;
  const nineB = calculateNineStarKi(b.birthDate).annualStar;
  let nineDelta = nineA.element === nineB.element ? 0.25 : 0;
  let nineNote = nineA.element === nineB.element ? `shared ${nineA.element} star element` : "no strong elemental relation";
  if (GENERATING[nineA.element] === nineB.element || GENERATING[nineB.element] === nineA.element) {
    nineDelta = 0.75;
    nineNote = `${nineA.element}/${nineB.element} generating cycle`;
  } else if (CONTROLLING[nineA.element] === nineB.element || CONTROLLING[nineB.element] === nineA.element) {
    nineDelta = -0.75;
    nineNote = `${nineA.element}/${nineB.element} controlling cycle`;
  }

  const signA = calculateWesternSign(a.birthDate);
  const signB = calculateWesternSign(b.birthDate);
  const elementA = WESTERN_ELEMENT[signA];
  const elementB = WESTERN_ELEMENT[signB];
  const westernHarmony =
    signA === signB || elementA === elementB ||
    ((elementA === "fire" || elementA === "air") && (elementB === "fire" || elementB === "air")) ||
    ((elementA === "earth" || elementA === "water") && (elementB === "earth" || elementB === "water"));
  const westernDelta = signA === signB ? 0.75 : westernHarmony ? 0.5 : -0.25;
  const westernNote = signA === signB ? `shared ${signA}` : westernHarmony ? `${signA}/${signB} sympathetic elements` : `${signA}/${signB} contrasting elements`;


  const sukuyoA = calculateSukuyo(a.birthDate).mansionInfo;
  const sukuyoB = calculateSukuyo(b.birthDate).mansionInfo;
  const ab = sukuyoRelationship(sukuyoA, sukuyoB);
  const ba = sukuyoRelationship(sukuyoB, sukuyoA);
  const sukuyoDelta =
    ab.family === "eishin" ? 0.75 :
    ab.family === "mei" ? 0.4 :
    ab.family === "yusui" ? 0.25 :
    ab.family === "gyotai" ? 0 :
    ab.family === "kisei" ? -0.15 : -0.5;
  const sukuyoNote = `${sukuyoA.han}/${sukuyoB.han}: A→B ${ab.role}, B→A ${ba.role}, ${ab.family}/${ab.distanceBand}; directional folklore, not a relationship verdict`;

  let score = etoDelta + nineDelta + westernDelta + sukuyoDelta;
  let bloodNote: string | undefined;
  if (options.includeBloodTypeFolklore) {
    const blood = bloodTypeFolklore(a.bloodType, b.bloodType);
    score += blood.delta;
    bloodNote = `${blood.note}; blood type is social folklore, not objective personality`;
  }

  const rounded = Math.round(score * 100) / 100;
  return {
    score: rounded,
    band: band(rounded),
    dimensions: { eto: etoNote, nineStarKi: nineNote, western: westernNote, sukuyo: sukuyoNote, bloodType: bloodNote },
    explanation: `Traditional compatibility folklore reads this pairing as ${band(rounded)} (${etoNote}; ${nineNote}; ${westernNote}; ${sukuyoNote}${bloodNote ? `; ${bloodNote}` : ""}). It is cultural vocabulary only and never an objective ability or personality judgment.`,
    objectiveAbilityEffect: false,
  };
}
