import type { Rikishi } from "@/engine/types/rikishi";
import type { SpatialBoutContext, EngineStateV2 } from "@/engine/types/combat-spatial";
import {
  PULLDOWN_OVERCOMMIT_MOMENTUM,
  PULLDOWN_OVERCOMMIT_COMMITMENT,
  PULLDOWN_COMMITMENT_DEPTH,
  TSUKITAOSHI_VICTIM_PRESSURE_BALANCE,
  OKURIGAKE_SCRAMBLE_VELOCITY,
  VICTIM_LEAN_BALANCE,
  KAKE_LEAN_BASIC,
  KAKE_LEAN_STANDARD,
  KAKE_LEAN_ADVANCED,
  KAKE_LEAN_RARE,
  KAKE_LEAN_EXTREME,
  DESPERATION_BALANCE,
  KIMARITE_AT_EDGE_BAND_M,
  KIMARITE_BALANCE_BASE,
  KIMARITE_BALANCE_COG_SCALE,
  KIMARITE_LATERAL_SIGNIFICANT_M,
  KIMARITE_LATERAL_VELOCITY_EXPOSED,
  TRIP_LOADED_LEG_FRACTION,
  STEP_LIGHT_PHASE_MIN,
  STEP_LIGHT_PHASE_MAX,
  SUSOTORI_AGILITY_FLOOR,
  SUSOTORI_RETREAT_VELOCITY_MIN,
  SUSOTORI_RETREAT_VELOCITY_MAX,
  KIMARITE_ROTATING_ANGULAR_THRESHOLD,
  KIMARITE_POWER_TIER_LOW,
  KIMARITE_POWER_TIER_ELITE,
  KIMARITE_POWER_TIER_FLOOR,
  KIMARITE_POWER_TIER_MINIMAL,
  KIMARITE_POWER_VICTIM_WEAK,
  KIMARITE_POWER_TIER_MID,
  KIMARITE_POWER_TIER_HIGH,
  KIMARITE_STAMINA_TIER_MID,
  KIMARITE_TORQUE_DOMINANCE_THRESHOLD,
  KIMARITE_OSHIDASHI_WINNER_MAX_X,
  KIMARITE_TSUKIDASHI_WINNER_MAX_X,
  KIMARITE_FORCEOUT_WINNER_MAX_X,
  KIMARITE_VICTIM_FORWARD_LEAN_COG_DEEP,
  KIMARITE_SORITE_VICTIM_EDGE_M,
  KIMARITE_SORITE_OVERCOMMIT_MOMENTUM,
  KIMARITE_UTCHARI_WINNER_EDGE_M,
  OKURI_RETREAT_EXCEEDANCE_MARGIN,
  OKURI_RETREAT_VELOCITY_FLOOR,
  OSHITAOSHI_WINDOW_LEAN_BALANCE,
  HINERI_VICTIM_LEAN_BALANCE,
  ABISETAOSHI_WINNER_FORWARD_LOAD,
  ABISETAOSHI_VICTIM_BACK_ARCH_MAX,
  TSURIDASHI_WEIGHT_DOMINANCE,
  KIMEDASHI_ESCALATION_CAP,
  KIMEDASHI_ESCALATION_EXPONENT,
  KIMEDASHI_ESCALATION_LOCK_THRESHOLD,
  ABISETAOSHI_ESCALATION_CAP,
  ABISETAOSHI_ESCALATION_EXPONENT,
  ABISETAOSHI_ARCH_START,
  ABISETAOSHI_ARCH_FULL,
} from "@/constants/engine/kimarite";
import { TAWARA_RADIUS } from "@/engine/types/combat-spatial";

/**
 * src/engine/bout/KimariteStrategyData.ts
 * =========================================
 * Exhaustive KimariteStrategy registry — all 82 official JSA techniques
 * plus 5 hi_waza (non-winning results) and 2 forfeits.
 *
 * Each entry has a pure condition() function evaluated against FinalBoutState.
 * The B+ spatial classifier (kimariteClassifier.ts) selects techniques mid-fight.
 *
 * Condition paradigms by category:
 *   kihon    — edge proximity + grip/style alignment
 *   nage     — center ring + grip + power differential
 *   kake     — technique/agility + low loser balance
 *   sori     — desperation: winner near edge with low balance, loser overcommitting
 *   hineri   — loser overcommitting forward, winner redirects
 *   tokushu  — highly situational (flanking, arm bar, lift)
 *   hi_waza  — self-inflicted endings; not selected here — classified
 *              post-resolution from the loser's terminal body state
 *              (see engine/bout/hiwaza.ts)
 *   kinjite  — foul (not selected by evaluator; pre-processed separately)
 */

export interface KimariteStrategy {
  id: string;
  name: string;
  japaneseName: string;
  category: string;
  weight: number;
  difficulty?: number;
  appliesTo?: ("push_battle" | "belt_battle" | "edge_crisis")[];
  condition: (
    w: Rikishi,
    l: Rikishi,
    ctx: SpatialBoutContext,
    st: EngineStateV2,
    wSide: "east" | "west",
    lSide: "east" | "west"
  ) => boolean;
  /** D18 state-conditional finish escalation — optional pure hook returning
   * a weight multiplier from live bout state, applied AFTER the full
   * existing multiplier stack in weightStrategies. The finish's frequency
   * keys on how deeply its physical substrate is established (the arm-lock
   * integrator for kimedashi, victim arch depth for abisetaoshi) rather
   * than the instantaneous window gate alone. Must be pure: no rng
   * consumption, no state mutation. Strategies without the hook weight
   * exactly as before. */
  stateEscalation?: (
    w: Rikishi,
    l: Rikishi,
    ctx: SpatialBoutContext,
    st: EngineStateV2,
    wSide: "east" | "west",
    lSide: "east" | "west"
  ) => number;
}

const edgeDistance = (ctx: SpatialBoutContext, side: "east" | "west") =>
  Math.max(0, TAWARA_RADIUS - Math.abs(side === "east" ? ctx.eastLeadFoot : ctx.westLeadFoot));
const atEdge = (ctx: SpatialBoutContext, side: "east" | "west") => edgeDistance(ctx, side) <= KIMARITE_AT_EDGE_BAND_M;
const nearCenter = (ctx: SpatialBoutContext, side: "east" | "west") =>
  edgeDistance(ctx, side) > KIMARITE_AT_EDGE_BAND_M;
const hasBelt = (ctx: SpatialBoutContext, side: "east" | "west") =>
  (side === "east" ? ctx.eastGrip : ctx.westGrip) !== "none" &&
  (side === "east" ? ctx.eastGrip : ctx.westGrip) !== "outside";
const noBelt = (ctx: SpatialBoutContext, side: "east" | "west") =>
  (side === "east" ? ctx.eastGrip : ctx.westGrip) === "none" ||
  (side === "east" ? ctx.eastGrip : ctx.westGrip) === "outside";
const isPusher = (r: Rikishi) => r.style === "oshi";
const forwardMomentum = (ctx: SpatialBoutContext, side: "east" | "west") => {
  const m = side === "east" ? ctx.eastMomentumX : ctx.westMomentumX;
  return side === "east" ? Math.max(0, -m) : Math.max(0, m);
};
/** Backward velocity magnitude — movement toward the fighter's own rope.
 * east's rope is at +x so backward is positive velocityX; west's is -x. */
const backwardVelocity = (ctx: SpatialBoutContext, side: "east" | "west") => {
  const m = side === "east" ? ctx.eastMomentumX : ctx.westMomentumX;
  return side === "east" ? Math.max(0, m) : Math.max(0, -m);
};
/** Victim backing out: backward velocity exceeds the winner's forward drive —
 * the disengagement appearance. In the push shared-velocity model the two are
 * equal and this never fires; in belt the loser-only retreat velocity makes it
 * exactly the victim-backpedaling state. */
const backingOut = (ctx: SpatialBoutContext, victimSide: "east" | "west", winnerSide: "east" | "west") =>
  backwardVelocity(ctx, victimSide) > OKURI_RETREAT_VELOCITY_FLOOR &&
  backwardVelocity(ctx, victimSide) > forwardMomentum(ctx, winnerSide) + OKURI_RETREAT_EXCEEDANCE_MARGIN;
const overCommitting = (ctx: SpatialBoutContext, side: "east" | "west") =>
  forwardMomentum(ctx, side) > 0;
/** Victim is overcommitted into their drive — EITHER moving forward fast
 * (instantaneous velocity channel) OR carrying integrated forward postural
 * commitment from sustained dominant driving (commitment channel). The velocity
 * channel alone structurally undersamples overcommitment: a victim driving hard
 * into firm resistance leans ever further forward while the pair barely moves. */
const driveOvercommitted = (ctx: SpatialBoutContext, side: "east" | "west") =>
  forwardMomentum(ctx, side) >= PULLDOWN_OVERCOMMIT_MOMENTUM ||
  (side === "east" ? ctx.eastDriveCommitment ?? 0 : ctx.westDriveCommitment ?? 0) >=
    PULLDOWN_OVERCOMMIT_COMMITMENT;
/** Victim's lead-leg load fraction [0,1] — weight-bearing derivation. */
const leadLegLoad = (ctx: SpatialBoutContext, side: "east" | "west") =>
  side === "east" ? ctx.eastLeadLegLoad : ctx.westLeadLegLoad;
/** Victim's step-cycle phase [0,1) — locomotion timing. */
const stepPhase = (ctx: SpatialBoutContext, side: "east" | "west") =>
  side === "east" ? ctx.eastStepPhase : ctx.westStepPhase;
/** Victim's lateral velocity magnitude — pivot/evasion motion. */
const lateralVelocity = (ctx: SpatialBoutContext, side: "east" | "west") =>
  side === "east" ? ctx.eastVelocityZ ?? 0 : ctx.westVelocityZ ?? 0;
const balance = (ctx: SpatialBoutContext, side: "east" | "west") =>
  Math.max(0, KIMARITE_BALANCE_BASE - Math.abs(side === "east" ? ctx.eastCoGOffset : ctx.westCoGOffset) * KIMARITE_BALANCE_COG_SCALE);
const desperation = (ctx: SpatialBoutContext, side: "east" | "west") => balance(ctx, side) < DESPERATION_BALANCE;

// --- 1.75D Lateral & Angular Predicates ---

/** Fighter is rotating (has angular authority this tick) */
const rotating = (ctx: SpatialBoutContext, side: "east" | "west") => {
  return side === "east"
    ? ctx.angularAdvantage > KIMARITE_ROTATING_ANGULAR_THRESHOLD
    : ctx.angularAdvantage < -KIMARITE_ROTATING_ANGULAR_THRESHOLD;
};

/** Lateral threshold crossed (significant off-axis displacement) */
const lateralThresholdCrossed = (ctx: SpatialBoutContext) => Math.abs(ctx.lateralOffsetDiff) > KIMARITE_LATERAL_SIGNIFICANT_M;

const getDepth = (st: EngineStateV2, side: "east" | "west") => {
  if (st.phase.tag === "belt_battle") {
    return side === "east" ? st.phase.state.eastDepth : st.phase.state.westDepth;
  }
  if (st.phase.tag === "edge_crisis" && st.phase.savedBelt) {
    return side === "east" ? st.phase.savedBelt.eastDepth : st.phase.savedBelt.westDepth;
  }
  return undefined;
};

const getTorque = (st: EngineStateV2, side: "east" | "west") => {
  if (st.phase.tag === "belt_battle") {
    return side === "east" ? st.phase.state.torqueEast : st.phase.state.torqueWest;
  }
  if (st.phase.tag === "edge_crisis" && st.phase.savedBelt) {
    return side === "east" ? st.phase.savedBelt.torqueEast : st.phase.savedBelt.torqueWest;
  }
  return 0;
};

// ─── KIMARITE_STRATEGIES ─────────────────────────────────────────────────────

// refactor-budget-waiver: static data registry — intentionally large, not logic
export const KIMARITE_STRATEGIES: KimariteStrategy[] = [
  // =========================================================================
  // KIHONWAZA — Basic Techniques (7)
  // =========================================================================

  {
    id: "yorikiri",
    name: "Yorikiri",
    japaneseName: "寄り切り",
    category: "kihon",
    weight: 90,
    appliesTo: ["push_battle", "belt_battle"],
    difficulty: 1,
    condition: (_w, _l, ctx, st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      atEdge(ctx, lSide) &&
      // Controlled force-out only: a victim scrambling backward at panic
      // velocity is tumbling, not being walked — the scramble states
      // belong to the trip/collapse finishes (okurigake exclusivity).
      backwardVelocity(ctx, lSide) < OKURIGAKE_SCRAMBLE_VELOCITY &&
      // Winner driving: linear momentum in push exchanges, torque advantage
      // in belt battles (belt winners have velocityX 0 — only the loser is
      // pushed backward).
      (forwardMomentum(ctx, wSide) > 0 ||
        (st.phase.tag === "belt_battle" && getTorque(st, wSide) > getTorque(st, lSide))) &&
      balance(ctx, lSide) > 0 &&
      (Math.abs(wSide === "east" ? ctx.eastLeadFoot : ctx.westLeadFoot) === undefined ||
        Math.abs(wSide === "east" ? ctx.eastLeadFoot : ctx.westLeadFoot) < KIMARITE_FORCEOUT_WINNER_MAX_X) &&
      (getDepth(st, wSide) === undefined ||
        getDepth(st, wSide) === "deep" ||
        getDepth(st, wSide) === "maemitsu" ||
        getDepth(st, wSide) === "standard"),
  },
  {
    id: "oshidashi",
    name: "Oshidashi",
    japaneseName: "押し出し",
    category: "kihon",
    weight: 85,
    appliesTo: ["push_battle"],
    difficulty: 1,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) &&
      atEdge(ctx, lSide) &&
      forwardMomentum(ctx, wSide) > 0 &&
      balance(ctx, lSide) > 0 &&
      (Math.abs(wSide === "east" ? ctx.eastLeadFoot : ctx.westLeadFoot) === undefined ||
        Math.abs(wSide === "east" ? ctx.eastLeadFoot : ctx.westLeadFoot) < KIMARITE_OSHIDASHI_WINNER_MAX_X),
  },
  {
    id: "oshitaoshi",
    name: "Oshitaoshi",
    japaneseName: "押し倒し",
    category: "kihon",
    weight: 70,
    appliesTo: ["push_battle"],
    difficulty: 2,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) &&
      isPusher(w) &&
      forwardMomentum(ctx, wSide) > 0 &&
      balance(ctx, lSide) <= OSHITAOSHI_WINDOW_LEAN_BALANCE &&
      nearCenter(ctx, lSide),
  },
  {
    id: "yoritaoshi",
    name: "Yoritaoshi",
    japaneseName: "寄り倒し",
    category: "kihon",
    weight: 72,
    appliesTo: ["belt_battle"],
    difficulty: 2,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      // Winner-momentum clause dropped — structurally dead in belt battles
      // (loser-only velocity model; the advantaged side never carries velocity).
      // The crush-down's keys: belt grip, a victim visibly buckling under the
      // drive, mid-ring geometry.
      hasBelt(ctx, wSide) &&
      balance(ctx, lSide) <= HINERI_VICTIM_LEAN_BALANCE &&
      nearCenter(ctx, lSide),
  },
  {
    id: "tsukidashi",
    name: "Tsukidashi",
    japaneseName: "突き出し",
    category: "kihon",
    weight: 60,
    difficulty: 3,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) &&
      w.stats.power >= KIMARITE_POWER_TIER_LOW &&
      atEdge(ctx, lSide) &&
      forwardMomentum(ctx, wSide) > 0 &&
      balance(ctx, lSide) > 0 &&
      (Math.abs(wSide === "east" ? ctx.eastLeadFoot : ctx.westLeadFoot) === undefined ||
        Math.abs(wSide === "east" ? ctx.eastLeadFoot : ctx.westLeadFoot) < KIMARITE_TSUKIDASHI_WINNER_MAX_X),
  },
  {
    id: "tsukitaoshi",
    name: "Tsukitaoshi",
    japaneseName: "突き倒し",
    category: "kihon",
    weight: 55,
    difficulty: 3,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) &&
      w.stats.power >= KIMARITE_POWER_TIER_LOW &&
      balance(ctx, lSide) <= TSUKITAOSHI_VICTIM_PRESSURE_BALANCE &&
      nearCenter(ctx, lSide),
  },
  {
    id: "abisetaoshi",
    name: "Abisetaoshi",
    japaneseName: "浴びせ倒し",
    category: "kihon",
    weight: 50,
    difficulty: 3,
    // Momentum clauses dropped per the census-proven structural analysis: belt
    // battles use loser-only velocity, so winner forwardMomentum is structurally
    // zero there (the original clause could never fire — zero windows in 9000+
    // evaluations) and victim positive drive is a rare reversal state. The
    // crush-down's honest keys are the belt grip (body-weight leverage), the
    // power to press, and a victim already off-balance to be crushed.
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      w.stats.power >= KIMARITE_POWER_TIER_MID &&
      balance(ctx, lSide) <= HINERI_VICTIM_LEAN_BALANCE &&
      // JSA: the winner pours his ENTIRE body weight over the victim — a
      // winner whose weight is neutral/backward cannot crush. The victim-
      // posture side is already honest (census: 97.5% weight-back, the
      // arched-backward/broken-hips state the definition names).
      leadLegLoad(ctx, wSide) >= ABISETAOSHI_WINNER_FORWARD_LOAD &&
      // JSA: the victim is arched backward like a bow — weight driven deep
      // onto the trailing leg. Upright victims being walked out belong to
      // the force-out finishes.
      leadLegLoad(ctx, lSide) <= ABISETAOSHI_VICTIM_BACK_ARCH_MAX,
    // D18: escalation keys on victim arch depth — how far the victim is
    // bent backward (negative forwardLean) — ramping through the arching
    // band. Census evidence (d18-lock-census.md): moderate arch outnumbers
    // deep arch 4:1 inside accepted windows, so the curve lifts the band
    // progressively while barely-arched victims stay near-neutral.
    stateEscalation: (_w, _l, _ctx, st, _wSide, lSide) => {
      const victimBody = lSide === "east" ? st.east : st.west;
      const arch = Math.max(0, -victimBody.forwardLean);
      const span = ABISETAOSHI_ARCH_FULL - ABISETAOSHI_ARCH_START;
      const t = Math.max(0, Math.min(1, (arch - ABISETAOSHI_ARCH_START) / span));
      return 1 + (ABISETAOSHI_ESCALATION_CAP - 1) * Math.pow(t, ABISETAOSHI_ESCALATION_EXPONENT);
    },
  },

  // =========================================================================
  // TOKUSHUWAZA — Special Techniques (19 + 2 extra = 21)
  // =========================================================================

  {
    id: "hatakikomi",
    name: "Hatakikomi",
    japaneseName: "叩き込み",
    category: "tokushu",
    weight: 80,
    difficulty: 4,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) && driveOvercommitted(ctx, lSide),
  },
  {
    id: "hikiotoshi",
    name: "Hikiotoshi",
    japaneseName: "引き落とし",
    category: "tokushu",
    weight: 65,
    difficulty: 4,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) && driveOvercommitted(ctx, lSide),
  },
  {
    id: "okuridashi",
    name: "Okuridashi",
    japaneseName: "送り出し",
    category: "tokushu",
    weight: 58,
    difficulty: 4,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      atEdge(ctx, lSide) &&
      balance(ctx, lSide) > 0 &&
      backingOut(ctx, lSide, wSide) &&
      backwardVelocity(ctx, lSide) < OKURIGAKE_SCRAMBLE_VELOCITY,
  },
  {
    id: "tsuriotoshi",
    name: "Tsuriotoshi",
    japaneseName: "吊り落とし",
    category: "tokushu",
    weight: 40,
    difficulty: 8,
    condition: (w, l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      w.stats.power >= KIMARITE_POWER_TIER_HIGH &&
      l.stats.power < KIMARITE_POWER_TIER_FLOOR &&
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE,
  },
  {
    id: "tsuridashi",
    name: "Tsuridashi",
    japaneseName: "吊り出し",
    category: "tokushu",
    weight: 38,
    difficulty: 5,
    condition: (w, l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      w.stats.power >= KIMARITE_POWER_TIER_HIGH &&
      w.stats.weight - l.stats.weight >= TSURIDASHI_WEIGHT_DOMINANCE &&
      atEdge(ctx, lSide) &&
      balance(ctx, lSide) > 0,
  },
  {
    id: "utchari",
    name: "Utchari",
    japaneseName: "打っ棄り",
    category: "tokushu",
    weight: 30,
    difficulty: 9,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      edgeDistance(ctx, wSide) <= KIMARITE_UTCHARI_WINNER_EDGE_M && driveOvercommitted(ctx, lSide),
  },
  {
    id: "okuritaoshi",
    name: "Okuritaoshi",
    japaneseName: "送り倒し",
    category: "tokushu",
    weight: 35,
    difficulty: 5,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      atEdge(ctx, lSide) && balance(ctx, lSide) <= VICTIM_LEAN_BALANCE && backingOut(ctx, lSide, wSide) &&
      backwardVelocity(ctx, lSide) < OKURIGAKE_SCRAMBLE_VELOCITY,
  },
  {
    id: "katasukashi",
    name: "Katasukashi",
    japaneseName: "肩すかし",
    category: "tokushu",
    weight: 28,
    difficulty: 6,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      driveOvercommitted(ctx, lSide) &&
      w.style !== "oshi" &&
      nearCenter(ctx, lSide),
  },
  {
    id: "sokubiotoshi",
    name: "Sokubiotoshi",
    japaneseName: "素首落とし",
    category: "tokushu",
    weight: 20,
    condition: (w, l, ctx, _st, _wSide, lSide) =>
      driveOvercommitted(ctx, lSide) && w.stats.power < l.stats.power,
  },
  {
    id: "okurigake",
    name: "Okurigake",
    japaneseName: "送り掛け",
    category: "tokushu",
    weight: 15,
    // Scramble discriminator: a controlled backward step-out keeps the legs
    // planted — nothing to trip. Only a scrambling retreat scissors the legs
    // into hookable positions. This is what makes the technique rare in reality
    // (0.08%): the plain send-out needs no such panic, the trip does.
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      atEdge(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      forwardMomentum(ctx, lSide) <= 0 &&
      w.style === "yotsu" &&
      backwardVelocity(ctx, lSide) >= OKURIGAKE_SCRAMBLE_VELOCITY,
  },
  {
    id: "okurihikiotoshi",
    name: "Okurihikiotoshi",
    japaneseName: "送り引き落とし",
    category: "tokushu",
    weight: 15,
    // The backingOut exceedance is structurally dead here (push shared-velocity
    // equality; belt battles imply winner grips) — the honest retreat signature in
    // the push model is dominance-driven backward motion over the velocity floor.
    // The rare conjunction (rope + forward-lean + no belt) is what keeps this at
    // its real-world 0.08% rarity, not the impossible exceedance.
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      atEdge(ctx, lSide) && balance(ctx, lSide) <= VICTIM_LEAN_BALANCE && noBelt(ctx, wSide) &&
      backwardVelocity(ctx, lSide) > OKURI_RETREAT_VELOCITY_FLOOR,
  },
  {
    id: "waridashi",
    name: "Waridashi",
    japaneseName: "割り出し",
    category: "tokushu",
    weight: 18,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      isPusher(w) &&
      atEdge(ctx, lSide) &&
      forwardMomentum(ctx, wSide) > 0 &&
      balance(ctx, lSide) > 0 &&
      w.stats.power >= KIMARITE_POWER_TIER_FLOOR,
  },
  {
    id: "okurinage",
    name: "Okurinage",
    japaneseName: "送り投げ",
    category: "tokushu",
    weight: 12,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      forwardMomentum(ctx, lSide) <= 0 &&
      hasBelt(ctx, wSide),
  },
  {
    id: "tsukaminage",
    name: "Tsukaminage",
    japaneseName: "つかみ投げ",
    category: "tokushu",
    weight: 10,
    difficulty: 8,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      w.stats.power >= KIMARITE_POWER_TIER_MID,
  },
  {
    id: "okuritsuridashi",
    name: "Okuritsuridashi",
    japaneseName: "送り吊り出し",
    category: "tokushu",
    weight: 8,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) && atEdge(ctx, lSide) && balance(ctx, lSide) > 0 && w.stats.power >= KIMARITE_POWER_TIER_ELITE,
  },
  {
    id: "okuritsuriotoshi",
    name: "Okuritsuriotoshi",
    japaneseName: "送り吊り落とし",
    category: "tokushu",
    weight: 6,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      w.stats.power >= KIMARITE_POWER_TIER_ELITE,
  },
  {
    id: "yobimodoshi",
    name: "Yobimodoshi",
    japaneseName: "呼び戻し",
    category: "tokushu",
    weight: 5,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      driveOvercommitted(ctx, lSide) &&
      (lSide === "east" ? ctx.eastDriveCommitment ?? 0 : ctx.westDriveCommitment ?? 0) >=
        PULLDOWN_COMMITMENT_DEPTH
  },
  {
    id: "ushiromotare",
    name: "Ushiromotare",
    japaneseName: "後ろもたれ",
    category: "tokushu",
    weight: 4,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      atEdge(ctx, lSide) && balance(ctx, lSide) > 0 && forwardMomentum(ctx, _wSide) > 0,
  },
  {
    id: "kimedashi",
    name: "Kimedashi",
    japaneseName: "極め出し",
    category: "tokushu",
    weight: 14,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) && atEdge(ctx, lSide) && balance(ctx, lSide) > 0 && w.stats.power >= KIMARITE_POWER_TIER_LOW &&
      // the arm LOCK requires inside arm control — shitate/morozashi pin the
      // victim's arms against their torso; overarm uwate grips belt/back and
      // cannot lock. Mirrors the terminal-path grip keying
      ((wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "shitate" ||
        (wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "morozashi"),
    // D18: the finish's frequency keys on how deeply the arm lock is
    // ESTABLISHED — the leaky integrator over inside-depth grip work — not
    // the instantaneous window alone. Steep curve: marginal inside work
    // stays frequency-ordered (no dishonest production), full establishment
    // dominates even yorikiri's static weight advantage.
    stateEscalation: (_w, _l, ctx, _st, wSide) => {
      const lock = wSide === "east" ? ctx.eastArmLock ?? 0 : ctx.westArmLock ?? 0;
      // Iteration-4 thresholded quadratic — see the constant docs. Below the
      // formation threshold the arm moves freely: exactly neutral, no clamp.
      if (lock <= KIMEDASHI_ESCALATION_LOCK_THRESHOLD) return 1;
      const span = 1 - KIMEDASHI_ESCALATION_LOCK_THRESHOLD;
      const t = (lock - KIMEDASHI_ESCALATION_LOCK_THRESHOLD) / span;
      return 1 + (KIMEDASHI_ESCALATION_CAP - 1) * Math.pow(t, KIMEDASHI_ESCALATION_EXPONENT);
    },
  },
  {
    id: "kimetaoshi",
    name: "Kimetaoshi",
    japaneseName: "極め倒し",
    category: "tokushu",
    weight: 12,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      w.stats.power >= KIMARITE_POWER_TIER_LOW,
  },

  // =========================================================================
  // NAGEITE — Throwing Techniques (12)
  // =========================================================================

  {
    id: "uwatenage",
    name: "Uwatenage",
    japaneseName: "上手投げ",
    category: "nage",
    weight: 85,
    appliesTo: ["belt_battle"],
    difficulty: 6,
    condition: (w, l, ctx, st, wSide, lSide) =>
      ((wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "uwate" ||
        (wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "morozashi") &&
      w.stats.power > l.stats.balance &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      nearCenter(ctx, lSide) &&
      (getTorque(st, wSide) > KIMARITE_TORQUE_DOMINANCE_THRESHOLD || rotating(ctx, wSide)),
  },
  {
    id: "sukuinage",
    name: "Sukuinage",
    japaneseName: "掬い投げ",
    category: "nage",
    weight: 65,
    difficulty: 5,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) &&
      w.stats.power >= KIMARITE_POWER_TIER_MINIMAL &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      (nearCenter(ctx, lSide) || lateralThresholdCrossed(ctx)),
  },
  {
    id: "shitatenage",
    name: "Shitatenage",
    japaneseName: "下手投げ",
    category: "nage",
    weight: 70,
    appliesTo: ["belt_battle"],
    difficulty: 6,
    condition: (w, l, ctx, _st, wSide, lSide) =>
      ((wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "shitate" ||
        (wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "morozashi") &&
      w.stats.power > l.stats.balance &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      nearCenter(ctx, lSide),
  },
  {
    id: "kotenage",
    name: "Kotenage",
    japaneseName: "小手投げ",
    category: "nage",
    weight: 55,
    difficulty: 7,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) &&
      w.stats.power >= KIMARITE_POWER_TIER_FLOOR &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      nearCenter(ctx, lSide) &&
      w.style !== "oshi" &&
      ((lSide === "east" ? ctx.eastCoGOffset : ctx.westCoGOffset) === undefined ||
        Math.abs(lSide === "east" ? ctx.eastCoGOffset : ctx.westCoGOffset) > KIMARITE_VICTIM_FORWARD_LEAN_COG_DEEP),
  },
  {
    id: "shitatedashinage",
    name: "Shitatedashinage",
    japaneseName: "下手出し投げ",
    category: "nage",
    weight: 42,
    difficulty: 6,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      (wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "shitate" &&
      overCommitting(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE,
  },
  {
    id: "uwatedashinage",
    name: "Uwatedashinage",
    japaneseName: "上手出し投げ",
    category: "nage",
    weight: 38,
    difficulty: 6,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      (wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "uwate" &&
      overCommitting(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE,
  },
  {
    id: "kubinage",
    name: "Kubinage",
    japaneseName: "首投げ",
    category: "nage",
    weight: 20,
    difficulty: 8,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) &&
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      w.stats.power >= KIMARITE_POWER_TIER_MID,
  },
  {
    id: "koshihineri",
    name: "Koshihineri",
    japaneseName: "腰捻り",
    category: "nage",
    weight: 10,
    difficulty: 7,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      w.style === "yotsu" && nearCenter(ctx, lSide) && balance(ctx, lSide) <= VICTIM_LEAN_BALANCE,
  },
  {
    id: "ipponzeoi",
    name: "Ipponzeoi",
    japaneseName: "一本背負い",
    category: "nage",
    weight: 6,
    difficulty: 9,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      overCommitting(ctx, lSide) &&
      w.style !== "oshi" &&
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE,
  },
  {
    id: "nichonage",
    name: "Nichonage",
    japaneseName: "二丁投げ",
    category: "nage",
    weight: 5,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      hasBelt(ctx, wSide) &&
      w.style === "yotsu",
  },
  {
    id: "yaguranage",
    name: "Yaguranage",
    japaneseName: "櫓投げ",
    category: "nage",
    weight: 5,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      w.stats.power >= KIMARITE_POWER_TIER_LOW,
  },
  {
    id: "kakenage",
    name: "Kakenage",
    japaneseName: "掛け投げ",
    category: "nage",
    weight: 5,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      nearCenter(ctx, lSide) && balance(ctx, lSide) <= VICTIM_LEAN_BALANCE && w.style === "yotsu",
  },

  // =========================================================================
  // HINERITE — Twisting Techniques (19)
  // =========================================================================

  {
    id: "tsukiotoshi",
    name: "Tsukiotoshi",
    japaneseName: "突き落とし",
    category: "hineri",
    weight: 75,
    appliesTo: ["push_battle"],
    difficulty: 4,
    // offAxis dropped — physically over-restrictive: the thrust-down capitalizes
    // on victim forward overextension whether or not the winner pivots laterally
    // (the JSA distinction from hatakikomi is the arm action — palm-heel thrust vs
    // slap — not the engagement geometry). The shared overcommit window is then
    // frequency-arbitrated, which correctly produces the real-world ratio.
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      noBelt(ctx, wSide) &&
      nearCenter(ctx, lSide) &&
      driveOvercommitted(ctx, lSide),
  },
  {
    id: "tottari",
    name: "Tottari",
    japaneseName: "とったり",
    category: "hineri",
    weight: 16,
    appliesTo: ["belt_battle"],
    difficulty: 7,
    // morozashi excluded: with both arms locked inside there is no free arm to
    // swing the lock — the arm-pull twist requires at least one arm uncommitted.
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      nearCenter(ctx, lSide) && balance(ctx, lSide) <= HINERI_VICTIM_LEAN_BALANCE && w.style !== "oshi" &&
      (wSide === "east" ? ctx.eastGrip : ctx.westGrip) !== "morozashi",
  },
  {
    id: "shitatehineri",
    name: "Shitatehineri",
    japaneseName: "下手捻り",
    category: "hineri",
    weight: 25,
    difficulty: 7,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      (wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "shitate" &&
      overCommitting(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      nearCenter(ctx, lSide),
  },
  {
    id: "uwatehineri",
    name: "Uwatehineri",
    japaneseName: "上手捻り",
    category: "hineri",
    weight: 22,
    difficulty: 7,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      (wSide === "east" ? ctx.eastGrip : ctx.westGrip) === "uwate" &&
      overCommitting(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      nearCenter(ctx, lSide),
  },
  {
    id: "kotehineri",
    name: "Kotehineri",
    japaneseName: "小手捻り",
    category: "hineri",
    weight: 18,
    difficulty: 5,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      // overCommitting+cog-lean replaced with the commitment channel: victims
      // driving forward never accumulate cog (instability recovers while
      // dominant), so the original conjunction was structurally near-impossible.
      // The arm-twist exploits exactly the forward investment the commitment
      // channel integrates.
      driveOvercommitted(ctx, lSide) &&
      (lSide === "east" ? ctx.eastDriveCommitment ?? 0 : ctx.westDriveCommitment ?? 0) >=
        PULLDOWN_COMMITMENT_DEPTH &&
      nearCenter(ctx, lSide),
  },
  {
    id: "amiuchi",
    name: "Amiuchi",
    japaneseName: "網打ち",
    category: "hineri",
    weight: 12,
    difficulty: 8,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      nearCenter(ctx, lSide) && balance(ctx, lSide) <= HINERI_VICTIM_LEAN_BALANCE && w.style === "yotsu",
  },
  {
    id: "kainahineri",
    name: "Kainahineri",
    japaneseName: "腕捻り",
    category: "hineri",
    weight: 12,
    difficulty: 6,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      nearCenter(ctx, lSide) && balance(ctx, lSide) <= VICTIM_LEAN_BALANCE && w.style !== "oshi",
  },
  {
    id: "zubuneri",
    name: "Zubuneri",
    japaneseName: "頭捻り",
    category: "hineri",
    weight: 6,
    difficulty: 8,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      nearCenter(ctx, lSide) && overCommitting(ctx, lSide) && balance(ctx, lSide) <= VICTIM_LEAN_BALANCE,
  },
  {
    id: "sakatottari",
    name: "Sakatottari",
    japaneseName: "逆取ったり",
    category: "hineri",
    weight: 6,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      driveOvercommitted(ctx, lSide) &&
      (lSide === "east" ? ctx.eastDriveCommitment ?? 0 : ctx.westDriveCommitment ?? 0) >=
        PULLDOWN_COMMITMENT_DEPTH &&
      nearCenter(ctx, lSide)
  },
  {
    id: "kubiotoshi",
    name: "Kubiotoshi",
    japaneseName: "首落とし",
    category: "hineri",
    weight: 6,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      driveOvercommitted(ctx, lSide) &&
      (lSide === "east" ? ctx.eastDriveCommitment ?? 0 : ctx.westDriveCommitment ?? 0) >=
        PULLDOWN_COMMITMENT_DEPTH &&
      nearCenter(ctx, lSide)
  },
  {
    id: "gasshohineri",
    name: "Gasshohineri",
    japaneseName: "合掌捻り",
    category: "hineri",
    weight: 4,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      overCommitting(ctx, lSide) &&
      nearCenter(ctx, lSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE,
  },
  {
    id: "harimanage",
    name: "Harimanage",
    japaneseName: "波離間投げ",
    category: "hineri",
    weight: 4,
    difficulty: 9,
    condition: (w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) &&
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE &&
      w.style === "yotsu" &&
      nearCenter(ctx, lSide),
  },
  {
    id: "osakate",
    name: "Osakate",
    japaneseName: "大逆手",
    category: "hineri",
    weight: 2,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      (balance(ctx, lSide) <= VICTIM_LEAN_BALANCE || driveOvercommitted(ctx, lSide)) &&
      w.style === "yotsu" && nearCenter(ctx, lSide),
  },
  {
    id: "sabaori",
    name: "Sabaori",
    japaneseName: "鯖折り",
    category: "hineri",
    weight: 2,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      hasBelt(ctx, wSide) && balance(ctx, lSide) <= VICTIM_LEAN_BALANCE && overCommitting(ctx, lSide),
  },
  {
    id: "sotokomata_hinerite",
    name: "Sotokomata",
    japaneseName: "外小股",
    category: "hineri",
    weight: 2,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      (balance(ctx, lSide) <= VICTIM_LEAN_BALANCE || driveOvercommitted(ctx, lSide)) &&
      nearCenter(ctx, lSide) && w.style !== "oshi",
  },
  {
    id: "tokkurinage",
    name: "Tokkurinage",
    japaneseName: "徳利投げ",
    category: "hineri",
    weight: 2,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      overCommitting(ctx, lSide) && nearCenter(ctx, lSide) && balance(ctx, lSide) <= VICTIM_LEAN_BALANCE,
  },
  {
    id: "makiotoshi",
    name: "Makiotoshi",
    japaneseName: "巻き落とし",
    category: "hineri",
    weight: 2,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      driveOvercommitted(ctx, lSide) &&
      (lSide === "east" ? ctx.eastDriveCommitment ?? 0 : ctx.westDriveCommitment ?? 0) >=
        PULLDOWN_COMMITMENT_DEPTH
  },
  {
    id: "uchimuso",
    name: "Uchimuso",
    japaneseName: "内無双",
    category: "hineri",
    weight: 2,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      balance(ctx, lSide) <= VICTIM_LEAN_BALANCE && w.style === "yotsu" && nearCenter(ctx, lSide),
  },
  {
    id: "sotomuso",
    name: "Sotomuso",
    japaneseName: "外無双",
    category: "hineri",
    weight: 2,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      (balance(ctx, lSide) <= VICTIM_LEAN_BALANCE || driveOvercommitted(ctx, lSide)) &&
      w.style === "yotsu" && nearCenter(ctx, lSide),
  },

  // =========================================================================
  // KAKEITE — Tripping/Leg Techniques (18)
  // =========================================================================

  {
    id: "ashitori",
    name: "Ashitori",
    japaneseName: "足取り",
    category: "kake",
    weight: 30,
    difficulty: 5,
    condition: (_w, l, ctx, _st, wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_BASIC && l.stats.stamina < KIMARITE_STAMINA_TIER_MID && nearCenter(ctx, lSide) && hasBelt(ctx, wSide),
  },
  {
    id: "sotogake",
    name: "Sotogake",
    japaneseName: "外掛け",
    category: "kake",
    weight: 28,
    difficulty: 5,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      w.style !== "oshi" && balance(ctx, lSide) < KAKE_LEAN_STANDARD && nearCenter(ctx, lSide) &&
      // the reap only works against a weight-bearing leg — an unweighted leg
      // moves freely and nothing topples. Leg-load derivation consumer
      leadLegLoad(ctx, lSide) >= TRIP_LOADED_LEG_FRACTION,
  },
  {
    id: "uchigake",
    name: "Uchigake",
    japaneseName: "内掛け",
    category: "kake",
    weight: 24,
    difficulty: 5,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      w.style !== "oshi" && balance(ctx, lSide) < KAKE_LEAN_STANDARD && nearCenter(ctx, lSide) &&
      // the reap only works against a weight-bearing leg — an unweighted leg
      // moves freely and nothing topples. Leg-load derivation consumer
      leadLegLoad(ctx, lSide) >= TRIP_LOADED_LEG_FRACTION,
  },
  {
    id: "ketaguri",
    name: "Ketaguri",
    japaneseName: "蹴手繰り",
    category: "kake",
    weight: 18,
    difficulty: 6,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      overCommitting(ctx, lSide) && balance(ctx, lSide) < KAKE_LEAN_ADVANCED && w.style !== "oshi" &&
      // the sweep lands on the advancing foot mid-stride — planted feet bear
      // the victim's weight and can't be swept. Same foot-light exposure
      // family as susotori, opposite motion direction
      stepPhase(ctx, lSide) >= STEP_LIGHT_PHASE_MIN &&
      stepPhase(ctx, lSide) <= STEP_LIGHT_PHASE_MAX,
  },
  {
    id: "watashikomi",
    name: "Watashikomi",
    japaneseName: "渡し込み",
    category: "kake",
    weight: 14,
    difficulty: 4,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_ADVANCED && hasBelt(ctx, wSide) && nearCenter(ctx, lSide),
  },
  {
    id: "kekaeshi",
    name: "Kekaeshi",
    japaneseName: "蹴返し",
    category: "kake",
    weight: 12,
    difficulty: 7,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      overCommitting(ctx, lSide) && balance(ctx, lSide) < KAKE_LEAN_ADVANCED,
  },
  {
    id: "kosotogake",
    name: "Kosotogake",
    japaneseName: "小外掛け",
    category: "kake",
    weight: 10,
    difficulty: 6,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_ADVANCED && nearCenter(ctx, lSide) && w.style !== "oshi",
  },
  {
    id: "komatasukui",
    name: "Komatasukui",
    japaneseName: "小股掬い",
    category: "kake",
    weight: 7,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_RARE && nearCenter(ctx, lSide),
  },
  {
    id: "chongake",
    name: "Chongake",
    japaneseName: "ちょん掛け",
    category: "kake",
    weight: 5,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_EXTREME && nearCenter(ctx, lSide) && w.style !== "oshi" &&
      // the instep hook twists the victim down around the hooked leg — the
      // pivot must be planted and weight-bearing; an unweighted leg slides
      // free. Same loaded-leg family as sotogake/uchigake
      leadLegLoad(ctx, lSide) >= TRIP_LOADED_LEG_FRACTION,
  },
  {
    id: "kawarigake",
    name: "Kawarigake",
    japaneseName: "河津掛け",
    category: "kake",
    weight: 4,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_EXTREME && nearCenter(ctx, lSide) && w.style === "yotsu",
  },
  {
    id: "susoharai",
    name: "Susoharai",
    japaneseName: "裾払い",
    category: "kake",
    weight: 4,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_EXTREME && atEdge(ctx, lSide) &&
      // the sweeping leg cannot swing chest-to-chest — belt grips pin the
      // attacker's hips against the victim and a foot-to-foot sweep is
      // geometrically impossible. Same loose-contact family as susotori
      noBelt(ctx, wSide) &&
      // a foot can only be swept while it is light mid-step — planted feet
      // bear weight and the sweep glances off. Step-cadence composition
      stepPhase(ctx, lSide) >= STEP_LIGHT_PHASE_MIN &&
      stepPhase(ctx, lSide) <= STEP_LIGHT_PHASE_MAX,
  },
  {
    id: "kirikaeshi",
    name: "Kirikaeshi",
    japaneseName: "切り返し",
    category: "kake",
    weight: 3,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_EXTREME && overCommitting(ctx, lSide) &&
      stepPhase(ctx, lSide) >= STEP_LIGHT_PHASE_MIN &&
      stepPhase(ctx, lSide) <= STEP_LIGHT_PHASE_MAX,
  },
  {
    id: "nimaigeri",
    name: "Nimaigeri",
    japaneseName: "二枚蹴り",
    category: "kake",
    weight: 3,
    difficulty: 7,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_EXTREME && w.style !== "oshi" &&
      // the kick-out topples the victim only when the kicked leg bears their
      // weight — an unweighted leg just displaces and the victim re-steps.
      // Same loaded-leg physics as the trip family (inverse of foot-light)
      leadLegLoad(ctx, lSide) >= TRIP_LOADED_LEG_FRACTION,
  },
  {
    id: "omata",
    name: "Omata",
    japaneseName: "大股",
    category: "kake",
    weight: 3,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      balance(ctx, lSide) < KAKE_LEAN_EXTREME && nearCenter(ctx, lSide) &&
      // the inner-thigh lift topples the victim backward over their own
      // support — only when the lifted thigh bears weight; an unweighted
      // thigh just raises and the victim re-steps. Same loaded-leg family
      leadLegLoad(ctx, lSide) >= TRIP_LOADED_LEG_FRACTION,
  },
  {
    id: "susotori",
    name: "Susotori",
    japaneseName: "裾取り",
    category: "kake",
    weight: 3,
    difficulty: 6,
    // Mobile-victim redesign (v2): the deep-lean+exposure model was
    // empirically falsified — victims in deep-lean states never move
    // laterally (the slip relieves pressure BEFORE lean deepens), so the
    // exposure conjunction was vacuous and production flatlined. Real
    // susotori picks a MOBILE retreating victim — the pick causes the
    // collapse rather than finishing an already-collapsed one. Mobility
    // self-anti-selects deep collapse, so no lean clause is needed at all.
    condition: (w, _l, ctx, _st, wSide, lSide) => atEdge(ctx, lSide) &&
      // the pick window is transient — only a fast low-diving attacker can
      // exploit mid-step exposure (interim discriminator until step cadence)
      (w.stats?.speed ?? 50) >= SUSOTORI_AGILITY_FLOOR &&
      // the ankle-grab needs a low duck — impossible chest-to-chest
      noBelt(ctx, wSide) &&
      // the victim's foot must be light mid-step: either pivoting laterally
      // (evasive slip exposes the ankle sideways) or backpedaling in the
      // controlled-retreat band — below panic-scramble speed, where tumbling
      // victims are okurigake's rear-trip niche instead
      (Math.abs(lateralVelocity(ctx, lSide)) >= KIMARITE_LATERAL_VELOCITY_EXPOSED ||
        (backwardVelocity(ctx, lSide) >= SUSOTORI_RETREAT_VELOCITY_MIN &&
          backwardVelocity(ctx, lSide) < SUSOTORI_RETREAT_VELOCITY_MAX)) &&
      // the stepping foot must be light mid-swing — planted or completing
      // feet bear the victim's weight and cannot be picked. First consumer
      // of the step-cadence substrate: stride timing the velocity channels
      // alone cannot express
      stepPhase(ctx, lSide) >= STEP_LIGHT_PHASE_MIN &&
      stepPhase(ctx, lSide) <= STEP_LIGHT_PHASE_MAX,
  },
  {
    id: "mitokorozeme",
    name: "Mitokorozeme",
    japaneseName: "三所攻め",
    category: "kake",
    weight: 2,
    difficulty: 10,
    // Triple-point attack — requires large stat differential
    condition: (w, l, ctx, _st, _wSide, lSide) =>
      w.stats.power >= KIMARITE_POWER_TIER_HIGH && l.stats.power < KIMARITE_POWER_VICTIM_WEAK && balance(ctx, lSide) < KAKE_LEAN_EXTREME,
  },
  {
    id: "kosotogari",
    name: "Kosotogari",
    japaneseName: "小外刈",
    category: "kake",
    weight: 2,
    difficulty: 6,
    condition: (w, _l, ctx, _st, _wSide, lSide) =>
      (balance(ctx, lSide) < KAKE_LEAN_EXTREME || driveOvercommitted(ctx, lSide)) &&
      nearCenter(ctx, lSide) && w.style !== "oshi",
  },
  {
    id: "tsumatori",
    name: "Tsumatori",
    japaneseName: "褄取り",
    category: "kake",
    weight: 2,
    difficulty: 6,
    condition: (_w, _l, ctx, _st, _wSide, lSide) =>
      atEdge(ctx, lSide) && balance(ctx, lSide) < KAKE_LEAN_EXTREME &&
      // the grab needs a MOVING exposed leg — the victim pivoting laterally
      // or backpedaling in the controlled-retreat band; below panic-scramble
      // speed tumbling victims are okurigake's niche. Same mobility family
      // as susotori, but a reach rather than a committed dive (no agility
      // floor, belt-compatible)
      (Math.abs(lateralVelocity(ctx, lSide)) >= KIMARITE_LATERAL_VELOCITY_EXPOSED ||
        (backwardVelocity(ctx, lSide) >= SUSOTORI_RETREAT_VELOCITY_MIN &&
          backwardVelocity(ctx, lSide) < SUSOTORI_RETREAT_VELOCITY_MAX)) &&
      // the grabbed leg must be light mid-step — a planted leg anchors the
      // victim and the grab cannot finish the fall
      stepPhase(ctx, lSide) >= STEP_LIGHT_PHASE_MIN &&
      stepPhase(ctx, lSide) <= STEP_LIGHT_PHASE_MAX,
  },

  // =========================================================================
  // SORITE — Backwards Body Drops (6)
  // All are desperate/rare: winner near edge, loser driving hard forward
  // =========================================================================

  {
    id: "izori",
    name: "Izori",
    japaneseName: "居反り",
    category: "sori",
    weight: 5,
    difficulty: 9,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      desperation(ctx, wSide) && overCommitting(ctx, lSide) && edgeDistance(ctx, lSide) <= KIMARITE_SORITE_VICTIM_EDGE_M,
  },
  {
    id: "kakezori",
    name: "Kakezori",
    japaneseName: "掛け反り",
    category: "sori",
    weight: 5,
    difficulty: 9,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      desperation(ctx, wSide) && overCommitting(ctx, lSide) && edgeDistance(ctx, lSide) <= KIMARITE_SORITE_VICTIM_EDGE_M,
  },
  {
    id: "shumokuzori",
    name: "Shumokuzori",
    japaneseName: "撞木反り",
    category: "sori",
    weight: 4,
    difficulty: 10,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      desperation(ctx, wSide) && overCommitting(ctx, lSide) && forwardMomentum(ctx, lSide) > KIMARITE_SORITE_OVERCOMMIT_MOMENTUM,
  },
  {
    id: "sototasukizori",
    name: "Sototasukizori",
    japaneseName: "外たすき反り",
    category: "sori",
    weight: 4,
    difficulty: 10,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      desperation(ctx, wSide) && overCommitting(ctx, lSide) && forwardMomentum(ctx, lSide) > KIMARITE_SORITE_OVERCOMMIT_MOMENTUM,
  },
  {
    id: "tasukizori",
    name: "Tasukizori",
    japaneseName: "たすき反り",
    category: "sori",
    weight: 4,
    difficulty: 10,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      desperation(ctx, wSide) && overCommitting(ctx, lSide) && forwardMomentum(ctx, lSide) > KIMARITE_SORITE_OVERCOMMIT_MOMENTUM,
  },
  {
    id: "tsutaezori",
    name: "Tsutaezori",
    japaneseName: "伝え反り",
    category: "sori",
    weight: 4,
    difficulty: 10,
    condition: (_w, _l, ctx, _st, wSide, lSide) =>
      desperation(ctx, wSide) &&
      overCommitting(ctx, lSide) &&
      hasBelt(ctx, lSide) &&
      edgeDistance(ctx, lSide) <= KIMARITE_SORITE_VICTIM_EDGE_M,
  },
];
// NOTE: hi_waza (isamiashi, koshikudake, tsukite, tsukihiza, fumidashi) are not
// mid-fight strategies — they are non-technique endings where the loser defeats
// themselves. They are classified post-resolution from the loser's terminal
// body state in `engine/bout/hiwaza.ts`, which `resolveBoutPhysicsImpl` invokes
// after the phase loop.
