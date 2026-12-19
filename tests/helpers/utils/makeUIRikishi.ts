import type { UIRikishi } from "@/presenters/rikishi/types";

/**
 * Canonical UIRikishi fixture — the presenter-layer DTO shape, complete and
 * honest. Centralizes what used to be per-file sparse literals closed out
 * with double-casts. Every REQUIRED key of the 16 sub-DTOs is present
 * with a plausible active-maegashira value; override whatever the test
 * actually exercises. Object.assign (not spread) applies overrides so the
 * result keeps the full required shape without a terminal cast.
 */
export function makeUIRikishi(overrides: Partial<UIRikishi> = {}): UIRikishi {
  const base: UIRikishi = {
    // RikishiIdentityDTO
    id: "r1",
    shikona: "TestRikishi",
    realName: "Test Rikishi",
    heyaId: "h1",
    heyaName: "TestHeya",
    isPlayerOwned: true,
    age: 25,
    nationality: "Japan",
    origin: "Tokyo",
    height: 180,
    weight: 140,
    // RikishiRankDTO
    rank: "maegashira",
    rankLabel: "Maegashira",
    rankLabelJa: "",
    rankNumber: 1,
    division: "makuuchi",
    side: "east",
    isYokozuna: false,
    // RikishiStyleDTO
    style: "hybrid",
    styleName: "Hybrid",
    archetypeName: "All-Rounder",
    preferredGrip: "migi-yotsu",
    preferredGripDepth: "shallow",
    // RikishiStatusDTO
    isRetired: false,
    isInjured: false,
    injurySummary: "",
    condition: 70,
    motivation: 60,
    fatigue: 20,
    councilWarnings: 0,
    // RikishiBandsDTO
    powerBand: "average",
    techniqueBand: "average",
    speedBand: "average",
    balanceBand: "average",
    momentum: 0,
    careerPhase: "prime",
    ageBand: "prime",
    weightBand: "solid",
    heightBand: "average",
    // RikishiCareerDTO
    currentBashoWins: 8,
    currentBashoLosses: 7,
    currentBashoRecord: "8-7",
    kachiNokori: null,
    careerWins: 10,
    careerLosses: 5,
    careerAbsences: 0,
    careerRecord: "10-5",
    careerYusho: 0,
    consecutiveYusho: 0,
    streak: 3,
    streakLabel: "W3",
    winPercentage: 0.667,
    avgRankLabel: "Maegashira",
    // RikishiDescriptorDTO
    descriptor: {
      powerBand: "capable",
      speedBand: "capable",
      balanceBand: "capable",
      techniqueBand: "capable",
      conditionBand: "peak",
      fatigueBand: "fresh",
      momentumBand: "steady",
    },
    potentialBand: "average",
    conditionDescriptor: "in good condition",
    moraleDescriptor: "focused",
    potentialDescriptor: "solid potential",
    ageDescriptor: "in his prime",
    weightDescriptor: "solidly built",
    heightDescriptor: "average height",
    // RikishiRivalsDTO
    topRivals: [],
    // RikishiKimariteDTO
    favoredKimarite: ["yorikiri"],
    favoredKimariteDetailed: [{ kimarite: "yorikiri", percentage: 60, wins: 6 }],
    favoredKimariteDisplay: "yorikiri (60%)",
    // RikishiPersonalityDTO
    personalityTraits: [],
    // RikishiAchievementsDTO
    specialPrizes: { shukunSho: 0, kantoSho: 0, ginoSho: 0 },
    achievements: {
      kinboshiEarned: 0,
      ginboshiEarned: 0,
      kinboshiConceded: 0,
      ginboshiConceded: 0,
      mochikyukinPoints: 0,
    },
    // RikishiEconomicsDTO
    salaryBreakdown: { base: 0, kinboshiBonus: 0, total: 0 },
    totalEarnings: 0,
    cash: 0,
    retirementFund: 0,
    careerKenshoWon: 0,
    kinboshiCount: 0,
    popularity: 50,
    currentBashoEarnings: 0,
    careerEndorsements: 0,
    careerPatronage: 0,
    // RikishiVisualDTO
    hasKeshoMawashi: false,
    // RikishiCareerDataDTO
    careerHistory: [],
    milestones: [],
    citizenshipStatus: "citizen",
    yearsToNaturalization: 0,
    consecutiveStrongOzeki: 0,
    consecutiveStrongSekiwake: 0,
    weightJourney: { targetKg: 150, progressKg: 140, stalled: false, phases: [] },
    // RikishiKihakuDTO
    kihakuIsenScore: 0,
    label: "",
    // UIRikishiDTO own key
    perceivedStats: {
      strength: "B+",
      speed: "B",
      technique: "A-",
      stamina: "C",
      mental: "B",
      adaptability: "C+",
      balance: "B",
    },
  };
  return Object.assign(base, overrides);
}
