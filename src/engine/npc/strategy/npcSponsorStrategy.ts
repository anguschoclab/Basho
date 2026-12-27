/**
 * npcSponsorStrategy.ts — per-archetype NPC sponsor recruitment strategies.
 *
 * One `SponsorStrategy` per `OyakataArchetype` (traditionalist … indulgent), each
 * tuning the shared `evaluateSponsorRecruitmentCommon` helper via a
 * `SponsorRecruitmentConfig`. `getSponsorStrategy(archetype)` is the lookup —
 * unknown archetypes fall back to `DefaultSponsorStrategy`.
 */
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { OyakataArchetype } from "@/engine/types/oyakata";
import {
  evaluateSponsorRecruitmentCommon,
  type SponsorRecruitmentConfig,
  type SponsorFilterOptions,
} from "@/engine/npc/strategy/npcSponsorStrategyHelpers";
import type { StateImpact } from "@/engine/core/StateImpact";
import {
  TRAIT_AMBITION_HIGH_THRESHOLD,
  TRAIT_RISK_HIGH_THRESHOLD,
  TRAIT_PATIENCE_THRESHOLD,
  RELATIONSHIP_STRENGTH_DEFAULT,
  RELATIONSHIP_STRENGTH_PUBLICITY_HAWK,
  RELATIONSHIP_STRENGTH_RISK_TAKER,
  RELATIONSHIP_STRENGTH_TRADITIONALIST,
  RELATIONSHIP_STRENGTH_NEPOSTIST,
  RELATIONSHIP_STRENGTH_SCIENTIST,
  RECRUITMENT_THRESHOLD_CONSERVATIVE,
  RECRUITMENT_THRESHOLD_RISK_TAKER,
  RECRUITMENT_THRESHOLD_TRADITIONALIST,
  RECRUITMENT_THRESHOLD_NEPOSTIST,
  RECRUITMENT_THRESHOLD_SCIENTIST,
} from "@/constants/engine/npcStrategy";
import {
  RUNWAY_THRESHOLD_DEFAULT,
  RUNWAY_THRESHOLD_PUBLICITY_HAWK,
  RUNWAY_THRESHOLD_GAMBLER,
  RUNWAY_THRESHOLD_TRADITIONALIST,
  RUNWAY_THRESHOLD_NEPOSTIST,
} from "@/constants/engine/economic";

interface SponsorStrategy {
  /** The archetype's recruitment configuration — extracted so the weekly
   *  cognition path can dry-evaluate the identical heuristics without the
   *  monthly execution wrapper (L2 convergence). */
  buildConfig: (oyakata: Oyakata) => SponsorRecruitmentConfig;
  evaluateSponsorRecruitment: (world: WorldState, heya: Heya, oyakata: Oyakata) => StateImpact;
}

// @keep-export DefaultSponsorStrategy — live via same-file/dispatch call or public API contract
export const DefaultSponsorStrategy: SponsorStrategy = {
  buildConfig(oyakata) {
    const isAmbitious = oyakata.traits.starBias > TRAIT_AMBITION_HIGH_THRESHOLD;
    const isPublicityHawk = oyakata.quirks.includes("media_operator");
    const isNepotist = oyakata.quirks.includes("nepotist");
    const isRiskTaker = oyakata.traits.riskTolerance > TRAIT_RISK_HIGH_THRESHOLD;

    let recruitmentThreshold =
      isAmbitious && isPublicityHawk
        ? RECRUITMENT_THRESHOLD_CONSERVATIVE
        : isAmbitious
          ? RECRUITMENT_THRESHOLD_CONSERVATIVE - 1
          : RECRUITMENT_THRESHOLD_CONSERVATIVE - 2;
    if (oyakata.traits.patience > TRAIT_PATIENCE_THRESHOLD) {
      recruitmentThreshold = Math.max(
        RECRUITMENT_THRESHOLD_CONSERVATIVE - 2,
        recruitmentThreshold - 1
      );
    }

    if (oyakata.mood === "anxious") {
      recruitmentThreshold = Math.max(1, recruitmentThreshold - 1);
    } else if (oyakata.mood === "obsessed") {
      recruitmentThreshold += 1;
    }

    const filterOptions: SponsorFilterOptions = {
      excludeTiers: ["T0"],
    };

    if (isRiskTaker) {
      filterOptions.includeTiers = ["T5", "T4", "T3", "T2", "T1"];
    } else {
      filterOptions.includeTiers = ["T3", "T2", "T1"];
    }

    return {

      runwayThreshold: RUNWAY_THRESHOLD_DEFAULT,
      recruitmentThreshold,
      relationshipStrength: RELATIONSHIP_STRENGTH_DEFAULT,
      filterOptions,
      getReasoning: () =>
        isPublicityHawk
          ? "Publicity-focused oyakata recruited sponsor for media exposure"
          : isAmbitious
            ? "Ambitious oyakata recruited sponsor to expand network"
            : isNepotist
              ? "Nepotist oyakata recruited sponsor for network connections"
              : "Standard sponsor recruitment",
    };
  },
  evaluateSponsorRecruitment(world, heya, oyakata) {
    return evaluateSponsorRecruitmentCommon(world, heya, oyakata, this.buildConfig(oyakata));
  },
};

// @keep-export TraditionalistSponsorStrategy — live via same-file/dispatch call or public API contract
export const TraditionalistSponsorStrategy: SponsorStrategy = {
  buildConfig(oyakata) {
    const isPublicityHawk = oyakata.quirks.includes("media_operator");
    const recruitmentThreshold = isPublicityHawk
      ? RECRUITMENT_THRESHOLD_TRADITIONALIST + 1
      : RECRUITMENT_THRESHOLD_TRADITIONALIST;

    return {

      runwayThreshold: RUNWAY_THRESHOLD_PUBLICITY_HAWK,
      recruitmentThreshold,
      relationshipStrength: RELATIONSHIP_STRENGTH_PUBLICITY_HAWK,
      filterOptions: {
        excludeTiers: ["T0", "T5"],
      },
      getReasoning: () => "Traditionalist recruited established sponsor for long-term partnership",
    };
  },
  evaluateSponsorRecruitment(world, heya, oyakata) {
    return evaluateSponsorRecruitmentCommon(world, heya, oyakata, this.buildConfig(oyakata));
  },
};

// @keep-export ScientistSponsorStrategy — live via same-file/dispatch call or public API contract
export const ScientistSponsorStrategy: SponsorStrategy = {
  buildConfig() {
    return {

      runwayThreshold: RUNWAY_THRESHOLD_DEFAULT,
      recruitmentThreshold: RECRUITMENT_THRESHOLD_SCIENTIST,
      relationshipStrength: RELATIONSHIP_STRENGTH_SCIENTIST,
      filterOptions: {
        excludeTiers: ["T0"],
      },
      getReasoning: () => "Scientist recruited sponsor for research and training benefits",
    };
  },
  evaluateSponsorRecruitment(world, heya, oyakata) {
    return evaluateSponsorRecruitmentCommon(world, heya, oyakata, this.buildConfig(oyakata));
  },
};

// @keep-export GamblerSponsorStrategy — live via same-file/dispatch call or public API contract
export const GamblerSponsorStrategy: SponsorStrategy = {
  buildConfig(oyakata) {
    const isRiskTaker = oyakata.traits.riskTolerance > TRAIT_RISK_HIGH_THRESHOLD;
    const recruitmentThreshold = isRiskTaker
      ? RECRUITMENT_THRESHOLD_RISK_TAKER
      : RECRUITMENT_THRESHOLD_SCIENTIST;

    let runwayThreshold = RUNWAY_THRESHOLD_DEFAULT;
    if (oyakata.quirks.includes("gamblers_instinct")) {
      runwayThreshold = RUNWAY_THRESHOLD_GAMBLER;
    }

    return {

      runwayThreshold,
      recruitmentThreshold,
      relationshipStrength: RELATIONSHIP_STRENGTH_RISK_TAKER,
      filterOptions: {
        excludeTiers: ["T0"],
      },
      getReasoning: () => "Gambler recruited sponsor for high-risk, high-reward relationship",
    };
  },
  evaluateSponsorRecruitment(world, heya, oyakata) {
    return evaluateSponsorRecruitmentCommon(world, heya, oyakata, this.buildConfig(oyakata));
  },
};

// @keep-export NurturerSponsorStrategy — live via same-file/dispatch call or public API contract
export const NurturerSponsorStrategy: SponsorStrategy = {
  buildConfig() {
    return {

      runwayThreshold: RUNWAY_THRESHOLD_TRADITIONALIST,
      recruitmentThreshold: RECRUITMENT_THRESHOLD_TRADITIONALIST,
      relationshipStrength: RELATIONSHIP_STRENGTH_TRADITIONALIST,
      filterOptions: {
        excludeTiers: ["T0", "T5"],
      },
      getReasoning: () => "Nurturer recruited sponsor for rikishi welfare benefits",
    };
  },
  evaluateSponsorRecruitment(world, heya, oyakata) {
    return evaluateSponsorRecruitmentCommon(world, heya, oyakata, this.buildConfig(oyakata));
  },
};

// @keep-export TyrantSponsorStrategy — live via same-file/dispatch call or public API contract
export const TyrantSponsorStrategy: SponsorStrategy = {
  buildConfig() {
    return {

      runwayThreshold: RUNWAY_THRESHOLD_NEPOSTIST,
      recruitmentThreshold: RECRUITMENT_THRESHOLD_NEPOSTIST,
      relationshipStrength: RELATIONSHIP_STRENGTH_NEPOSTIST,
      filterOptions: {
        includeTiers: ["T5", "T4"],
      },
      getReasoning: () => "Tyrant recruited high-tier sponsor for prestige",
    };
  },
  evaluateSponsorRecruitment(world, heya, oyakata) {
    return evaluateSponsorRecruitmentCommon(world, heya, oyakata, this.buildConfig(oyakata));
  },
};

// @keep-export StrategistSponsorStrategy — live via same-file/dispatch call or public API contract
export const StrategistSponsorStrategy: SponsorStrategy = {
  buildConfig() {
    return {

      runwayThreshold: RUNWAY_THRESHOLD_DEFAULT,
      recruitmentThreshold: RECRUITMENT_THRESHOLD_NEPOSTIST,
      relationshipStrength: RELATIONSHIP_STRENGTH_NEPOSTIST,
      filterOptions: {
        excludeTiers: ["T0"],
      },
      getReasoning: () => "Strategist recruited sponsor for diversified portfolio",
    };
  },
  evaluateSponsorRecruitment(world, heya, oyakata) {
    return evaluateSponsorRecruitmentCommon(world, heya, oyakata, this.buildConfig(oyakata));
  },
};

// @keep-export StrictSponsorStrategy — live via same-file/dispatch call or public API contract
export const StrictSponsorStrategy: SponsorStrategy = {
  buildConfig() {
    return {

      runwayThreshold: RUNWAY_THRESHOLD_TRADITIONALIST,
      recruitmentThreshold: RECRUITMENT_THRESHOLD_SCIENTIST,
      relationshipStrength: RELATIONSHIP_STRENGTH_SCIENTIST,
      filterOptions: {
        excludeTiers: ["T0", "T5"],
      },
      getReasoning: () => "Strict recruited reputable sponsor to avoid controversy",
    };
  },
  evaluateSponsorRecruitment(world, heya, oyakata) {
    return evaluateSponsorRecruitmentCommon(world, heya, oyakata, this.buildConfig(oyakata));
  },
};

// @keep-export IndulgentSponsorStrategy — live via same-file/dispatch call or public API contract
export const IndulgentSponsorStrategy: SponsorStrategy = {
  buildConfig() {
    return {

      runwayThreshold: RUNWAY_THRESHOLD_GAMBLER + 3,
      recruitmentThreshold: RECRUITMENT_THRESHOLD_SCIENTIST,
      relationshipStrength: RELATIONSHIP_STRENGTH_SCIENTIST,
      filterOptions: {
        excludeTiers: ["T0"],
      },
      getReasoning: () => "Indulgent recruited sponsor for friendly relationship",
    };
  },
  evaluateSponsorRecruitment(world, heya, oyakata) {
    return evaluateSponsorRecruitmentCommon(world, heya, oyakata, this.buildConfig(oyakata));
  },
};

const SPONSOR_STRATEGIES: Record<OyakataArchetype, SponsorStrategy> = {
  traditionalist: TraditionalistSponsorStrategy,
  scientist: ScientistSponsorStrategy,
  gambler: GamblerSponsorStrategy,
  nurturer: NurturerSponsorStrategy,
  tyrant: TyrantSponsorStrategy,
  strategist: StrategistSponsorStrategy,
  strict: StrictSponsorStrategy,
  indulgent: IndulgentSponsorStrategy,
};

export function getSponsorStrategy(archetype: OyakataArchetype): SponsorStrategy {
  return SPONSOR_STRATEGIES[archetype] || DefaultSponsorStrategy;
}
