import { SeededRNG } from "@/engine/core/rng";
import { formatCivilDate, type CivilDate } from "@/engine/calendar/civilDate";
import type { PersonIdentity } from "@/engine/types/person";
import type { CulturalReading, OmikujiFortune } from "@/engine/types/uranai";
import type { CulturalActionRequest } from "@/engine/uranai/culturalActions";
import type { CulturalEffectInput } from "@/engine/uranai/effectComposer";
import type { WorldState } from "@/engine/types/world";
import { BASHO_CALENDAR } from "@/engine/calendar/calendar";
import {
  calculateDirectionalBoard,
  evaluateJourneyDirection,
  type GeoPoint,
} from "@/engine/uranai/directions";
import {
  calculateEtoProfile,
  calculateFourPillars,
  calculateNineStarKi,
  calculateRokuyo,
  calculateSukuyo,
  calculateWesternSign,
  calculateYakudoshi,
  horoscopeRankingForDate,
} from "@/engine/uranai/calculations";

const FORTUNE_TABLE: Array<[OmikujiFortune, number]> = [
  ["daikichi", 0.12],
  ["kichi", 0.24],
  ["chukichi", 0.16],
  ["shokichi", 0.16],
  ["suekichi", 0.12],
  ["kyo", 0.15],
  ["daikyo", 0.05],
];

const FORTUNE_LINES: Record<OmikujiFortune, string[]> = {
  daikichi: [
    "Great blessing: the slip points toward momentum arriving when preparation meets patience.",
    "Great blessing: a long-awaited opening is near; do not waste it through haste.",
  ],
  kichi: [
    "Blessing: steady effort attracts help from an unexpected senior.",
    "Blessing: the path improves when the stable keeps order and avoids needless risk.",
  ],
  chukichi: [
    "Middle blessing: progress is real but uneven; consistency matters more than a dramatic gesture.",
    "Middle blessing: a modest opportunity grows if it is protected from distraction.",
  ],
  shokichi: [
    "Small blessing: minor signs favor recovery, craft, and careful repetition.",
    "Small blessing: fortune is quiet; the answer is discipline rather than celebration.",
  ],
  suekichi: [
    "Future blessing: the seed is planted late, but patience may still make it flower.",
    "Future blessing: results lag behind effort; the reading counsels endurance.",
  ],
  kyo: [
    "Misfortune: the slip warns against forcing contests, travel, or confrontation today.",
    "Misfortune: care is needed with pride and timing; purification and restraint are advised.",
  ],
  daikyo: [
    "Great misfortune: the omen is severe — withdraw, purify, and rebuild before acting boldly.",
    "Great misfortune: the reading warns of overreach; protection and humility come first.",
  ],
};

export function drawOmikuji(
  seed: string,
  personId: string,
  date: CivilDate
): { fortune: OmikujiFortune; detail: string } {
  const rng = new SeededRNG(`omikuji:${seed}:${personId}:${formatCivilDate(date)}`);
  const roll = rng.next();
  let acc = 0;
  let fortune: OmikujiFortune = "suekichi";
  for (const [kind, weight] of FORTUNE_TABLE) {
    acc += weight;
    if (roll < acc) {
      fortune = kind;
      break;
    }
  }
  const lines = FORTUNE_LINES[fortune];
  return { fortune, detail: lines[rng.int(0, lines.length - 1)] };
}

function fortuneSentiment(fortune: OmikujiFortune): CulturalReading["sentiment"] {
  if (fortune === "kyo" || fortune === "daikyo") return "inauspicious";
  if (fortune === "suekichi") return "neutral";
  return "auspicious";
}

function readingBase(
  request: CulturalActionRequest,
  actionKey: string
): Omit<CulturalReading, "sentiment" | "headline" | "detail"> {
  return {
    actionKey,
    personId: request.targetPersonId,
    date: request.date,
    kind: request.kind === "consultation" ? "consultation" : "ritual",
    tradition: request.tradition,
    ritual: request.ritual,
  };
}

function omikujiReading(world: WorldState, request: CulturalActionRequest, actionKey: string) {
  const draw = drawOmikuji(world.seed, request.targetPersonId, request.date);
  const sentiment = fortuneSentiment(draw.fortune);
  const strength =
    draw.fortune === "daikichi" || draw.fortune === "daikyo"
      ? 0.7
      : draw.fortune === "kichi" || draw.fortune === "kyo"
        ? 0.5
        : 0.35;
  const inputs: CulturalEffectInput[] =
    request.kind === "ritual"
      ? [{ kind: "ritual_reassurance", strength: sentiment === "inauspicious" ? 0.25 : 0.55 }]
      : [{ kind: "consultation", strength: sentiment === "inauspicious" ? 0.25 : 0.65 }];
  if (sentiment === "auspicious") inputs.push({ kind: "auspicious_day", strength });
  if (sentiment === "inauspicious") inputs.push({ kind: "inauspicious_day", strength });
  return {
    reading: {
      ...readingBase(request, actionKey),
      fortune: draw.fortune,
      sentiment,
      headline: `Omikuji: ${draw.fortune}`,
      detail: draw.detail,
    },
    inputs,
  };
}

function horoscopeReading(
  world: WorldState,
  request: CulturalActionRequest,
  person: PersonIdentity,
  actionKey: string
) {
  const sign = calculateWesternSign(person.birthDate);
  const row = horoscopeRankingForDate(request.date, world.seed).find((r) => r.sign === sign);
  const rank = row?.rank ?? 12;
  const sentiment: CulturalReading["sentiment"] =
    rank <= 4 ? "auspicious" : rank >= 9 ? "inauspicious" : "neutral";
  const inputs: CulturalEffectInput[] = [
    { kind: "consultation", strength: sentiment === "inauspicious" ? 0.25 : 0.65 },
  ];
  if (sentiment === "auspicious")
    inputs.push({ kind: "auspicious_day", strength: rank === 1 ? 0.55 : 0.4 });
  if (sentiment === "inauspicious")
    inputs.push({ kind: "inauspicious_day", strength: rank === 12 ? 0.55 : 0.4 });
  return {
    reading: {
      ...readingBase(request, actionKey),
      westernSign: sign,
      horoscopeRank: rank,
      luckyColor: row?.luckyColor,
      luckyItem: row?.luckyItem,
      sentiment,
      headline: `${sign} ranks #${rank} today`,
      detail: `Today's broadcast-style ranking places ${sign} at #${rank}. Lucky color: ${row?.luckyColor}; lucky item: ${row?.luckyItem}.`,
    },
    inputs,
  };
}

function rokuyoReading(request: CulturalActionRequest, actionKey: string) {
  const rokuyo = calculateRokuyo(request.date);
  const sentiment: CulturalReading["sentiment"] =
    rokuyo.kind === "taian" || rokuyo.kind === "sensho"
      ? "auspicious"
      : rokuyo.kind === "butsumetsu" || rokuyo.kind === "shakku"
        ? "inauspicious"
        : "neutral";
  const inputs: CulturalEffectInput[] = [
    { kind: "consultation", strength: sentiment === "inauspicious" ? 0.25 : 0.65 },
  ];
  if (sentiment === "auspicious")
    inputs.push({ kind: "auspicious_day", strength: rokuyo.kind === "taian" ? 0.55 : 0.35 });
  if (sentiment === "inauspicious")
    inputs.push({ kind: "inauspicious_day", strength: rokuyo.kind === "butsumetsu" ? 0.55 : 0.4 });
  const note =
    rokuyo.kind === "taian"
      ? "great peace — traditionally favored for celebrations and decisive beginnings"
      : rokuyo.kind === "butsumetsu"
        ? "Buddha's death — traditionally avoided for weddings and major beginnings"
        : rokuyo.kind === "tomobiki"
          ? "pulling friends — treated cautiously around funerals, not as a competitive curse"
          : rokuyo.kind === "senbu"
            ? "mixed timing — morning and evening carry different traditional cautions"
            : rokuyo.kind === "sensho"
              ? "early victory — favorable for prompt action"
              : "red mouth — a cautionary day in the traditional cycle";
  return {
    reading: {
      ...readingBase(request, actionKey),
      rokuyo: rokuyo.kind,
      sentiment,
      headline: `Rokuyō: ${rokuyo.kind}`,
      detail: `The traditional lunar calendar marks this date as ${rokuyo.kind}: ${note}.`,
    },
    inputs,
  };
}

const CITY_COORDINATES: Record<string, GeoPoint> = {
  Tokyo: { latitude: 35.6762, longitude: 139.6503 },
  Osaka: { latitude: 34.6937, longitude: 135.5023 },
  Nagoya: { latitude: 35.1815, longitude: 136.9064 },
  Fukuoka: { latitude: 33.5904, longitude: 130.4017 },
};

function directionalSnapshot(
  world: WorldState,
  request: CulturalActionRequest,
  person: PersonIdentity
) {
  const board = calculateDirectionalBoard({ date: request.date, birthDate: person.birthDate });
  const originName = world.heyas.get(request.actorHeyaId)?.location ?? "Tokyo";
  const origin = CITY_COORDINATES[originName] ?? CITY_COORDINATES.Tokyo;
  const destinations = Array.from(
    new Set(Object.values(BASHO_CALENDAR).map((basho) => basho.location))
  )
    .filter((destination) => destination !== originName && CITY_COORDINATES[destination])
    .sort();
  const journeys = destinations.map((destination) => ({
    origin: originName,
    destination,
    ...evaluateJourneyDirection({
      origin,
      destination: CITY_COORDINATES[destination],
      date: request.date,
      birthDate: person.birthDate,
    }),
  }));
  return {
    board,
    snapshot: {
      favorableDirections: board.favorableDirections,
      cautionDirections: board.cautionDirections,
      annualCenter: board.annual.center,
      monthlyCenter: board.monthly.center,
      centralNatalStarAnnual: board.annual.centralNatalStar,
      centralNatalStarMonthly: board.monthly.centralNatalStar,
      journeys,
    },
    journeys,
    originName,
  };
}

function deterministicTraditionReading(
  world: WorldState,
  request: CulturalActionRequest,
  person: PersonIdentity,
  actionKey: string
) {
  let headline = "Traditional consultation";
  let detail = "The reading is treated as contextual guidance, not a fixed measure of ability.";
  if (request.tradition === "eto") {
    const eto = calculateEtoProfile(person.birthDate);
    headline = `Eto: year of the ${eto.modernAnimal}`;
    detail = `The public zodiac year is ${eto.modernAnimal}; the solar-term chart animal is ${eto.solarAnimal}, keeping New Year display and traditional calculation separate.`;
  } else if (request.tradition === "nineStarKi") {
    const nine = calculateNineStarKi(person.birthDate);
    const direction = directionalSnapshot(world, request, person);
    headline = `Nine Star Ki: ${nine.annualStar.number} ${nine.annualStar.color} ${nine.annualStar.element}`;
    const favorable = direction.snapshot.favorableDirections.length
      ? direction.snapshot.favorableDirections.join(", ")
      : "none this period";
    const caution = direction.snapshot.cautionDirections.length
      ? direction.snapshot.cautionDirections.join(", ")
      : "none this period";
    const travel = direction.journeys
      .map((j) => `${j.origin} → ${j.destination}: ${j.direction} (${j.verdict})`)
      .join("; ");
    detail = `Annual board center ${direction.snapshot.annualCenter}, monthly board center ${direction.snapshot.monthlyCenter}. Favorable directions: ${favorable}; caution directions: ${caution}. Regional travel texture — ${travel}. Mandatory basho travel is never optional; hōigaku here is reassurance and timing folklore, not permission, safety, or competitive prediction.`;
    return {
      reading: {
        ...readingBase(request, actionKey),
        sentiment: "neutral" as const,
        headline,
        detail,
        directional: direction.snapshot,
      },
      inputs: [{ kind: "consultation" as const, strength: 0.65 }],
    };
  } else if (request.tradition === "fourPillars") {
    const chart = calculateFourPillars({
      date: person.birthDate,
      time: person.birthTime,
      birthPlace: person.birthPlace,
    });
    headline = chart.hourPillarKnown
      ? "Four Pillars: complete chart"
      : "Four Pillars: partial chart";
    detail = `${chart.pillars.length} pillars are available. ${chart.locationPrecisionApplied ? "Birthplace solar-time correction was applied." : "No false birthplace precision is assumed."}`;
  } else if (request.tradition === "sukuyo") {
    const sukuyo = calculateSukuyo(person.birthDate);
    headline = `Sukuyō mansion: ${sukuyo.mansion}`;
    detail = `Converted to lunar ${sukuyo.lunar.month}/${sukuyo.lunar.day}${sukuyo.lunar.leap ? " (leap month)" : ""} under the Japanese JST lunisolar convention. The mansion is cultural relationship/timing texture, never a talent override.`;
  } else if (request.tradition === "yakudoshi") {
    const yaku = calculateYakudoshi(person.birthDate, request.date.year, person.sex);
    headline = yaku.phase === "none" ? "No major yakudoshi year" : `Yakudoshi: ${yaku.phase} year`;
    detail = `Traditional counted age is ${yaku.countedAge}; purification is cultural reassurance, not medical or competitive certainty.`;
  } else if (request.tradition === "bloodType") {
    headline = `Blood type folklore: ${person.bloodType}`;
    detail =
      "This is recorded strictly as social folklore and conversational belief; it does not determine objective personality or ability.";
  }
  return {
    reading: {
      ...readingBase(request, actionKey),
      sentiment: "neutral" as const,
      headline,
      detail,
    },
    inputs: [{ kind: "consultation" as const, strength: 0.65 }],
  };
}

/** Build the persistent player-visible reading and the bounded inputs it contributes. */
export function buildCulturalReading(args: {
  world: WorldState;
  request: CulturalActionRequest;
  person: PersonIdentity;
  actionKey: string;
}): { reading: CulturalReading; inputs: CulturalEffectInput[] } {
  const { world, request, person, actionKey } = args;
  if (
    request.ritual === "omikuji" ||
    request.tradition === "omikuji" ||
    request.eventKind === "omikuji"
  ) {
    return omikujiReading(world, request, actionKey);
  }
  if (request.kind === "consultation" && request.tradition === "western") {
    return horoscopeReading(world, request, person, actionKey);
  }
  if (request.kind === "consultation" && request.tradition === "rokuyo") {
    return rokuyoReading(request, actionKey);
  }
  if (request.kind === "consultation") {
    return deterministicTraditionReading(world, request, person, actionKey);
  }
  const profiles: Record<string, { name: string; strength: number; detail: string }> = {
    yakubarai: {
      name: "Yakubarai purification",
      strength: 1,
      detail:
        "A formal misfortune-averting rite. It offers culturally meaningful reassurance before a dangerous year or anxious period; it does not alter eligibility, health, or objective talent.",
    },
    oharai: {
      name: "Oharai purification",
      strength: 0.75,
      detail:
        "A purification rite focused on cleansing and reset. Its value is emotional and communal, never a medical or competitive guarantee.",
    },
    kito: {
      name: "Kitō prayer",
      strength: 0.7,
      detail:
        "A formal prayer for safety and focus. It can become a meaningful shared ritual without promising victory or protection.",
    },
    ema: {
      name: "Ema vow plaque",
      strength: 0.45,
      detail:
        "A written wish is offered on an ema plaque. The act makes hopes visible and communal while leaving outcomes uncertain.",
    },
    omamori: {
      name: "Omamori charm",
      strength: 0.6,
      detail:
        "A protective charm is received as a personal reminder of care and resolve. It is a symbol, not a physical shield.",
    },
    hamaya: {
      name: "Hamaya arrow",
      strength: 0.6,
      detail:
        "A ceremonial demon-destroying arrow is dedicated for the year ahead, marking a fresh start and warding symbolism rather than measurable protection.",
    },
    goma: {
      name: "Goma fire ritual",
      strength: 0.75,
      detail:
        "A fire ritual frames the burning away of obstacles and restless thoughts. Its effect is reflective reassurance, not supernatural certainty.",
    },
    ofuda: {
      name: "Ofuda household talisman",
      strength: 0.55,
      detail:
        "A shrine talisman is received for the stable or household as a continuing sign of respect and care, not a guarantee of safety.",
    },
  };
  const profile = profiles[request.ritual ?? "kito"] ?? profiles.kito;
  return {
    reading: {
      ...readingBase(request, actionKey),
      sentiment: "auspicious",
      headline: profile.name,
      detail: profile.detail,
    },
    inputs: [{ kind: "ritual_reassurance", strength: profile.strength }],
  };
}
