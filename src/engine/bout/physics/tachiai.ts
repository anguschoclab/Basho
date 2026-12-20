import type { SeededRNG } from "@/engine/core/rng";
import { rngFromSeed } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BashoState, BoutLogEntry } from "@/engine/types/basho";
import type { Side } from "@/engine/types/banzuke";
import type { TacticalFamily } from "@/engine/types/combat";
import {
  TACHIAI_IMPACT_VELOCITY,
  TACHIAI_JITTER_MAGNITUDE,
  HENKA_JITTER_MAGNITUDE,
  BELT_THRESHOLD_MAX,
  BELT_BIAS_DIVISOR,
  MIN_ABSOLUTE_FORCE,
  NPC_COUNTER_BONUS,
  TACHIAI_SPEED_BONUS_FACTOR,
  TACHIAI_MARGIN_DECISIVE,
  TACHIAI_MARGIN_CLEAR,
  POWER_LOG_ROUNDING,
  MATTA_CHANCE,
  DEFAULT_BELT_BIAS,
  HENKA_TECHNIQUE_THRESHOLD,
  HENKA_SPEED_THRESHOLD,
  HENKA_POWER_GAP_THRESHOLD,
  HENKA_MAX_CHANCE,
  HENKA_POWER_GAP_BASE,
  HENKA_POWER_GAP_FACTOR,
  HENKA_TECH_BASE,
  HENKA_TECH_FACTOR,
  DESPERATE_LOSS_STREAK,
  DESPERATE_BASHO_LOSSES,
  DESPERATE_HENKA_BONUS,
  HENKA_REPEAT_DEFENSE_BONUS,
  HENKA_TRICK_TECHNIQUE_SHARE,
  HENKA_TRICK_SPEED_SHARE,
  HENKA_VULNERABILITY_SCALE,
  HENKA_READ_TECHNIQUE_SCALE,
  HENKA_REACTION_SPEED_SCALE,
  HENKA_CONVERSION_SCALE,
  HENKA_SUCCESS_CAP,
  HENKA_SUCCESS_FLOOR,
  HENKA_BACKFIRE_PROB_SCALE,
  HENKA_BACKFIRE_PROB_CAP,
} from "@/constants/engine/physics";
import type { EngineStateV2, PushBattleState } from "@/engine/types/combat-spatial";
import { initBeltBattle } from "@/engine/bout/boutGrip";
import {
  stat,
  jitter,
  skillTieBreak,
  computeTachiaiPower,
  tachiaiPowerWithMatchupPenalty,
  h2hConfidence,
  sideTactic,
  type BoutContext,
} from "@/engine/bout/boutUtils";
import { getTacticProfile } from "@/engine/bout/tacticProfiles";
import { resolveCounterTacticBonus } from "@/engine/types/combat";
import { bumpEndingDiag } from "@/engine/bout/boutEndingDiag";
import { pickTerminalKimarite } from "@/engine/bout/terminalKimarite";
import type { KimariteId } from "@/engine/types/combat";

/**
 * Tactic-driven tachiai power modifiers: resolved tactic modifier plus
 * counter-tactic family bonus. Returns the additive adjustment per side.
 */
function applyTacticModifiers(
  bout: BoutContext,
  east: Rikishi,
  west: Rikishi,
  boutLog: BoutLogEntry[]
): { eastAdj: number; westAdj: number } {
  let eastAdj = 0;
  let westAdj = 0;
  for (const tacticSide of ["east", "west"] as const) {
    const tactic = sideTactic(bout, tacticSide);
    if (!tactic) continue;
    const mod = getTacticProfile(tactic).tachiaiPowerModifier;
    if (tacticSide === "east") {
      eastAdj += mod;
    } else {
      westAdj += mod;
    }

    // Counter-tactic bonus: tactic family vs opponent's dominant family
    const opponent = tacticSide === "east" ? west : east;
    if (opponent.combatProfile) {
      const counterBonus = resolveCounterTacticBonus(tactic, opponent.combatProfile);
      if (counterBonus > 0) {
        if (tacticSide === "east") eastAdj += counterBonus;
        else westAdj += counterBonus;
        boutLog.push({
          phase: "tachiai",
          clock: 0,
          data: { event: "counter_tactic_advantage", side: tacticSide, counterBonus },
        });
      }
    }
  }
  return { eastAdj, westAdj };
}

/**
 * NPC counter-tactic system activation (2.2): NPCs with counterFamily matching
 * opponent's dominant family get a counter bonus. Applies to the non-player
 * side in player bouts, and to both sides in NPC-vs-NPC bouts.
 */
function applyNpcCounterTactics(
  bout: BoutContext,
  east: Rikishi,
  west: Rikishi,
  boutLog: BoutLogEntry[]
): { eastAdj: number; westAdj: number } {
  let eastAdj = 0;
  let westAdj = 0;
  const npcSides: Side[] = bout.playerSide
    ? [bout.playerSide === "east" ? "west" : "east"]
    : ["east", "west"];
  for (const npcSide of npcSides) {
    const npc = npcSide === "east" ? east : west;
    const opponent = npcSide === "east" ? west : east;
    const npcCounterFamily = npc.combatProfile?.counterFamily;
    const opponentPrefs = opponent.combatProfile?.familyPreferences;
    if (npcCounterFamily && opponentPrefs) {
      const sorted = Object.entries(opponentPrefs).sort((a, b) => b[1] - a[1]);
      const opponentDominantFamily = sorted[0]?.[0] as TacticalFamily | undefined;
      const second = sorted[1]?.[1] ?? 0;
      if (opponentDominantFamily && (sorted[0]?.[1] ?? 0) > second) {
        if (npcCounterFamily === opponentDominantFamily) {
          const npcCounterBonus = NPC_COUNTER_BONUS;
          if (npcSide === "east") eastAdj += npcCounterBonus;
          else westAdj += npcCounterBonus;
          boutLog.push({
            phase: "tachiai",
            clock: 0,
            data: {
              event: "counter_tactic",
              side: npcSide,
              counterFamily: npcCounterFamily,
              opponentDominantFamily,
              counterBonus: npcCounterBonus,
            },
          });
        }
      }
    }
  }
  return { eastAdj, westAdj };
}

/**
 * Logs the opening-clash tachiai entry — intensity scales with how
 * decisive the initial collision was — then rolls the rare matta event.
 */
function logTachiaiClash(
  bout: BoutContext,
  east: Rikishi,
  west: Rikishi,
  tachiaiWinner: Side,
  eastPower: number,
  westPower: number,
  tachiaiType: string,
  contactPoint: string,
  speedRating: number,
  eastTachiaiBonus: number,
  westTachiaiBonus: number,
  boutLog: BoutLogEntry[]
): void {
  const tachiaiMargin = Math.abs(eastPower - westPower);
  const tachiaiIntensity =
    tachiaiMargin > TACHIAI_MARGIN_DECISIVE
      ? "decisive"
      : tachiaiMargin > TACHIAI_MARGIN_CLEAR
        ? "clear"
        : "even";
  boutLog.push({
    phase: "tachiai",
    clock: 0,
    data: {
      tachiaiWinner,
      margin: tachiaiMargin,
      intensity: tachiaiIntensity,
      eastPower: Math.round(eastPower * POWER_LOG_ROUNDING) / POWER_LOG_ROUNDING,
      westPower: Math.round(westPower * POWER_LOG_ROUNDING) / POWER_LOG_ROUNDING,
      eastArchetype: east.combatProfile?.archetype,
      westArchetype: west.combatProfile?.archetype,
      eastTachiaiBonus,
      westTachiaiBonus,
      tachiaiType,
      contactPoint,
      speedRating,
    },
  });

  // Tachiai richness (1.5): matta (false start) — rare 5% event
  // Uses separate RNG to avoid disrupting main bout RNG sequence
  const mattaRng = rngFromSeed(bout.id, "tachiai", "matta");
  if (mattaRng.next() < MATTA_CHANCE) {
    boutLog.push({
      phase: "tachiai",
      clock: 0,
      data: { event: "matta" },
    });
  }
}

/**
 * W N — spontaneous-henka probability for `npc` facing `opponent`.
 * Exported for unit testing: returns 0 unless technique>60, speed>60 and the
 * opponent is 15+ power stronger. A desperate rikishi (long losing skid or a
 * buried basho record) adds DESPERATE_HENKA_BONUS, still capped by
 * HENKA_MAX_CHANCE — "desperate times, desperate measures".
 */
export function spontaneousHenkaChance(npc: Rikishi, opponent: Rikishi): number {
  const npcTech = stat(npc, "technique");
  const npcSpeed = stat(npc, "speed");
  const opponentPower = tachiaiPowerWithMatchupPenalty(opponent, npc);
  const npcPower = tachiaiPowerWithMatchupPenalty(npc, opponent);
  const powerGap = opponentPower - npcPower;
  if (
    npcTech <= HENKA_TECHNIQUE_THRESHOLD ||
    npcSpeed <= HENKA_SPEED_THRESHOLD ||
    powerGap <= HENKA_POWER_GAP_THRESHOLD
  ) {
    return 0;
  }
  const desperate =
    (npc.currentLossStreak ?? 0) >= DESPERATE_LOSS_STREAK ||
    (npc.currentBashoLosses ?? 0) >= DESPERATE_BASHO_LOSSES;
  return Math.min(
    HENKA_MAX_CHANCE,
    (powerGap - HENKA_POWER_GAP_BASE) * HENKA_POWER_GAP_FACTOR +
      (npcTech - HENKA_TECH_BASE) * HENKA_TECH_FACTOR +
      (desperate ? DESPERATE_HENKA_BONUS : 0)
  );
}

/**
 * CR-02: Henka side resolution — explicit tactic henka (east wins ties),
 * or NPC spontaneous henka when a high-technique NPC faces a much stronger
 * opponent. Evaluated east-then-west for determinism.
 */
function resolveHenkaSide(
  rng: SeededRNG,
  bout: BoutContext,
  east: Rikishi,
  west: Rikishi,
  boutLog: BoutLogEntry[]
): Side | null {
  const eastHenka = sideTactic(bout, "east") === "HENKA";
  const westHenka = sideTactic(bout, "west") === "HENKA";
  let henkaSide: Side | null = eastHenka ? "east" : westHenka ? "west" : null;
  if (henkaSide !== null) bumpEndingDiag("henka_src_tactic");

  if (henkaSide === null) {
    const candidates: Side[] = bout.playerSide
      ? [bout.playerSide === "east" ? "west" : "east"]
      : ["east", "west"];
    for (const npcSide of candidates) {
      const npc = npcSide === "east" ? east : west;
      const opponent = npcSide === "east" ? west : east;
      const henkaChance = spontaneousHenkaChance(npc, opponent);
      if (henkaChance > 0 && rng.next() < henkaChance) {
        bumpEndingDiag("henka_src_spontaneous");
        henkaSide = npcSide as Side;
        boutLog.push({
          phase: "tachiai",
          clock: 0,
          data: { event: "npc_spontaneous_henka", attackerSide: henkaSide, henkaChance },
        });
        break;
      }
    }
  }
  return henkaSide;
}

/**
 * Attempts a henka by `henkaSide`. On success sets the resolved phase and
 * returns true (early bout termination).
 */
function attemptHenka(
  rng: SeededRNG,
  henkaSide: Side,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  boutLog: BoutLogEntry[],
  basho?: BashoState,
  boutDay = 1
): boolean {
  const trickster = henkaSide === "east" ? east : west;
  const opponent = henkaSide === "east" ? west : east;
  const repeatedHenka =
    boutDay > 1 && basho?.boutMetrics?.[trickster.id]?.lastHenkaDay === boutDay - 1;
  // High-aggression opponents overcommit → more vulnerable to henka;
  // repeating a henka on consecutive days faces heightened vigilance.
  // WS9 rescale: comparable-magnitude contest. Trick quality blends the
  // trickster's technique and speed (sidestep execution); opponent commitment
  // still aids the trick but at reduced scale. Defense blends balance with
  // the defender's own technique (reading the feint) and speed (reaction).
  const henkaScore =
    stat(trickster, "technique") * HENKA_TRICK_TECHNIQUE_SHARE +
    stat(trickster, "speed") * HENKA_TRICK_SPEED_SHARE +
    computeTachiaiPower(opponent, { henkaVulnerabilityMode: true }) * HENKA_VULNERABILITY_SCALE +
    jitter(rng, HENKA_JITTER_MAGNITUDE);
  const defenseScore =
    stat(opponent, "balance") +
    stat(opponent, "technique") * HENKA_READ_TECHNIQUE_SCALE +
    stat(opponent, "speed") * HENKA_REACTION_SPEED_SCALE +
    jitter(rng, HENKA_JITTER_MAGNITUDE) +
    (repeatedHenka ? HENKA_REPEAT_DEFENSE_BONUS : 0);

  // D13-residuals measurement-only: score-distribution census — validates
  // the scale-dead diagnosis (henkaScore ~120 vs defenseScore ~70) and sizes
  // the WS9 rescale. Margin buckets are signed: negative = defense ahead.
  {
    const margin = henkaScore - defenseScore;
    const bucket =
      margin < -30 ? "bigneg"
      : margin < 0 ? "neg"
      : margin < 20 ? "smallpos"
      : margin < 50 ? "pos"
      : "bigpos";
    bumpEndingDiag(`henka_margin_${bucket}`);
    bumpEndingDiag(`henka_score_${Math.floor(henkaScore / 20) * 20}`);
    bumpEndingDiag(`henka_defense_${Math.floor(defenseScore / 20) * 20}`);
  }

  // WS9 probability-of-margin conversion: the score contest sizes the
  // exchange, but conversion rolls against a margin-scaled probability —
  // thin-tailed jitter comparison cannot represent real execution variance.
  // rng order: margin census bumps consume nothing; the success roll comes
  // first, then (on failure, negative margins only) the backfire roll.
  const henkaMargin = henkaScore - defenseScore;
  const successProb = Math.max(
    HENKA_SUCCESS_FLOOR,
    Math.min(HENKA_SUCCESS_CAP, 0.5 + henkaMargin / HENKA_CONVERSION_SCALE)
  );
  const henkaLanded = rng.next() < successProb;

  if (henkaLanded) {
    // Spatial henka: the trickster sidesteps and the opponent's own charge
    // carries them down. Log it so the narrative can call the trick.
    boutLog.push({
      phase: "tachiai",
      clock: 0,
      data: { event: "henka_success", attackerSide: henkaSide },
    });
    bumpEndingDiag("henka_success");
    // Geometry-honest labeling: the opponent charging past onto their hands
    // (hatakikomi family), the trickster shoving the off-balance victim out
    // from behind (okuridashi), and the shoulder-slap pulldown variants are
    // distinct real endings. hatakikomi dominates — it is the common visual —
    // but is no longer hardcoded.
    const technique = pickTerminalKimarite(rng, [
      ["hatakikomi", 3.2],
      ["okuridashi", 1.6],
      ["tsukiotoshi", 0.9],
      ["okuritaoshi", 0.9],
      ["hikiotoshi", 0.7],
    ]) as KimariteId;
    st.phase = {
      tag: "resolved",
      winner: henkaSide,
      exitVector: { x: henkaSide === "east" ? 1 : -1, z: 0 },
      technique,
    };
    return true;
  }

  // Failed henka — the sidestep was read. Always log the attempt (the trick
  // is now on tape); a badly misjudged one backfires catastrophically — the
  // trickster's own momentum dumps him and the defender slaps him down.
  boutLog.push({
    phase: "tachiai",
    clock: 0,
    data: { event: "henka_failed", attackerSide: henkaSide },
  });
  const backfireProb =
    henkaMargin < 0 ? Math.min(HENKA_BACKFIRE_PROB_CAP, -henkaMargin / HENKA_BACKFIRE_PROB_SCALE) : 0;
  if (backfireProb > 0 && rng.next() < backfireProb) {
    const opponentSide: Side = henkaSide === "east" ? "west" : "east";
    boutLog.push({
      phase: "tachiai",
      clock: 0,
      data: { event: "henka_backfire", attackerSide: henkaSide },
    });
    bumpEndingDiag("henka_backfire");
    // The read sidestep leaves the trickster overextended — the defender
    // slaps or shoves them down. Same family, geometry-honest weighting.
    const backfireTechnique = pickTerminalKimarite(rng, [
      ["hatakikomi", 2.6],
      ["tsukiotoshi", 1.2],
      ["oshitaoshi", 1.0],
    ]) as KimariteId;
    st.phase = {
      tag: "resolved",
      winner: opponentSide,
      exitVector: { x: opponentSide === "east" ? 1 : -1, z: 0 },
      technique: backfireTechnique,
    };
    return true;
  }
  return false;
}

/**
 * Resolves the initial clash. May early-terminate the bout (henka) by setting
 * phase to "resolved" — callers must check for this before entering the loop.
 */
export function resolveTachiaiV2(
  rng: SeededRNG,
  bout: BoutContext,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  boutLog: BoutLogEntry[],
  basho?: BashoState
): void {
  st.phase = { tag: "tachiai", impactVelocity: TACHIAI_IMPACT_VELOCITY, contactAngle: 0 };

  // Tachiai richness (1.5): derive tachiaiType from winner's archetype
  const eastArchetype = east.combatProfile?.archetype;
  const westArchetype = west.combatProfile?.archetype;
  const eastSpeed = stat(east, "speed");
  const westSpeed = stat(west, "speed");
  const speedRating = Math.round((eastSpeed + westSpeed) / 2);

  // Tachiai power: power 50%, speed 30%, aggression 20% + jitter
  // Apply 8% penalty when opponent's style is in the rikishi's weakAgainstStyles list
  // Add h2h confidence bonus: (wins/total - 0.5)*8 when >= 3 prior meetings
  let eastPower =
    tachiaiPowerWithMatchupPenalty(east, west) +
    h2hConfidence(east, west.id) +
    jitter(rng, TACHIAI_JITTER_MAGNITUDE);
  let westPower =
    tachiaiPowerWithMatchupPenalty(west, east) +
    h2hConfidence(west, east.id) +
    jitter(rng, TACHIAI_JITTER_MAGNITUDE);

  // Apply tactic-driven tachiai power modifier to whichever side holds a
  // resolved tactic (player choice or NPC AI — symmetric per side).
  const tacticAdj = applyTacticModifiers(bout, east, west, boutLog);
  eastPower += tacticAdj.eastAdj;
  westPower += tacticAdj.westAdj;

  const npcAdj = applyNpcCounterTactics(bout, east, west, boutLog);
  eastPower += npcAdj.eastAdj;
  westPower += npcAdj.westAdj;

  // Apply body type tachiai speed bonus (5.1) — archetype bonus remains narrative-only
  const eastBodyBehavior = east.combatProfile?.bodyTypeBehavior;
  const westBodyBehavior = west.combatProfile?.bodyTypeBehavior;
  const eastTachiaiBonus = eastBodyBehavior?.tachiaiSpeedBonus ?? 0;
  const westTachiaiBonus = westBodyBehavior?.tachiaiSpeedBonus ?? 0;
  eastPower += eastTachiaiBonus * TACHIAI_SPEED_BONUS_FACTOR;
  westPower += westTachiaiBonus * TACHIAI_SPEED_BONUS_FACTOR;

  // Dead-even clash → better technician takes the inside, then seeded coin.
  const tachiaiWinner: Side =
    eastPower > westPower
      ? "east"
      : westPower > eastPower
        ? "west"
        : skillTieBreak(east, west, "technique", rng);
  st.tachiaiWinner = tachiaiWinner;

  // Tachiai richness (1.5): derive tachiaiType and contactPoint from winner's archetype
  const winnerArchetype = tachiaiWinner === "east" ? eastArchetype : westArchetype;
  const tachiaiType =
    winnerArchetype === "oshi"
      ? "head_charge"
      : winnerArchetype === "tsuppari"
        ? "tsuppari"
        : winnerArchetype === "speedster"
          ? "harite"
          : winnerArchetype === "trickster"
            ? "henka"
            : "chest_clash";
  const contactPoint =
    tachiaiType === "head_charge" || tachiaiType === "harite"
      ? "face"
      : tachiaiType === "chest_clash"
        ? "chest"
        : tachiaiType === "tsuppari"
          ? "chest"
          : "shoulder";

  // Narrative: the opening clash is always worth a line, plus the rare matta roll.
  logTachiaiClash(
    bout,
    east,
    west,
    tachiaiWinner,
    eastPower,
    westPower,
    tachiaiType,
    contactPoint,
    speedRating,
    eastTachiaiBonus,
    westTachiaiBonus,
    boutLog
  );

  const henkaSide = resolveHenkaSide(rng, bout, east, west, boutLog);
  if (
    henkaSide !== null &&
    attemptHenka(rng, henkaSide, east, west, st, boutLog, basho, bout.day ?? basho?.day ?? 1)
  ) {
    return;
  }

  // Decide push vs belt battle (biased by combatProfile)
  const eastBeltBias = east.combatProfile?.familyPreferences?.belt ?? DEFAULT_BELT_BIAS;
  const westBeltBias = west.combatProfile?.familyPreferences?.belt ?? DEFAULT_BELT_BIAS;
  const beltThreshold = Math.min(
    BELT_THRESHOLD_MAX,
    (eastBeltBias + westBeltBias) / BELT_BIAS_DIVISOR
  );
  const useBelt = rng.next() < beltThreshold;

  // Force/momentum never drop below MIN_ABSOLUTE_FORCE, so a degenerate
  // (near-zero stat) rikishi still has nonzero force — keeps escapeForceAvailable
  // and the force-differential math well-defined. Inert for normal stats
  // (eastPower/westPower are an order of magnitude above the floor).
  const eastForce = Math.max(MIN_ABSOLUTE_FORCE, eastPower);
  const westForce = Math.max(MIN_ABSOLUTE_FORCE, westPower);

  const initialPush: PushBattleState = {
    contestLine: 0,
    eastForce,
    westForce,
    eastLeadFoot: st.east.x,
    westLeadFoot: st.west.x,
    eastMomentum: eastForce,
    westMomentum: westForce,
    eastLateral: 0,
    westLateral: 0,
    eastLateralMomentum: 0,
    westLateralMomentum: 0,
    eastDriveCommitment: 0,
    westDriveCommitment: 0,
  };

  if (useBelt) {
    const belt = initBeltBattle(rng, east, west, tachiaiWinner);
    st.phase = { tag: "belt_battle", state: belt, push: initialPush };
  } else {
    st.phase = { tag: "push_battle", state: initialPush };
  }
}
