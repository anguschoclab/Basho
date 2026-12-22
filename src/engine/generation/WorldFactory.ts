/**
 * src/engine/generation/WorldFactory.ts
 * =================================================
 * World Factory (Thin Orchestrator)
 *
 * Responsibilities:
 * - Orchestrate world generation from seed
 * - Initialize factions and sponsor relationships
 * - Seed initial rivalries for narrative depth
 * - Initialize basho state
 *
 * @see HeyaFactory for heya/oyakata creation
 * @see RosterFactory for rikishi roster generation
 * @see CandidateBuilder for individual rikishi generation
 * @see TalentPoolService for candidate pool management
 * @see SponsorGenerator for sponsor generation
 * @see RivalryService for rivalry seeding
 */

import { rngFromSeed, type SeededRNG } from "@/engine/core/rng";
import { WorldState } from "@/engine/types/world";
import * as talentpool from "@/engine/generation/TalentPoolService";
import { generateInitialSponsorPool } from "@/engine/generation/SponsorGenerator";
import { createKoenkai } from "@/engine/economy/SponsorshipService";
import { mirrorKoenkaiMembershipsIntoSponsors } from "@/engine/economy/sponsorshipQueries";
import { generateHeyaBrandIdentities } from "@/engine/keshoMawashi/HeyaBrandGenerator";
import type { BashoName, BashoState } from "@/engine/types/basho";
import type { Faction, IchimonName } from "@/engine/types/economy";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
import { getBashoNumber } from "@/engine/calendar/calendar";
import { rollDohyoCondition } from "@/engine/basho/dohyo";
import { initMaezumoState } from "@/engine/basho/maezumoPrelims";
import {
  appendAttendanceDay,
  createInitialLeagueAttendanceState,
  initializeBashoAttendance,
} from "@/engine/attendance/AttendanceService";
import { createDefaultRecords } from "@/engine/history/records";
import {
  DEFAULT_START_YEAR,
  DEFAULT_START_MONTH,
  DEFAULT_START_WEEK,
  DEFAULT_START_DAY,
} from "@/constants/engine/calendar";
import { RivalryService } from "@/engine/narrative/RivalryService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { resetImpactTimestampCounter } from "@/engine/core/StateImpact";
import { createStables } from "@/engine/generation/HeyaFactory";
import { createRosters } from "@/engine/generation/RosterFactory";
import { ensureCandidatePoolState } from "@/engine/generation/CandidatePoolService";
import { generateGyoji, generateShimpan } from "@/engine/officials/GyojiService";
import { ensureWorldPersonCoverage } from "@/engine/generation/PersonIdentityService";
import { ensureWorldFamilyNetworks } from "@/engine/generation/FamilyNetworkService";
import { linkGenesisKyodai } from "@/engine/generation/GenesisKyodai";
import { ensureAvatarIdentities } from "@/engine/generation/avatarGenerator";
import { generateMyosekiMarket } from "@/engine/governance/myosekiMarket";
import { reportWorldIdIntegrity } from "@/engine/core/idIntegrity";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { Gyoji, Shimpan } from "@/engine/types/gyoji";

// Re-export factory functions for backward compatibility
export { createHeyaWithOyakata, foundStable, createStables } from "@/engine/generation/HeyaFactory";
export { createRosters } from "@/engine/generation/RosterFactory";

/**
 * Main orchestrator for world generation.
 * Creates a complete initial world state from a seed.
 *
 * Algorithm:
 * 1. Reset impact timestamp counter for deterministic simulation
 * 2. Create stables and oyakata
 * 3. Generate initial rikishi rosters
 * 4. Build world state with all components
 * 5. Generate heya brand identities
 * 6. Establish koenkai relationships
 * 7. Initialize talent pools
 * 8. Seed initial rivalries
 *
 * @param {string} seed - The seed for deterministic world generation.
 * @returns {WorldState} The complete initial world state.
 *
 * @example
 * ```ts
 * const world = generateInitialWorld("my-sumo-world");
 * console.log(world.rikishi.size); // ~860 wrestlers
 * console.log(world.heyas.size); // 45 stables
 * ```
 */
export function generateInitialWorld(seed: string): WorldState {
  // Reset impact timestamp counter for deterministic simulation
  resetImpactTimestampCounter();
  // BardEngine anti-repetition lanes are module-global keyed by rng.seed —
  // without a boundary reset, a second same-seed world in the same process
  // inherits the first world's lane, consuming extra rng draws and diverging
  // whole simulations (determinism-double-run V14-B09).
  BardEngine.resetCache();
  const worldRng = rngFromSeed(seed, "worldgen", "world");

  // 1. Create Stables
  const { heyaMap, oyakataMap } = createStables(worldRng);

  // 2. Initial Roster Generation
  const rikishiMap = createRosters(worldRng, heyaMap, oyakataMap);

  let world: WorldState = {
    id: worldRng.uuid("WD"),
    seed,
    year: DEFAULT_START_YEAR,
    week: DEFAULT_START_WEEK,
    dayIndexGlobal: 0,
    // Start in interim: preflight transitions interim → banzuke_reveal → pre_basho → active_basho.
    // currentBashoName points at the upcoming basho (hatsu) so transitions flow correctly.
    cyclePhase: "interim",
    competition: { bashoName: "hatsu", attendanceState: createInitialLeagueAttendanceState() },
    decisions: {},
    runtime: {},
    recruitment: {},
    economy: {
      factions: createInitialFactions(worldRng),
      sponsorPool: generateInitialSponsorPool(seed),
      // Elder share market: JSA-held pool + per-oyakata assignments + sekitori reserves
      myosekiMarket: generateMyosekiMarket(seed, oyakataMap, heyaMap, rikishiMap),
    },
    history: {
      ledger: [],
      awardLog: [],
      almanacSnapshots: [],
      records: createDefaultRecords(),
      globalKimariteStats: {},
      allTimeKimariteStats: {},
    },
    heyas: heyaMap,
    rikishi: rikishiMap,
    historicalRikishi: new Map(),
    activeRikishiIds: new Set(Array.from(rikishiMap.keys())),
    oyakata: oyakataMap,
    staff: new Map(),
    meta: {
      tone: "classic",
      drift: {},
    },
    narrative: { events: { version: "1.0.0", log: [], dedupe: {} } },
    playerHeyaId: Array.from(heyaMap.keys())[0],
    calendar: {
      year: DEFAULT_START_YEAR,
      month: DEFAULT_START_MONTH,
      currentWeek: DEFAULT_START_WEEK,
      currentDay: DEFAULT_START_DAY,
    },
    settings: { archiveMode: "standard" },
    training: { heyaStates: new Map() },
    // Officials: gyoji and shimpan pools for bout officiation
    gyojiPool: generateInitialGyojiPool(seed),
    shimpanPool: generateInitialShimpanPool(seed),
    // Elder share market: JSA-held pool + per-oyakata assignments + sekitori reserves
    // 2026 commercial-boom opening canon: high interest, real entering
    // streak positions, neutral trailing gate entries.
  };

  // 3. Generate Heya Brand Identities (for kesho-mawashi designs)
  world.heyaBrandIdentities = generateHeyaBrandIdentities(worldRng, world.heyas); // @world-builder

  // 4. Establish Initial Koenkai Relationships (Constitution A6)
  if (world.economy.sponsorPool) {
    for (const heya of world.heyas.values()) {
      const koenkai = createKoenkai(
        heya.id,
        world.economy.sponsorPool,
        heya.prestigeBand ?? "modest",
        worldRng,
        world.week
      );
      world.economy.sponsorPool.koenkais.set(koenkai.koenkaiId, koenkai); // @world-builder
      // Link heya to koenkai
      heya.koenkaiId = koenkai.koenkaiId; // @world-builder
      heya.koenkaiBand = koenkai.strengthBand; // @world-builder
    }
    // Genesis seats members directly into the fresh kōenkais — mirror them
    // into the owning sponsors' relationship arrays so the two-sided
    // invariant the organic paths maintain holds from day zero.
    mirrorKoenkaiMembershipsIntoSponsors(world.economy.sponsorPool); // @world-builder
  }

  // Initialize and populate talent pools — ensureTalentPoolState is pure, so
  // assign the hydrated shell explicitly, then seed the hidden reserves at
  // creation: scouting launched in weeks 1-2 must have a pipeline to reveal,
  // and the world opens mid-stream rather than with a fortnight of dead
  // pipeline. refreshAllPools stamps lastRefreshWeek at the genesis week, so
  // the first in-play refresh still fires on the week-3 cadence exactly as
  // before. The genesis weekly tick then resolves passive discovery over the
  // seeded reserves, opening with the small visible window any mid-game week
  // carries.
  world.recruitment.talentPool = talentpool.ensureTalentPoolState(world); // @world-builder
  world = resolveImpacts(world, [talentpool.refreshAllPools(world)]);
  world = resolveImpacts(world, [talentpool.tickWeekTalentPool(world)]);

  // Initialize candidate pool (NPC watchlist)
  world.recruitment.candidatePool = ensureCandidatePoolState(world); // @world-builder

  // Capture equilibrium active population target for the replacement-rate
  // controller. Genesis already fields ~590 (real-2026 distribution); the
  // target is the Σ of NPC per-heya rosterTargets so the gap controller
  // holds the population at the intended equilibrium from day one.
  let targetPop = 0;
  for (const heya of world.heyas.values()) {
    if (heya.id === world.playerHeyaId) continue;
    targetPop += getHeyaRosterTarget(heya);
  }
  world.runtime.populationTarget = targetPop; // @world-builder

  // Seed initial rivalries for narrative depth (P0-C1)
  // The returned impact must be resolved into the world — ensureRivalriesState
  // is a pure accessor, so a discarded impact leaves the seeds unapplied.
  world = resolveImpacts(world, [RivalryService.seedInitialRivalries(world)]);

  // D7 — seed established-career kyodai pairs into the genesis roster BEFORE
  // identities and family networks build, so the canonical shared-unit
  // machinery (shared parents, Mendelian blood types, one canonical home)
  // produces coherent families exactly as for intake-minted pairs.
  linkGenesisKyodai(world); // @world-builder

  // Canonical persistent birthdays/belief profiles for every generated human.
  ensureWorldPersonCoverage(world);
  ensureWorldFamilyNetworks(world);

  // Guarantee every person entity carries a v2 avatar identity — the census
  // also catches anything generation sites missed.
  ensureAvatarIdentities(world);

  // ID-integrity audit: report-only — a duplicate or dangling ID produced by
  // generation is a bug to fix, not a reason to crash world creation.
  reportWorldIdIntegrity(world, "WorldFactory");

  return world;
}

/**
 * Initialize a new Basho state.
 * Creates a fresh basho state for the given name and year.
 *
 * @param {WorldState} world - The current world state.
 * @param {BashoName} name - The basho name (e.g., "hatsu", "haru").
 * @returns {BashoState} The initialized basho state.
 *
 * @example
 * ```ts
 * const basho = initializeBasho(world, "hatsu");
 * console.log(basho.year, basho.bashoName);
 * ```
 */
export function initializeBasho(world: WorldState, name: BashoName): BashoState {
  const rng = rngFromSeed(world.seed, "basho", `${world.year}-${name}`);
  // W-J: venue clay condition — same seeded draw every init (idempotent).
  const dohyoCondition = rollDohyoCondition(
    rngFromSeed(world.seed, "dohyo", `${world.year}-${name}`),
    name
  );
  // §3 maezumo — enroll every pending shin-deshi (absent when none).
  const maezumo = initMaezumoState(world);
  const basho: BashoState = {
    id: rng.uuid("BS"),
    year: world.year,
    bashoNumber: getBashoNumber(name),
    bashoName: name,
    day: 1,
    currentDay: 1,
    matches: [],
    standings: new Map(),
    isActive: true,
    kinboshiThisBasho: {},
    dohyoCondition,
    attendance: initializeBashoAttendance(world, name),
    ...(maezumo ? { maezumo } : {}),
  };
  // Day 1 is pre-sale-heavy: finalized at basho start from entering injuries
  // and star power rather than the exact day-1 card. Immutable thereafter.
  return appendAttendanceDay(world, basho);
}

function createInitialFactions(_rng: SeededRNG): Record<string, Faction> {
  const names: IchimonName[] = ["Dewanoumi", "Nishonoseki", "Takasago", "Tokitsukaze", "Isegahama"];
  const factions: Record<string, Faction> = {};

  names.forEach((name) => {
    // Record<IchimonName, Faction> is keyed by the ichimon name — consumers
    // look up world.factions[heya.ichimon] (e.g. TrainingMath degeiko bonus).
    factions[name] = {
      id: name, // The type Faction uses IchimonName as ID internally (A6.2 compliance)
      name: `${name} Ichimon`,
      influence: 50,
      oyakataLeaderId: null,
    };
  });

  return factions;
}

/**
 * Generate the initial gyoji pool: 2 tate, 2 fuku-tate, 2 sanyaku,
 * 3 makuuchi, 3 juryo, 2 makushita = 14 gyoji total.
 */
function generateInitialGyojiPool(seed: string): Gyoji[] {
  const ranks: Gyoji["rank"][] = [
    "tate",
    "tate",
    "fuku-tate",
    "fuku-tate",
    "sanyaku",
    "sanyaku",
    "makuuchi",
    "makuuchi",
    "makuuchi",
    "juryo",
    "juryo",
    "juryo",
    "makushita",
    "makushita",
  ];
  return ranks.map((rank, i) => generateGyoji(seed, rank, i));
}

/**
 * Generate the initial shimpan pool: 10 judges.
 */
function generateInitialShimpanPool(seed: string): Shimpan[] {
  return Array.from({ length: 10 }, (_, i) => generateShimpan(seed, i));
}
