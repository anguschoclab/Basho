/**
 * presenters/constants.ts — domain constants UI surfaces legitimately need.
 *
 * INTENTIONAL MODULE (Wave 7): immutable data constants — rule limits,
 * cost tables, tier definitions, hierarchies, tactic profiles. No functions,
 * no machinery, no state.
 */

export { RANK_HIERARCHY, DIVISION_ORDER, DIVISION_LABELS } from "@/engine/banzuke/rankHierarchy";
export { FOREIGN_RIKISHI_LIMIT_PER_HEYA } from "@/engine/generation/TalentPoolService";
export { PHYSIO_SESSION_COST } from "@/engine/health/physioPurchase";
export { SCOUT_TIERS } from "@/engine/recruitment/scoutMissions";
export { NATURALIZATION_YEARS } from "@/engine/utils/citizenshipUtils";
export { CULTURAL_ACTION_COSTS } from "@/engine/uranai/culturalActions";
export { TACTIC_PROFILES } from "@/engine/bout/tacticProfiles";
export { TRAINABLE_STAT_KEYS, CA_STAT_WEIGHTS } from "@/engine/development/caPa";
export { PA_NOISE_MULT } from "@/engine/recruitment/perceivedAbility";
export { DRILL_STAT_HINTS } from "@/constants/engine/training";
export { FACILITY_REGISTRY } from "@/engine/economy/facilityRegistry";
