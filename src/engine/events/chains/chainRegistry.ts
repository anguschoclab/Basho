/**
 * src/engine/events/chains/chainRegistry.ts
 * =========================================
 * Event-chain families (31). All text is bard path data
 * (`chains.<family>.<stage>_{title|summary|opt_*}`); all effects are
 * serializable descriptors — never closures — so resolution can re-derive
 * the option purely from ids.
 */

import type { EventChainDef, ChainGuard } from "@/engine/events/chains/types";
import type { WorldState } from "@/engine/types/world";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import { EntityCollection } from "@/engine/core/EntityCollection";

// ── Shared guards ────────────────────────────────────────────────────────────

const rosterOf = (world: WorldState, heyaId: string) =>
  EntityCollection.getHeyaRoster(world, heyaId);

const hasRoster =
  (min: number): ChainGuard =>
  (world, heya) =>
    rosterOf(world, heya.id).length >= min;

const hasSekitori: ChainGuard = (world, heya) =>
  rosterOf(world, heya.id).some((r) => r && isSekitoriDivision(r.division));

const hasVeteran: ChainGuard = (world, heya) =>
  rosterOf(world, heya.id).some((r) => r != null && world.year - r.birthYear >= 30);

const hasStaff: ChainGuard = (_world, heya) => (heya.staffIds ?? []).length > 0;

const always: ChainGuard = () => true;

// ── Registry ─────────────────────────────────────────────────────────────────

// refactor-budget-waiver: 31 authored narrative families (~110 stages) — this
// is authored event content (data), not executable code; splitting it would
// scatter the content authors edit together.
export const EVENT_CHAIN_REGISTRY: EventChainDef[] = [
  {
    id: "bullying",
    scope: "rikishi",
    cooldownWeeks: 24,
    trigger: { weight: 8, needsRikishi: true, guard: hasRoster(4) },
    stages: [
      {
        id: "whispers",
        titlePath: "chains.bullying.s0_title",
        summaryPath: "chains.bullying.s0_summary",
        options: [
          {
            id: "intervene",
            labelPath: "chains.bullying.s0_opt_intervene",
            nextStage: { stageId: "confrontation", delayWeeks: 1 },
            effects: { morale: 3, welfareRisk: -4 },
          },
          {
            id: "observe",
            labelPath: "chains.bullying.s0_opt_observe",
            nextStage: { stageId: "escalation", delayWeeks: 2 },
          },
          {
            id: "dismiss",
            labelPath: "chains.bullying.s0_opt_dismiss",
            nextStage: { stageId: "blowup", delayWeeks: 3 },
            effects: { welfareRisk: 6 },
          },
        ],
      },
      {
        id: "confrontation",
        titlePath: "chains.bullying.s1_title",
        summaryPath: "chains.bullying.s1_summary",
        options: [
          {
            id: "discipline",
            labelPath: "chains.bullying.s1_opt_discipline",
            nextStage: { stageId: "aftermath_quiet", delayWeeks: 1 },
            effects: { morale: 4, reputation: 2, welfareRisk: -6 },
          },
          {
            id: "mediate",
            labelPath: "chains.bullying.s1_opt_mediate",
            nextStage: { stageId: "aftermath_quiet", delayWeeks: 2 },
            effects: { morale: 2, welfareRisk: -3 },
          },
        ],
      },
      {
        id: "escalation",
        titlePath: "chains.bullying.s2_title",
        summaryPath: "chains.bullying.s2_summary",
        options: [
          {
            id: "crack_down",
            labelPath: "chains.bullying.s2_opt_crackdown",
            nextStage: { stageId: "aftermath_quiet", delayWeeks: 1 },
            effects: { morale: 2, welfareRisk: -8, scandalScore: -2 },
          },
          {
            id: "keep_watching",
            labelPath: "chains.bullying.s2_opt_watch",
            nextStage: { stageId: "blowup", delayWeeks: 2 },
            effects: { welfareRisk: 5 },
          },
        ],
      },
      {
        id: "blowup",
        titlePath: "chains.bullying.s3_title",
        summaryPath: "chains.bullying.s3_summary",
        options: [
          {
            id: "public_apology",
            labelPath: "chains.bullying.s3_opt_apology",
            feeYen: 200_000,
            effects: { scandalScore: -8, reputation: -2, morale: 2, heyaPressure: -6 },
          },
          {
            id: "stonewall",
            labelPath: "chains.bullying.s3_opt_stonewall",
            effects: { scandalScore: 10, reputation: -5, morale: -4, heyaPressure: 8 },
          },
        ],
      },
      {
        id: "aftermath_quiet",
        titlePath: "chains.bullying.s4_title",
        summaryPath: "chains.bullying.s4_summary",
        options: [
          {
            id: "rebuild",
            labelPath: "chains.bullying.s4_opt_rebuild",
            effects: { morale: 3, welfareRisk: -3 },
          },
        ],
      },
    ],
  },

  {
    id: "doping_rumor",
    scope: "rikishi",
    cooldownWeeks: 40,
    trigger: { weight: 5, needsRikishi: true, guard: hasSekitori },
    stages: [
      {
        id: "whisper",
        titlePath: "chains.doping_rumor.s0_title",
        summaryPath: "chains.doping_rumor.s0_summary",
        options: [
          {
            id: "investigate",
            labelPath: "chains.doping_rumor.s0_opt_investigate",
            feeYen: 150_000,
            nextStage: { stageId: "findings", delayWeeks: 2 },
          },
          {
            id: "ignore",
            labelPath: "chains.doping_rumor.s0_opt_ignore",
            nextStage: { stageId: "press_leak", delayWeeks: 3 },
          },
        ],
      },
      {
        id: "findings",
        titlePath: "chains.doping_rumor.s1_title",
        summaryPath: "chains.doping_rumor.s1_summary",
        options: [
          {
            id: "report_clean",
            labelPath: "chains.doping_rumor.s1_opt_report",
            nextStage: { stageId: "cleared", delayWeeks: 1 },
            effects: { reputation: 3, politicalCapital: 3 },
          },
          {
            id: "bury_report",
            labelPath: "chains.doping_rumor.s1_opt_bury",
            nextStage: { stageId: "press_leak", delayWeeks: 3 },
            effects: { scandalScore: 6 },
          },
        ],
      },
      {
        id: "press_leak",
        titlePath: "chains.doping_rumor.s2_title",
        summaryPath: "chains.doping_rumor.s2_summary",
        options: [
          {
            id: "transparent_review",
            labelPath: "chains.doping_rumor.s2_opt_review",
            feeYen: 300_000,
            nextStage: { stageId: "cleared", delayWeeks: 1 },
            effects: { scandalScore: -5, heyaPressure: -6, reputation: 2 },
          },
          {
            id: "deny_everything",
            labelPath: "chains.doping_rumor.s2_opt_deny",
            nextStage: { stageId: "association_probe", delayWeeks: 2 },
            effects: { heyaPressure: 8, scandalScore: 5 },
          },
        ],
      },
      {
        id: "association_probe",
        titlePath: "chains.doping_rumor.s3_title",
        summaryPath: "chains.doping_rumor.s3_summary",
        options: [
          {
            id: "comply",
            labelPath: "chains.doping_rumor.s3_opt_comply",
            nextStage: { stageId: "cleared", delayWeeks: 1 },
            effects: { reputation: 1, scandalScore: -3, politicalCapital: -4 },
          },
          {
            id: "obstruct",
            labelPath: "chains.doping_rumor.s3_opt_obstruct",
            effects: { scandalScore: 12, reputation: -6, politicalCapital: -8 },
          },
        ],
      },
      {
        id: "cleared",
        titlePath: "chains.doping_rumor.s4_title",
        summaryPath: "chains.doping_rumor.s4_summary",
        options: [
          {
            id: "move_on",
            labelPath: "chains.doping_rumor.s4_opt_moveon",
            effects: { morale: 2, reputation: 2 },
          },
        ],
      },
    ],
  },

  {
    id: "sponsor_courtship",
    scope: "player_heya",
    cooldownWeeks: 20,
    trigger: { weight: 10, guard: always },
    stages: [
      {
        id: "introduction",
        titlePath: "chains.sponsor_courtship.s0_title",
        summaryPath: "chains.sponsor_courtship.s0_summary",
        options: [
          {
            id: "wine_dine",
            labelPath: "chains.sponsor_courtship.s0_opt_dine",
            feeYen: 120_000,
            nextStage: { stageId: "proposal", delayWeeks: 1 },
            effects: { reputation: 2 },
          },
          {
            id: "polite_decline",
            labelPath: "chains.sponsor_courtship.s0_opt_decline",
          },
        ],
      },
      {
        id: "proposal",
        titlePath: "chains.sponsor_courtship.s1_title",
        summaryPath: "chains.sponsor_courtship.s1_summary",
        options: [
          {
            id: "accept_terms",
            labelPath: "chains.sponsor_courtship.s1_opt_accept",
            nextStage: { stageId: "windfall", delayWeeks: 1 },
            effects: { funds: 1_500_000, reputation: 1 },
          },
          {
            id: "negotiate_harder",
            labelPath: "chains.sponsor_courtship.s1_opt_negotiate",
            nextStage: { stageId: "hard_bargain", delayWeeks: 2 },
          },
        ],
      },
      {
        id: "hard_bargain",
        titlePath: "chains.sponsor_courtship.s2_title",
        summaryPath: "chains.sponsor_courtship.s2_summary",
        options: [
          {
            id: "walk_away",
            labelPath: "chains.sponsor_courtship.s2_opt_walk",
            effects: { reputation: 2 },
          },
          {
            id: "take_less",
            labelPath: "chains.sponsor_courtship.s2_opt_take",
            nextStage: { stageId: "windfall", delayWeeks: 1 },
            effects: { funds: 900_000 },
          },
        ],
      },
      {
        id: "windfall",
        titlePath: "chains.sponsor_courtship.s3_title",
        summaryPath: "chains.sponsor_courtship.s3_summary",
        options: [
          {
            id: "celebrate",
            labelPath: "chains.sponsor_courtship.s3_opt_celebrate",
            effects: { morale: 3, reputation: 2 },
          },
        ],
      },
    ],
  },

  {
    id: "academy_scandal",
    scope: "player_heya",
    cooldownWeeks: 36,
    trigger: { weight: 6, guard: always },
    stages: [
      {
        id: "complaint",
        titlePath: "chains.academy_scandal.s0_title",
        summaryPath: "chains.academy_scandal.s0_summary",
        options: [
          {
            id: "review_records",
            labelPath: "chains.academy_scandal.s0_opt_review",
            nextStage: { stageId: "evidence", delayWeeks: 2 },
          },
          {
            id: "brush_off",
            labelPath: "chains.academy_scandal.s0_opt_brush",
            nextStage: { stageId: "media_storm", delayWeeks: 3 },
            effects: { scandalScore: 4 },
          },
        ],
      },
      {
        id: "evidence",
        titlePath: "chains.academy_scandal.s1_title",
        summaryPath: "chains.academy_scandal.s1_summary",
        options: [
          {
            id: "dismiss_staffer",
            labelPath: "chains.academy_scandal.s1_opt_dismiss",
            nextStage: { stageId: "resolution", delayWeeks: 1 },
            effects: { reputation: 2, scandalScore: -4, funds: -80_000 },
          },
          {
            id: "cover_up",
            labelPath: "chains.academy_scandal.s1_opt_cover",
            nextStage: { stageId: "media_storm", delayWeeks: 2 },
            effects: { scandalScore: 8 },
          },
        ],
      },
      {
        id: "media_storm",
        titlePath: "chains.academy_scandal.s2_title",
        summaryPath: "chains.academy_scandal.s2_summary",
        options: [
          {
            id: "press_conference",
            labelPath: "chains.academy_scandal.s2_opt_press",
            nextStage: { stageId: "resolution", delayWeeks: 1 },
            effects: { heyaPressure: -6, scandalScore: -3, reputation: 1 },
          },
          {
            id: "silence",
            labelPath: "chains.academy_scandal.s2_opt_silence",
            effects: { heyaPressure: 10, scandalScore: 6, reputation: -4 },
          },
        ],
      },
      {
        id: "resolution",
        titlePath: "chains.academy_scandal.s3_title",
        summaryPath: "chains.academy_scandal.s3_summary",
        options: [
          {
            id: "reform",
            labelPath: "chains.academy_scandal.s3_opt_reform",
            feeYen: 200_000,
            effects: { reputation: 4, welfareRisk: -5 },
          },
          {
            id: "status_quo",
            labelPath: "chains.academy_scandal.s3_opt_quo",
            effects: { morale: -2 },
          },
        ],
      },
    ],
  },

  {
    id: "media_persona",
    scope: "rikishi",
    cooldownWeeks: 24,
    trigger: { weight: 7, needsRikishi: true, guard: hasSekitori },
    stages: [
      {
        id: "viral_moment",
        titlePath: "chains.media_persona.s0_title",
        summaryPath: "chains.media_persona.s0_summary",
        options: [
          {
            id: "lean_in",
            labelPath: "chains.media_persona.s0_opt_lean",
            nextStage: { stageId: "spotlight", delayWeeks: 1 },
            effects: { heyaPressure: 6, reputation: 3 },
          },
          {
            id: "shield",
            labelPath: "chains.media_persona.s0_opt_shield",
            nextStage: { stageId: "quiet_life", delayWeeks: 1 },
            effects: { morale: 2, heyaPressure: -3 },
          },
        ],
      },
      {
        id: "spotlight",
        titlePath: "chains.media_persona.s1_title",
        summaryPath: "chains.media_persona.s1_summary",
        options: [
          {
            id: "tv_deal",
            labelPath: "chains.media_persona.s1_opt_tv",
            feeYen: 0,
            nextStage: { stageId: "distraction", delayWeeks: 2 },
            effects: { funds: 400_000, reputation: 3, heyaPressure: 5 },
          },
          {
            id: "focus_sumo",
            labelPath: "chains.media_persona.s1_opt_focus",
            nextStage: { stageId: "quiet_life", delayWeeks: 1 },
            effects: { morale: 3 },
          },
        ],
      },
      {
        id: "distraction",
        titlePath: "chains.media_persona.s2_title",
        summaryPath: "chains.media_persona.s2_summary",
        options: [
          {
            id: "pull_plug",
            labelPath: "chains.media_persona.s2_opt_plug",
            nextStage: { stageId: "quiet_life", delayWeeks: 1 },
            effects: { morale: 2, reputation: -1 },
          },
          {
            id: "ride_wave",
            labelPath: "chains.media_persona.s2_opt_ride",
            nextStage: { stageId: "burnout", delayWeeks: 2 },
            effects: { funds: 300_000, heyaPressure: 5 },
          },
        ],
      },
      {
        id: "burnout",
        titlePath: "chains.media_persona.s3_title",
        summaryPath: "chains.media_persona.s3_summary",
        options: [
          {
            id: "rest",
            labelPath: "chains.media_persona.s3_opt_rest",
            effects: { momentum: -0.5, morale: 2 },
          },
        ],
      },
      {
        id: "quiet_life",
        titlePath: "chains.media_persona.s4_title",
        summaryPath: "chains.media_persona.s4_summary",
        options: [
          {
            id: "back_to_work",
            labelPath: "chains.media_persona.s4_opt_work",
            effects: { momentum: 0.3 },
          },
        ],
      },
    ],
  },

  {
    id: "veteran_decline",
    scope: "rikishi",
    cooldownWeeks: 30,
    trigger: { weight: 8, needsRikishi: true, guard: hasVeteran },
    stages: [
      {
        id: "slowing",
        titlePath: "chains.veteran_decline.s0_title",
        summaryPath: "chains.veteran_decline.s0_summary",
        options: [
          {
            id: "talk",
            labelPath: "chains.veteran_decline.s0_opt_talk",
            nextStage: { stageId: "crossroads", delayWeeks: 1 },
            effects: { morale: 2 },
          },
          {
            id: "let_play",
            labelPath: "chains.veteran_decline.s0_opt_play",
            nextStage: { stageId: "hard_fall", delayWeeks: 3 },
          },
        ],
      },
      {
        id: "crossroads",
        titlePath: "chains.veteran_decline.s1_title",
        summaryPath: "chains.veteran_decline.s1_summary",
        options: [
          {
            id: "succession_path",
            labelPath: "chains.veteran_decline.s1_opt_succession",
            nextStage: { stageId: "graceful_exit", delayWeeks: 2 },
            effects: { morale: 3, reputation: 2 },
          },
          {
            id: "one_more_run",
            labelPath: "chains.veteran_decline.s1_opt_run",
            nextStage: { stageId: "hard_fall", delayWeeks: 2 },
            effects: { momentum: 0.4 },
          },
        ],
      },
      {
        id: "hard_fall",
        titlePath: "chains.veteran_decline.s2_title",
        summaryPath: "chains.veteran_decline.s2_summary",
        options: [
          {
            id: "retire_him",
            labelPath: "chains.veteran_decline.s2_opt_retire",
            nextStage: { stageId: "graceful_exit", delayWeeks: 1 },
            effects: { morale: 1, welfareRisk: -3 },
          },
          {
            id: "demote_grace",
            labelPath: "chains.veteran_decline.s2_opt_demote",
            effects: { morale: -3, reputation: -2 },
          },
        ],
      },
      {
        id: "graceful_exit",
        titlePath: "chains.veteran_decline.s3_title",
        summaryPath: "chains.veteran_decline.s3_summary",
        options: [
          {
            id: "honor_him",
            labelPath: "chains.veteran_decline.s3_opt_honor",
            feeYen: 150_000,
            effects: { reputation: 4, morale: 3 },
          },
          {
            id: "quiet_farewell",
            labelPath: "chains.veteran_decline.s3_opt_quiet",
            effects: { morale: 1 },
          },
        ],
      },
    ],
  },

  {
    id: "rivalry_escalation",
    scope: "rikishi",
    cooldownWeeks: 26,
    trigger: { weight: 8, needsRikishi: true, guard: hasSekitori },
    stages: [
      {
        id: "war_of_words",
        titlePath: "chains.rivalry_escalation.s0_title",
        summaryPath: "chains.rivalry_escalation.s0_summary",
        options: [
          {
            id: "stoke",
            labelPath: "chains.rivalry_escalation.s0_opt_stoke",
            nextStage: { stageId: "heated", delayWeeks: 2 },
            effects: { momentum: 0.4, heyaPressure: 4 },
          },
          {
            id: "cool_down",
            labelPath: "chains.rivalry_escalation.s0_opt_cool",
            nextStage: { stageId: "truce", delayWeeks: 2 },
            effects: { morale: 1 },
          },
        ],
      },
      {
        id: "heated",
        titlePath: "chains.rivalry_escalation.s1_title",
        summaryPath: "chains.rivalry_escalation.s1_summary",
        options: [
          {
            id: "let_burn",
            labelPath: "chains.rivalry_escalation.s1_opt_burn",
            nextStage: { stageId: "incident", delayWeeks: 2 },
            effects: { momentum: 0.3, heyaPressure: 4 },
          },
          {
            id: "intervene",
            labelPath: "chains.rivalry_escalation.s1_opt_intervene",
            nextStage: { stageId: "truce", delayWeeks: 1 },
            effects: { reputation: 2 },
          },
        ],
      },
      {
        id: "incident",
        titlePath: "chains.rivalry_escalation.s2_title",
        summaryPath: "chains.rivalry_escalation.s2_summary",
        options: [
          {
            id: "apologize",
            labelPath: "chains.rivalry_escalation.s2_opt_apologize",
            nextStage: { stageId: "truce", delayWeeks: 1 },
            effects: { reputation: 2, scandalScore: -3 },
          },
          {
            id: "defend",
            labelPath: "chains.rivalry_escalation.s2_opt_defend",
            effects: { scandalScore: 7, reputation: -3, heyaPressure: 6 },
          },
        ],
      },
      {
        id: "truce",
        titlePath: "chains.rivalry_escalation.s3_title",
        summaryPath: "chains.rivalry_escalation.s3_summary",
        options: [
          {
            id: "settle",
            labelPath: "chains.rivalry_escalation.s3_opt_settle",
            effects: { morale: 2, momentum: 0.2 },
          },
        ],
      },
    ],
  },

  {
    id: "koenkai_defection",
    scope: "player_heya",
    cooldownWeeks: 30,
    trigger: { weight: 6, guard: always },
    stages: [
      {
        id: "murmurs",
        titlePath: "chains.koenkai_defection.s0_title",
        summaryPath: "chains.koenkai_defection.s0_summary",
        options: [
          {
            id: "reach_out",
            labelPath: "chains.koenkai_defection.s0_opt_reach",
            feeYen: 80_000,
            nextStage: { stageId: "negotiation", delayWeeks: 1 },
          },
          {
            id: "wait",
            labelPath: "chains.koenkai_defection.s0_opt_wait",
            nextStage: { stageId: "defection", delayWeeks: 2 },
          },
        ],
      },
      {
        id: "negotiation",
        titlePath: "chains.koenkai_defection.s1_title",
        summaryPath: "chains.koenkai_defection.s1_summary",
        options: [
          {
            id: "gala_promise",
            labelPath: "chains.koenkai_defection.s1_opt_gala",
            feeYen: 250_000,
            nextStage: { stageId: "reconciliation", delayWeeks: 2 },
            effects: { reputation: 2, morale: 2 },
          },
          {
            id: "minimal_offer",
            labelPath: "chains.koenkai_defection.s1_opt_minimal",
            nextStage: { stageId: "defection", delayWeeks: 2 },
          },
        ],
      },
      {
        id: "defection",
        titlePath: "chains.koenkai_defection.s2_title",
        summaryPath: "chains.koenkai_defection.s2_summary",
        options: [
          {
            id: "win_back",
            labelPath: "chains.koenkai_defection.s2_opt_winback",
            feeYen: 400_000,
            nextStage: { stageId: "reconciliation", delayWeeks: 2 },
            effects: { reputation: 1 },
          },
          {
            id: "accept_loss",
            labelPath: "chains.koenkai_defection.s2_opt_accept",
            effects: { funds: -300_000, morale: -2, reputation: -2 },
          },
        ],
      },
      {
        id: "reconciliation",
        titlePath: "chains.koenkai_defection.s3_title",
        summaryPath: "chains.koenkai_defection.s3_summary",
        options: [
          {
            id: "renew_vows",
            labelPath: "chains.koenkai_defection.s3_opt_renew",
            effects: { funds: 500_000, morale: 2, reputation: 2 },
          },
        ],
      },
    ],
  },

  {
    id: "foreign_prospect",
    scope: "player_heya",
    cooldownWeeks: 30,
    trigger: { weight: 6, guard: always },
    stages: [
      {
        id: "rumor_abroad",
        titlePath: "chains.foreign_prospect.s0_title",
        summaryPath: "chains.foreign_prospect.s0_summary",
        options: [
          {
            id: "send_scout",
            labelPath: "chains.foreign_prospect.s0_opt_scout",
            feeYen: 200_000,
            nextStage: { stageId: "evaluation", delayWeeks: 2 },
          },
          {
            id: "pass",
            labelPath: "chains.foreign_prospect.s0_opt_pass",
          },
        ],
      },
      {
        id: "evaluation",
        titlePath: "chains.foreign_prospect.s1_title",
        summaryPath: "chains.foreign_prospect.s1_summary",
        options: [
          {
            id: "offer_deal",
            labelPath: "chains.foreign_prospect.s1_opt_offer",
            feeYen: 500_000,
            nextStage: { stageId: "visa_battle", delayWeeks: 2 },
          },
          {
            id: "walk_away",
            labelPath: "chains.foreign_prospect.s1_opt_walk",
            effects: { reputation: 1 },
          },
        ],
      },
      {
        id: "visa_battle",
        titlePath: "chains.foreign_prospect.s2_title",
        summaryPath: "chains.foreign_prospect.s2_summary",
        options: [
          {
            id: "pull_strings",
            labelPath: "chains.foreign_prospect.s2_opt_strings",
            feeYen: 300_000,
            nextStage: { stageId: "arrival", delayWeeks: 2 },
            effects: { politicalCapital: -4 },
          },
          {
            id: "let_process",
            labelPath: "chains.foreign_prospect.s2_opt_process",
            nextStage: { stageId: "rival_swoops", delayWeeks: 2 },
          },
        ],
      },
      {
        id: "rival_swoops",
        titlePath: "chains.foreign_prospect.s3_title",
        summaryPath: "chains.foreign_prospect.s3_summary",
        options: [
          {
            id: "counter_offer",
            labelPath: "chains.foreign_prospect.s3_opt_counter",
            feeYen: 400_000,
            nextStage: { stageId: "arrival", delayWeeks: 1 },
          },
          {
            id: "concede",
            labelPath: "chains.foreign_prospect.s3_opt_concede",
            effects: { morale: -2 },
          },
        ],
      },
      {
        id: "arrival",
        titlePath: "chains.foreign_prospect.s4_title",
        summaryPath: "chains.foreign_prospect.s4_summary",
        options: [
          {
            id: "welcome",
            labelPath: "chains.foreign_prospect.s4_opt_welcome",
            effects: { morale: 3, reputation: 3, heyaPressure: 4 },
          },
        ],
      },
    ],
  },

  {
    id: "succession_tension",
    scope: "player_heya",
    cooldownWeeks: 48,
    trigger: { weight: 4, guard: always },
    stages: [
      {
        id: "whisper_campaign",
        titlePath: "chains.succession_tension.s0_title",
        summaryPath: "chains.succession_tension.s0_summary",
        options: [
          {
            id: "confront",
            labelPath: "chains.succession_tension.s0_opt_confront",
            nextStage: { stageId: "factions", delayWeeks: 1 },
          },
          {
            id: "ignore",
            labelPath: "chains.succession_tension.s0_opt_ignore",
            nextStage: { stageId: "open_rebellion", delayWeeks: 3 },
            effects: { morale: -3 },
          },
        ],
      },
      {
        id: "factions",
        titlePath: "chains.succession_tension.s1_title",
        summaryPath: "chains.succession_tension.s1_summary",
        options: [
          {
            id: "name_heir",
            labelPath: "chains.succession_tension.s1_opt_heir",
            nextStage: { stageId: "stability", delayWeeks: 2 },
            effects: { morale: 2, politicalCapital: -3 },
          },
          {
            id: "stay_silent",
            labelPath: "chains.succession_tension.s1_opt_silent",
            nextStage: { stageId: "open_rebellion", delayWeeks: 2 },
            effects: { morale: -2 },
          },
        ],
      },
      {
        id: "open_rebellion",
        titlePath: "chains.succession_tension.s2_title",
        summaryPath: "chains.succession_tension.s2_summary",
        options: [
          {
            id: "crack_whip",
            labelPath: "chains.succession_tension.s2_opt_whip",
            nextStage: { stageId: "stability", delayWeeks: 1 },
            effects: { morale: -4, welfareRisk: 6, reputation: 1 },
          },
          {
            id: "appease",
            labelPath: "chains.succession_tension.s2_opt_appease",
            feeYen: 200_000,
            nextStage: { stageId: "stability", delayWeeks: 1 },
            effects: { morale: 3, politicalCapital: -2 },
          },
        ],
      },
      {
        id: "stability",
        titlePath: "chains.succession_tension.s3_title",
        summaryPath: "chains.succession_tension.s3_summary",
        options: [
          {
            id: "consolidate",
            labelPath: "chains.succession_tension.s3_opt_consolidate",
            effects: { morale: 2, politicalCapital: 3 },
          },
        ],
      },
    ],
  },

  {
    id: "injury_coverup",
    scope: "rikishi",
    cooldownWeeks: 36,
    trigger: { weight: 6, needsRikishi: true, guard: hasRoster(3) },
    stages: [
      {
        id: "hidden_limp",
        titlePath: "chains.injury_coverup.s0_title",
        summaryPath: "chains.injury_coverup.s0_summary",
        options: [
          {
            id: "order_scan",
            labelPath: "chains.injury_coverup.s0_opt_scan",
            feeYen: 100_000,
            nextStage: { stageId: "diagnosis", delayWeeks: 1 },
          },
          {
            id: "look_away",
            labelPath: "chains.injury_coverup.s0_opt_away",
            nextStage: { stageId: "collapse", delayWeeks: 3 },
            effects: { welfareRisk: 5 },
          },
        ],
      },
      {
        id: "diagnosis",
        titlePath: "chains.injury_coverup.s1_title",
        summaryPath: "chains.injury_coverup.s1_summary",
        options: [
          {
            id: "rest_him",
            labelPath: "chains.injury_coverup.s1_opt_rest",
            nextStage: { stageId: "recovery", delayWeeks: 2 },
            effects: { morale: 2, momentum: -0.3 },
          },
          {
            id: "tape_and_go",
            labelPath: "chains.injury_coverup.s1_opt_tape",
            nextStage: { stageId: "collapse", delayWeeks: 2 },
            effects: { momentum: 0.3, welfareRisk: 6 },
          },
        ],
      },
      {
        id: "collapse",
        titlePath: "chains.injury_coverup.s2_title",
        summaryPath: "chains.injury_coverup.s2_summary",
        options: [
          {
            id: "full_treatment",
            labelPath: "chains.injury_coverup.s2_opt_treat",
            feeYen: 350_000,
            nextStage: { stageId: "recovery", delayWeeks: 3 },
            effects: { welfareRisk: -5, morale: 2 },
          },
          {
            id: "spin_press",
            labelPath: "chains.injury_coverup.s2_opt_spin",
            effects: { scandalScore: 8, heyaPressure: 6, reputation: -3 },
          },
        ],
      },
      {
        id: "recovery",
        titlePath: "chains.injury_coverup.s3_title",
        summaryPath: "chains.injury_coverup.s3_summary",
        options: [
          {
            id: "patient_return",
            labelPath: "chains.injury_coverup.s3_opt_patient",
            effects: { morale: 2, welfareRisk: -3 },
          },
        ],
      },
    ],
  },

  {
    id: "elder_retirement",
    scope: "player_heya",
    cooldownWeeks: 40,
    trigger: { weight: 5, guard: hasStaff },
    stages: [
      {
        id: "farewell_hint",
        titlePath: "chains.elder_retirement.s0_title",
        summaryPath: "chains.elder_retirement.s0_summary",
        options: [
          {
            id: "persuade_stay",
            labelPath: "chains.elder_retirement.s0_opt_stay",
            nextStage: { stageId: "one_more_year", delayWeeks: 1 },
            effects: { morale: 2 },
          },
          {
            id: "plan_succession",
            labelPath: "chains.elder_retirement.s0_opt_plan",
            nextStage: { stageId: "transition", delayWeeks: 2 },
          },
        ],
      },
      {
        id: "one_more_year",
        titlePath: "chains.elder_retirement.s1_title",
        summaryPath: "chains.elder_retirement.s1_summary",
        options: [
          {
            id: "raise",
            labelPath: "chains.elder_retirement.s1_opt_raise",
            feeYen: 180_000,
            nextStage: { stageId: "renewed", delayWeeks: 1 },
          },
          {
            id: "accept_farewell",
            labelPath: "chains.elder_retirement.s1_opt_farewell",
            nextStage: { stageId: "transition", delayWeeks: 1 },
          },
        ],
      },
      {
        id: "transition",
        titlePath: "chains.elder_retirement.s2_title",
        summaryPath: "chains.elder_retirement.s2_summary",
        options: [
          {
            id: "memorial_dinner",
            labelPath: "chains.elder_retirement.s2_opt_dinner",
            feeYen: 120_000,
            effects: { reputation: 3, morale: 2 },
          },
          {
            id: "quiet_sendoff",
            labelPath: "chains.elder_retirement.s2_opt_quiet",
            effects: { morale: -1 },
          },
        ],
      },
      {
        id: "renewed",
        titlePath: "chains.elder_retirement.s3_title",
        summaryPath: "chains.elder_retirement.s3_summary",
        options: [
          {
            id: "back_to_work",
            labelPath: "chains.elder_retirement.s3_opt_work",
            effects: { morale: 3 },
          },
        ],
      },
    ],
  },

  {
    id: "noren_gift",
    scope: "player_heya",
    cooldownWeeks: 20,
    trigger: { weight: 7, guard: always },
    stages: [
      {
        id: "the_offer",
        titlePath: "chains.noren_gift.s0_title",
        summaryPath: "chains.noren_gift.s0_summary",
        options: [
          {
            id: "accept_gift",
            labelPath: "chains.noren_gift.s0_opt_accept",
            nextStage: { stageId: "unveiling", delayWeeks: 1 },
            effects: { morale: 2 },
          },
          {
            id: "decline_politely",
            labelPath: "chains.noren_gift.s0_opt_decline",
            effects: { reputation: 1 },
          },
        ],
      },
      {
        id: "unveiling",
        titlePath: "chains.noren_gift.s1_title",
        summaryPath: "chains.noren_gift.s1_summary",
        options: [
          {
            id: "ceremony",
            labelPath: "chains.noren_gift.s1_opt_ceremony",
            feeYen: 60_000,
            nextStage: { stageId: "legacy", delayWeeks: 1 },
            effects: { reputation: 3, morale: 2 },
          },
          {
            id: "hang_quietly",
            labelPath: "chains.noren_gift.s1_opt_quiet",
            nextStage: { stageId: "legacy", delayWeeks: 1 },
          },
        ],
      },
      {
        id: "legacy",
        titlePath: "chains.noren_gift.s2_title",
        summaryPath: "chains.noren_gift.s2_summary",
        options: [
          {
            id: "carry_on",
            labelPath: "chains.noren_gift.s2_opt_carry",
            effects: { morale: 3, reputation: 1 },
          },
        ],
      },
    ],
  },

  {
    id: "tsukebito_abuse",
    scope: "rikishi",
    cooldownWeeks: 30,
    trigger: { weight: 7, needsRikishi: true, guard: hasRoster(5) },
    stages: [
      {
        id: "complaints",
        titlePath: "chains.tsukebito_abuse.s0_title",
        summaryPath: "chains.tsukebito_abuse.s0_summary",
        options: [
          {
            id: "interview_juniors",
            labelPath: "chains.tsukebito_abuse.s0_opt_interview",
            nextStage: { stageId: "truth", delayWeeks: 1 },
          },
          {
            id: "side_with_senior",
            labelPath: "chains.tsukebito_abuse.s0_opt_side",
            nextStage: { stageId: "expose", delayWeeks: 3 },
            effects: { morale: -4, welfareRisk: 5 },
          },
        ],
      },
      {
        id: "truth",
        titlePath: "chains.tsukebito_abuse.s1_title",
        summaryPath: "chains.tsukebito_abuse.s1_summary",
        options: [
          {
            id: "reassign",
            labelPath: "chains.tsukebito_abuse.s1_opt_reassign",
            nextStage: { stageId: "calm", delayWeeks: 1 },
            effects: { morale: 3, welfareRisk: -4 },
          },
          {
            id: "warn_only",
            labelPath: "chains.tsukebito_abuse.s1_opt_warn",
            nextStage: { stageId: "expose", delayWeeks: 2 },
            effects: { welfareRisk: 3 },
          },
        ],
      },
      {
        id: "expose",
        titlePath: "chains.tsukebito_abuse.s2_title",
        summaryPath: "chains.tsukebito_abuse.s2_summary",
        options: [
          {
            id: "public_discipline",
            labelPath: "chains.tsukebito_abuse.s2_opt_discipline",
            nextStage: { stageId: "calm", delayWeeks: 1 },
            effects: { reputation: 2, scandalScore: -4, morale: 2 },
          },
          {
            id: "deny",
            labelPath: "chains.tsukebito_abuse.s2_opt_deny",
            effects: { scandalScore: 9, reputation: -5, heyaPressure: 7 },
          },
        ],
      },
      {
        id: "calm",
        titlePath: "chains.tsukebito_abuse.s3_title",
        summaryPath: "chains.tsukebito_abuse.s3_summary",
        options: [
          {
            id: "new_norms",
            labelPath: "chains.tsukebito_abuse.s3_opt_norms",
            effects: { welfareRisk: -4, morale: 3 },
          },
        ],
      },
    ],
  },

  {
    id: "weight_spiral",
    scope: "rikishi",
    cooldownWeeks: 26,
    trigger: { weight: 7, needsRikishi: true, guard: hasRoster(2) },
    stages: [
      {
        id: "ballooning",
        titlePath: "chains.weight_spiral.s0_title",
        summaryPath: "chains.weight_spiral.s0_summary",
        options: [
          {
            id: "diet_plan",
            labelPath: "chains.weight_spiral.s0_opt_diet",
            nextStage: { stageId: "grinding", delayWeeks: 2 },
            effects: { morale: -1 },
          },
          {
            id: "let_eat",
            labelPath: "chains.weight_spiral.s0_opt_eat",
            nextStage: { stageId: "heavy_consequences", delayWeeks: 3 },
            effects: { momentum: 0.2 },
          },
        ],
      },
      {
        id: "grinding",
        titlePath: "chains.weight_spiral.s1_title",
        summaryPath: "chains.weight_spiral.s1_summary",
        options: [
          {
            id: "hold_course",
            labelPath: "chains.weight_spiral.s1_opt_hold",
            nextStage: { stageId: "fit_again", delayWeeks: 2 },
            effects: { morale: 1 },
          },
          {
            id: "ease_off",
            labelPath: "chains.weight_spiral.s1_opt_ease",
            nextStage: { stageId: "heavy_consequences", delayWeeks: 2 },
          },
        ],
      },
      {
        id: "heavy_consequences",
        titlePath: "chains.weight_spiral.s2_title",
        summaryPath: "chains.weight_spiral.s2_summary",
        options: [
          {
            id: "medical_program",
            labelPath: "chains.weight_spiral.s2_opt_medical",
            feeYen: 200_000,
            nextStage: { stageId: "fit_again", delayWeeks: 2 },
            effects: { welfareRisk: -4 },
          },
          {
            id: "accept_bulk",
            labelPath: "chains.weight_spiral.s2_opt_accept",
            effects: { momentum: 0.2, morale: -2 },
          },
        ],
      },
      {
        id: "fit_again",
        titlePath: "chains.weight_spiral.s3_title",
        summaryPath: "chains.weight_spiral.s3_summary",
        options: [
          {
            id: "onward",
            labelPath: "chains.weight_spiral.s3_opt_onward",
            effects: { momentum: 0.4, morale: 2 },
          },
        ],
      },
    ],
  },

  {
    id: "sponsor_ultimatum",
    scope: "player_heya",
    cooldownWeeks: 30,
    trigger: { weight: 7, guard: hasSekitori },
    stages: [
      {
        id: "demands",
        titlePath: "chains.sponsor_ultimatum.s0_title",
        summaryPath: "chains.sponsor_ultimatum.s0_summary",
        options: [
          {
            id: "accept",
            labelPath: "chains.sponsor_ultimatum.s0_opt_accept",
            nextStage: { stageId: "terms_met", delayWeeks: 2 },
            effects: { funds: 3_000_000, reputation: -1 },
          },
          {
            id: "negotiate",
            labelPath: "chains.sponsor_ultimatum.s0_opt_negotiate",
            nextStage: { stageId: "counter", delayWeeks: 1 },
          },
          {
            id: "refuse",
            labelPath: "chains.sponsor_ultimatum.s0_opt_refuse",
            nextStage: { stageId: "fallout", delayWeeks: 2 },
          },
        ],
      },
      {
        id: "counter",
        titlePath: "chains.sponsor_ultimatum.s1_title",
        summaryPath: "chains.sponsor_ultimatum.s1_summary",
        options: [
          {
            id: "close_deal",
            labelPath: "chains.sponsor_ultimatum.s1_opt_close",
            effects: { funds: 2_000_000, politicalCapital: 1 },
          },
          {
            id: "walk",
            labelPath: "chains.sponsor_ultimatum.s1_opt_walk",
            nextStage: { stageId: "fallout", delayWeeks: 1 },
          },
        ],
      },
      {
        id: "terms_met",
        titlePath: "chains.sponsor_ultimatum.s2_title",
        summaryPath: "chains.sponsor_ultimatum.s2_summary",
        options: [
          {
            id: "fulfill",
            labelPath: "chains.sponsor_ultimatum.s2_opt_fulfill",
            effects: { reputation: 2, heyaPressure: -3 },
          },
        ],
      },
      {
        id: "fallout",
        titlePath: "chains.sponsor_ultimatum.s3_title",
        summaryPath: "chains.sponsor_ultimatum.s3_summary",
        options: [
          {
            id: "damage_control",
            labelPath: "chains.sponsor_ultimatum.s3_opt_control",
            feeYen: 300_000,
            effects: { reputation: -1, heyaPressure: -4 },
          },
          {
            id: "move_on",
            labelPath: "chains.sponsor_ultimatum.s3_opt_moveon",
            effects: { funds: -1_500_000, heyaPressure: 3 },
          },
        ],
      },
    ],
  },

  {
    id: "recruit_race",
    scope: "rikishi",
    cooldownWeeks: 20,
    trigger: { weight: 7, needsRikishi: true, guard: hasRoster(3) },
    stages: [
      {
        id: "scouted",
        titlePath: "chains.recruit_race.s0_title",
        summaryPath: "chains.recruit_race.s0_summary",
        options: [
          {
            id: "wine_dine",
            labelPath: "chains.recruit_race.s0_opt_woo",
            feeYen: 500_000,
            nextStage: { stageId: "verbal", delayWeeks: 1 },
          },
          {
            id: "hard_sell",
            labelPath: "chains.recruit_race.s0_opt_sell",
            nextStage: { stageId: "verbal", delayWeeks: 1 },
          },
          {
            id: "pass",
            labelPath: "chains.recruit_race.s0_opt_pass",
          },
        ],
      },
      {
        id: "verbal",
        titlePath: "chains.recruit_race.s1_title",
        summaryPath: "chains.recruit_race.s1_summary",
        options: [
          {
            id: "guarantee_slot",
            labelPath: "chains.recruit_race.s1_opt_guarantee",
            nextStage: { stageId: "signed", delayWeeks: 2 },
            effects: { politicalCapital: -1 },
          },
          {
            id: "honest_pitch",
            labelPath: "chains.recruit_race.s1_opt_honest",
            nextStage: { stageId: "lost", delayWeeks: 2 },
          },
        ],
      },
      {
        id: "signed",
        titlePath: "chains.recruit_race.s2_title",
        summaryPath: "chains.recruit_race.s2_summary",
        options: [
          {
            id: "welcome",
            labelPath: "chains.recruit_race.s2_opt_welcome",
            effects: { morale: 3, reputation: 1 },
          },
        ],
      },
      {
        id: "lost",
        titlePath: "chains.recruit_race.s3_title",
        summaryPath: "chains.recruit_race.s3_summary",
        options: [
          {
            id: "accept_loss",
            labelPath: "chains.recruit_race.s3_opt_accept",
            effects: { morale: -1 },
          },
        ],
      },
    ],
  },

  {
    id: "rehab_crossroads",
    scope: "rikishi",
    cooldownWeeks: 26,
    trigger: { weight: 6, needsRikishi: true, guard: hasSekitori },
    stages: [
      {
        id: "diagnosis",
        titlePath: "chains.rehab_crossroads.s0_title",
        summaryPath: "chains.rehab_crossroads.s0_summary",
        options: [
          {
            id: "full_rehab",
            labelPath: "chains.rehab_crossroads.s0_opt_full",
            nextStage: { stageId: "patient_path", delayWeeks: 4 },
            effects: { welfareRisk: -3, morale: 1 },
          },
          {
            id: "rush_back",
            labelPath: "chains.rehab_crossroads.s0_opt_rush",
            nextStage: { stageId: "reinjury", delayWeeks: 2 },
            effects: { momentum: 0.2, welfareRisk: 4 },
          },
        ],
      },
      {
        id: "patient_path",
        titlePath: "chains.rehab_crossroads.s1_title",
        summaryPath: "chains.rehab_crossroads.s1_summary",
        options: [
          {
            id: "complete",
            labelPath: "chains.rehab_crossroads.s1_opt_complete",
            effects: { momentum: 0.3, welfareRisk: -4 },
          },
        ],
      },
      {
        id: "reinjury",
        titlePath: "chains.rehab_crossroads.s2_title",
        summaryPath: "chains.rehab_crossroads.s2_summary",
        options: [
          {
            id: "finally_rest",
            labelPath: "chains.rehab_crossroads.s2_opt_rest",
            effects: { morale: -2, welfareRisk: 3, reputation: -1 },
          },
          {
            id: "second_opinion",
            labelPath: "chains.rehab_crossroads.s2_opt_opinion",
            feeYen: 400_000,
            effects: { welfareRisk: -2, morale: 1 },
          },
        ],
      },
    ],
  },

  {
    id: "koenkai_gala",
    scope: "player_heya",
    cooldownWeeks: 34,
    trigger: { weight: 6, guard: always },
    stages: [
      {
        id: "invitation",
        titlePath: "chains.koenkai_gala.s0_title",
        summaryPath: "chains.koenkai_gala.s0_summary",
        options: [
          {
            id: "host",
            labelPath: "chains.koenkai_gala.s0_opt_host",
            feeYen: 800_000,
            nextStage: { stageId: "the_night", delayWeeks: 2 },
          },
          {
            id: "decline",
            labelPath: "chains.koenkai_gala.s0_opt_decline",
            effects: { politicalCapital: -1 },
          },
        ],
      },
      {
        id: "the_night",
        titlePath: "chains.koenkai_gala.s1_title",
        summaryPath: "chains.koenkai_gala.s1_summary",
        options: [
          {
            id: "press_flesh",
            labelPath: "chains.koenkai_gala.s1_opt_network",
            nextStage: { stageId: "windfall", delayWeeks: 1 },
            effects: { politicalCapital: 2 },
          },
          {
            id: "low_key",
            labelPath: "chains.koenkai_gala.s1_opt_lowkey",
            nextStage: { stageId: "windfall", delayWeeks: 1 },
            effects: { morale: 1 },
          },
        ],
      },
      {
        id: "windfall",
        titlePath: "chains.koenkai_gala.s2_title",
        summaryPath: "chains.koenkai_gala.s2_summary",
        options: [
          {
            id: "bank_it",
            labelPath: "chains.koenkai_gala.s2_opt_bank",
            effects: { funds: 1_500_000, reputation: 1 },
          },
        ],
      },
    ],
  },

  {
    id: "tabloid_leak",
    scope: "player_heya",
    cooldownWeeks: 28,
    trigger: { weight: 5, guard: always },
    stages: [
      {
        id: "tipoff",
        titlePath: "chains.tabloid_leak.s0_title",
        summaryPath: "chains.tabloid_leak.s0_summary",
        options: [
          {
            id: "buy_silence",
            labelPath: "chains.tabloid_leak.s0_opt_buy",
            feeYen: 1_000_000,
            effects: { scandalScore: -4, heyaPressure: -3 },
          },
          {
            id: "lawyer_up",
            labelPath: "chains.tabloid_leak.s0_opt_lawyer",
            feeYen: 600_000,
            nextStage: { stageId: "litigation", delayWeeks: 2 },
          },
          {
            id: "ignore",
            labelPath: "chains.tabloid_leak.s0_opt_ignore",
            nextStage: { stageId: "published", delayWeeks: 1 },
          },
        ],
      },
      {
        id: "litigation",
        titlePath: "chains.tabloid_leak.s1_title",
        summaryPath: "chains.tabloid_leak.s1_summary",
        options: [
          {
            id: "settle",
            labelPath: "chains.tabloid_leak.s1_opt_settle",
            feeYen: 400_000,
            effects: { scandalScore: -2, heyaPressure: -4 },
          },
          {
            id: "fight",
            labelPath: "chains.tabloid_leak.s1_opt_fight",
            effects: { scandalScore: 3, reputation: 1, heyaPressure: 4 },
          },
        ],
      },
      {
        id: "published",
        titlePath: "chains.tabloid_leak.s2_title",
        summaryPath: "chains.tabloid_leak.s2_summary",
        options: [
          {
            id: "press_conference",
            labelPath: "chains.tabloid_leak.s2_opt_presser",
            effects: { scandalScore: -3, reputation: -1, heyaPressure: -5 },
          },
          {
            id: "no_comment",
            labelPath: "chains.tabloid_leak.s2_opt_nocomment",
            effects: { scandalScore: 4, morale: -2, heyaPressure: 6 },
          },
        ],
      },
    ],
  },

  {
    id: "young_star_ego",
    scope: "rikishi",
    cooldownWeeks: 24,
    trigger: { weight: 7, needsRikishi: true, guard: hasSekitori },
    stages: [
      {
        id: "demands",
        titlePath: "chains.young_star_ego.s0_title",
        summaryPath: "chains.young_star_ego.s0_summary",
        options: [
          {
            id: "indulge",
            labelPath: "chains.young_star_ego.s0_opt_indulge",
            feeYen: 300_000,
            nextStage: { stageId: "entitled", delayWeeks: 2 },
            effects: { momentum: 0.3, morale: -1 },
          },
          {
            id: "lay_down_law",
            labelPath: "chains.young_star_ego.s0_opt_law",
            nextStage: { stageId: "humbled", delayWeeks: 2 },
            effects: { morale: 2, welfareRisk: -2 },
          },
        ],
      },
      {
        id: "entitled",
        titlePath: "chains.young_star_ego.s1_title",
        summaryPath: "chains.young_star_ego.s1_summary",
        options: [
          {
            id: "rein_in",
            labelPath: "chains.young_star_ego.s1_opt_rein",
            effects: { morale: 2, welfareRisk: -3, momentum: -0.1 },
          },
          {
            id: "let_ride",
            labelPath: "chains.young_star_ego.s1_opt_ride",
            effects: { momentum: 0.2, welfareRisk: 3 },
          },
        ],
      },
      {
        id: "humbled",
        titlePath: "chains.young_star_ego.s2_title",
        summaryPath: "chains.young_star_ego.s2_summary",
        options: [
          {
            id: "mentor_him",
            labelPath: "chains.young_star_ego.s2_opt_mentor",
            effects: { momentum: 0.2, morale: 3 },
          },
        ],
      },
    ],
  },

  {
    id: "dojo_expansion",
    scope: "player_heya",
    cooldownWeeks: 40,
    trigger: { weight: 4, guard: hasRoster(8) },
    stages: [
      {
        id: "cramped",
        titlePath: "chains.dojo_expansion.s0_title",
        summaryPath: "chains.dojo_expansion.s0_summary",
        options: [
          {
            id: "apply_permit",
            labelPath: "chains.dojo_expansion.s0_opt_permit",
            feeYen: 2_000_000,
            nextStage: { stageId: "review", delayWeeks: 3 },
          },
          {
            id: "make_do",
            labelPath: "chains.dojo_expansion.s0_opt_makedo",
            effects: { morale: -1, rosterFatigue: 3 },
          },
        ],
      },
      {
        id: "review",
        titlePath: "chains.dojo_expansion.s1_title",
        summaryPath: "chains.dojo_expansion.s1_summary",
        options: [
          {
            id: "grease_wheels",
            labelPath: "chains.dojo_expansion.s1_opt_grease",
            feeYen: 1_000_000,
            nextStage: { stageId: "built", delayWeeks: 2 },
            effects: { politicalCapital: -1 },
          },
          {
            id: "wait_it_out",
            labelPath: "chains.dojo_expansion.s1_opt_wait",
            nextStage: { stageId: "denied", delayWeeks: 4 },
          },
        ],
      },
      {
        id: "built",
        titlePath: "chains.dojo_expansion.s2_title",
        summaryPath: "chains.dojo_expansion.s2_summary",
        options: [
          {
            id: "grand_opening",
            labelPath: "chains.dojo_expansion.s2_opt_open",
            effects: { reputation: 3, morale: 4, rosterFatigue: -3 },
          },
        ],
      },
      {
        id: "denied",
        titlePath: "chains.dojo_expansion.s3_title",
        summaryPath: "chains.dojo_expansion.s3_summary",
        options: [
          {
            id: "appeal",
            labelPath: "chains.dojo_expansion.s3_opt_appeal",
            feeYen: 500_000,
            effects: { politicalCapital: 1 },
          },
          {
            id: "shelve",
            labelPath: "chains.dojo_expansion.s3_opt_shelve",
            effects: { morale: -1 },
          },
        ],
      },
    ],
  },

  {
    id: "myoseki_auction",
    scope: "player_heya",
    cooldownWeeks: 48,
    trigger: { weight: 4, guard: always },
    stages: [
      {
        id: "rare_listing",
        titlePath: "chains.myoseki_auction.s0_title",
        summaryPath: "chains.myoseki_auction.s0_summary",
        options: [
          {
            id: "bid_big",
            labelPath: "chains.myoseki_auction.s0_opt_bigbid",
            feeYen: 50_000_000,
            nextStage: { stageId: "won", delayWeeks: 1 },
          },
          {
            id: "bid_cautious",
            labelPath: "chains.myoseki_auction.s0_opt_cautious",
            feeYen: 20_000_000,
            nextStage: { stageId: "outbid", delayWeeks: 1 },
          },
          {
            id: "stay_out",
            labelPath: "chains.myoseki_auction.s0_opt_stayout",
          },
        ],
      },
      {
        id: "won",
        titlePath: "chains.myoseki_auction.s1_title",
        summaryPath: "chains.myoseki_auction.s1_summary",
        options: [
          {
            id: "claim",
            labelPath: "chains.myoseki_auction.s1_opt_claim",
            effects: { reputation: 4, politicalCapital: 3 },
          },
        ],
      },
      {
        id: "outbid",
        titlePath: "chains.myoseki_auction.s2_title",
        summaryPath: "chains.myoseki_auction.s2_summary",
        options: [
          {
            id: "next_time",
            labelPath: "chains.myoseki_auction.s2_opt_next",
            effects: { politicalCapital: -1 },
          },
        ],
      },
    ],
  },
  {
    id: "danpatsu_shiki",
    scope: "player_heya",
    cooldownWeeks: 52,
    trigger: { weight: 4, guard: hasVeteran },
    stages: [
      {
        id: "ceremony_offer",
        titlePath: "chains.danpatsu_shiki.s0_title",
        summaryPath: "chains.danpatsu_shiki.s0_summary",
        options: [
          {
            id: "fund_arena",
            labelPath: "chains.danpatsu_shiki.s0_opt_arena",
            feeYen: 15_000_000,
            nextStage: { stageId: "packed_house", delayWeeks: 4 },
          },
          {
            id: "modest_hall",
            labelPath: "chains.danpatsu_shiki.s0_opt_modest",
            feeYen: 3_000_000,
            nextStage: { stageId: "quiet_rite", delayWeeks: 4 },
          },
          {
            id: "skip",
            labelPath: "chains.danpatsu_shiki.s0_opt_skip",
            nextStage: { stageId: "slighted_veteran", delayWeeks: 2 },
          },
        ],
      },
      {
        id: "packed_house",
        titlePath: "chains.danpatsu_shiki.s1_title",
        summaryPath: "chains.danpatsu_shiki.s1_summary",
        options: [
          {
            id: "honor",
            labelPath: "chains.danpatsu_shiki.s1_opt_honor",
            effects: { reputation: 4, politicalCapital: 3, morale: 4 },
          },
        ],
      },
      {
        id: "quiet_rite",
        titlePath: "chains.danpatsu_shiki.s2_title",
        summaryPath: "chains.danpatsu_shiki.s2_summary",
        options: [
          {
            id: "attend",
            labelPath: "chains.danpatsu_shiki.s2_opt_attend",
            effects: { morale: 3 },
          },
        ],
      },
      {
        id: "slighted_veteran",
        titlePath: "chains.danpatsu_shiki.s3_title",
        summaryPath: "chains.danpatsu_shiki.s3_summary",
        options: [
          {
            id: "send_gift",
            labelPath: "chains.danpatsu_shiki.s3_opt_gift",
            feeYen: 2_000_000,
            effects: { morale: 2 },
          },
          {
            id: "nothing",
            labelPath: "chains.danpatsu_shiki.s3_opt_nothing",
            effects: { reputation: -2, morale: -3 },
          },
        ],
      },
    ],
  },
  {
    id: "fire_safety_order",
    scope: "player_heya",
    cooldownWeeks: 40,
    trigger: { weight: 4, guard: always },
    stages: [
      {
        id: "citation",
        titlePath: "chains.fire_safety_order.s0_title",
        summaryPath: "chains.fire_safety_order.s0_summary",
        options: [
          {
            id: "renovate",
            labelPath: "chains.fire_safety_order.s0_opt_renovate",
            feeYen: 20_000_000,
            nextStage: { stageId: "certified", delayWeeks: 3 },
          },
          {
            id: "patch",
            labelPath: "chains.fire_safety_order.s0_opt_patch",
            feeYen: 4_000_000,
            nextStage: { stageId: "patched", delayWeeks: 2 },
          },
          {
            id: "appeal",
            labelPath: "chains.fire_safety_order.s0_opt_appeal",
            nextStage: { stageId: "appeal_denied", delayWeeks: 3 },
          },
        ],
      },
      {
        id: "certified",
        titlePath: "chains.fire_safety_order.s1_title",
        summaryPath: "chains.fire_safety_order.s1_summary",
        options: [
          {
            id: "done",
            labelPath: "chains.fire_safety_order.s1_opt_done",
            effects: { welfareRisk: -4, reputation: 2 },
          },
        ],
      },
      {
        id: "patched",
        titlePath: "chains.fire_safety_order.s2_title",
        summaryPath: "chains.fire_safety_order.s2_summary",
        options: [
          {
            id: "accept_risk",
            labelPath: "chains.fire_safety_order.s2_opt_accept",
            effects: { welfareRisk: 2 },
          },
        ],
      },
      {
        id: "appeal_denied",
        titlePath: "chains.fire_safety_order.s3_title",
        summaryPath: "chains.fire_safety_order.s3_summary",
        options: [
          {
            id: "comply_now",
            labelPath: "chains.fire_safety_order.s3_opt_comply",
            feeYen: 22_000_000,
            effects: { welfareRisk: -4, politicalCapital: -1 },
          },
          {
            id: "pay_only",
            labelPath: "chains.fire_safety_order.s3_opt_payonly",
            feeYen: 3_000_000,
            effects: { welfareRisk: 3, politicalCapital: -2 },
          },
        ],
      },
    ],
  },
  {
    id: "ichimon_vote",
    scope: "player_heya",
    cooldownWeeks: 26,
    trigger: { weight: 5, guard: always },
    stages: [
      {
        id: "motion",
        titlePath: "chains.ichimon_vote.s0_title",
        summaryPath: "chains.ichimon_vote.s0_summary",
        options: [
          {
            id: "support",
            labelPath: "chains.ichimon_vote.s0_opt_support",
            nextStage: { stageId: "bloc_thanks", delayWeeks: 1 },
          },
          {
            id: "abstain",
            labelPath: "chains.ichimon_vote.s0_opt_abstain",
            nextStage: { stageId: "ignored", delayWeeks: 1 },
          },
          {
            id: "oppose",
            labelPath: "chains.ichimon_vote.s0_opt_oppose",
            nextStage: { stageId: "bloc_anger", delayWeeks: 1 },
          },
        ],
      },
      {
        id: "bloc_thanks",
        titlePath: "chains.ichimon_vote.s1_title",
        summaryPath: "chains.ichimon_vote.s1_summary",
        options: [
          {
            id: "collect",
            labelPath: "chains.ichimon_vote.s1_opt_collect",
            effects: { politicalCapital: 4 },
          },
        ],
      },
      {
        id: "ignored",
        titlePath: "chains.ichimon_vote.s2_title",
        summaryPath: "chains.ichimon_vote.s2_summary",
        options: [
          {
            id: "accept",
            labelPath: "chains.ichimon_vote.s2_opt_accept",
          },
        ],
      },
      {
        id: "bloc_anger",
        titlePath: "chains.ichimon_vote.s3_title",
        summaryPath: "chains.ichimon_vote.s3_summary",
        options: [
          {
            id: "smooth_over",
            labelPath: "chains.ichimon_vote.s3_opt_smooth",
            feeYen: 2_000_000,
            effects: { politicalCapital: 2 },
          },
          {
            id: "stand_ground",
            labelPath: "chains.ichimon_vote.s3_opt_stand",
            effects: { politicalCapital: -3, reputation: 2 },
          },
        ],
      },
    ],
  },
  {
    id: "jungyo_invitation",
    scope: "player_heya",
    cooldownWeeks: 26,
    trigger: { weight: 6, phases: ["interim", "post_basho"], guard: hasRoster(3) },
    stages: [
      {
        id: "invitation",
        titlePath: "chains.jungyo_invitation.s0_title",
        summaryPath: "chains.jungyo_invitation.s0_summary",
        options: [
          {
            id: "send_squad",
            labelPath: "chains.jungyo_invitation.s0_opt_squad",
            nextStage: { stageId: "tour_done", delayWeeks: 3 },
          },
          {
            id: "send_stars",
            labelPath: "chains.jungyo_invitation.s0_opt_stars",
            nextStage: { stageId: "star_strain", delayWeeks: 3 },
          },
          {
            id: "decline",
            labelPath: "chains.jungyo_invitation.s0_opt_decline",
            effects: { politicalCapital: -1 },
          },
        ],
      },
      {
        id: "tour_done",
        titlePath: "chains.jungyo_invitation.s1_title",
        summaryPath: "chains.jungyo_invitation.s1_summary",
        options: [
          {
            id: "bank_it",
            labelPath: "chains.jungyo_invitation.s1_opt_bank",
            effects: { funds: 3_000_000, reputation: 2, rosterFatigue: 8 },
          },
        ],
      },
      {
        id: "star_strain",
        titlePath: "chains.jungyo_invitation.s2_title",
        summaryPath: "chains.jungyo_invitation.s2_summary",
        options: [
          {
            id: "rest",
            labelPath: "chains.jungyo_invitation.s2_opt_rest",
            effects: { morale: 3, rosterFatigue: -5 },
          },
          {
            id: "push_on",
            labelPath: "chains.jungyo_invitation.s2_opt_push",
            effects: { reputation: 2, rosterFatigue: 10, welfareRisk: 3 },
          },
        ],
      },
    ],
  },
  {
    id: "rikishi_marriage",
    scope: "rikishi",
    cooldownWeeks: 52,
    trigger: { weight: 6, needsRikishi: true, guard: hasSekitori },
    stages: [
      {
        id: "proposal",
        titlePath: "chains.rikishi_marriage.s0_title",
        summaryPath: "chains.rikishi_marriage.s0_summary",
        options: [
          {
            id: "bless",
            labelPath: "chains.rikishi_marriage.s0_opt_bless",
            nextStage: { stageId: "announcement", delayWeeks: 1 },
          },
          {
            id: "delay",
            labelPath: "chains.rikishi_marriage.s0_opt_delay",
            nextStage: { stageId: "resentment", delayWeeks: 2 },
          },
          {
            id: "forbid",
            labelPath: "chains.rikishi_marriage.s0_opt_forbid",
            effects: { morale: -4, momentum: -0.2 },
          },
        ],
      },
      {
        id: "announcement",
        titlePath: "chains.rikishi_marriage.s1_title",
        summaryPath: "chains.rikishi_marriage.s1_summary",
        options: [
          {
            id: "celebrate",
            labelPath: "chains.rikishi_marriage.s1_opt_celebrate",
            feeYen: 1_000_000,
            effects: { morale: 4, reputation: 2, momentum: 0.2 },
          },
          {
            id: "low_key",
            labelPath: "chains.rikishi_marriage.s1_opt_lowkey",
            effects: { morale: 2, momentum: 0.1 },
          },
        ],
      },
      {
        id: "resentment",
        titlePath: "chains.rikishi_marriage.s2_title",
        summaryPath: "chains.rikishi_marriage.s2_summary",
        options: [
          {
            id: "apologize",
            labelPath: "chains.rikishi_marriage.s2_opt_apologize",
            effects: { morale: 3, momentum: 0.2 },
          },
          {
            id: "hold_firm",
            labelPath: "chains.rikishi_marriage.s2_opt_hold",
            effects: { morale: -2, momentum: -0.3 },
          },
        ],
      },
    ],
  },
  {
    id: "sandanme_slump",
    scope: "rikishi",
    cooldownWeeks: 20,
    trigger: { weight: 7, needsRikishi: true, guard: hasRoster(3) },
    stages: [
      {
        id: "slump",
        titlePath: "chains.sandanme_slump.s0_title",
        summaryPath: "chains.sandanme_slump.s0_summary",
        options: [
          {
            id: "private_coaching",
            labelPath: "chains.sandanme_slump.s0_opt_coach",
            nextStage: { stageId: "breakthrough", delayWeeks: 2 },
          },
          {
            id: "leave_him",
            labelPath: "chains.sandanme_slump.s0_opt_leave",
            nextStage: { stageId: "drift", delayWeeks: 2 },
          },
          {
            id: "harsh_words",
            labelPath: "chains.sandanme_slump.s0_opt_harsh",
            nextStage: { stageId: "shutdown", delayWeeks: 1 },
          },
        ],
      },
      {
        id: "breakthrough",
        titlePath: "chains.sandanme_slump.s1_title",
        summaryPath: "chains.sandanme_slump.s1_summary",
        options: [
          {
            id: "praise",
            labelPath: "chains.sandanme_slump.s1_opt_praise",
            effects: { momentum: 0.4, morale: 3 },
          },
        ],
      },
      {
        id: "drift",
        titlePath: "chains.sandanme_slump.s2_title",
        summaryPath: "chains.sandanme_slump.s2_summary",
        options: [
          {
            id: "check_in",
            labelPath: "chains.sandanme_slump.s2_opt_checkin",
            effects: { morale: 2, momentum: -0.1 },
          },
        ],
      },
      {
        id: "shutdown",
        titlePath: "chains.sandanme_slump.s3_title",
        summaryPath: "chains.sandanme_slump.s3_summary",
        options: [
          {
            id: "apologize",
            labelPath: "chains.sandanme_slump.s3_opt_apologize",
            effects: { morale: 2, momentum: 0.1 },
          },
          {
            id: "double_down",
            labelPath: "chains.sandanme_slump.s3_opt_double",
            effects: { momentum: -0.3, morale: -3, welfareRisk: 1 },
          },
        ],
      },
    ],
  },
  {
    id: "tokoyama_poached",
    scope: "player_heya",
    cooldownWeeks: 40,
    trigger: { weight: 4, guard: hasStaff },
    stages: [
      {
        id: "offer",
        titlePath: "chains.tokoyama_poached.s0_title",
        summaryPath: "chains.tokoyama_poached.s0_summary",
        options: [
          {
            id: "match",
            labelPath: "chains.tokoyama_poached.s0_opt_match",
            feeYen: 4_000_000,
            nextStage: { stageId: "retained", delayWeeks: 1 },
          },
          {
            id: "let_go",
            labelPath: "chains.tokoyama_poached.s0_opt_letgo",
            nextStage: { stageId: "departure", delayWeeks: 1 },
          },
          {
            id: "guilt_trip",
            labelPath: "chains.tokoyama_poached.s0_opt_guilt",
            effects: { morale: -2, welfareRisk: 1 },
          },
        ],
      },
      {
        id: "retained",
        titlePath: "chains.tokoyama_poached.s1_title",
        summaryPath: "chains.tokoyama_poached.s1_summary",
        options: [
          {
            id: "thank",
            labelPath: "chains.tokoyama_poached.s1_opt_thank",
            effects: { morale: 2 },
          },
        ],
      },
      {
        id: "departure",
        titlePath: "chains.tokoyama_poached.s2_title",
        summaryPath: "chains.tokoyama_poached.s2_summary",
        options: [
          {
            id: "hire_fast",
            labelPath: "chains.tokoyama_poached.s2_opt_hire",
            feeYen: 5_000_000,
            effects: { morale: 1 },
          },
          {
            id: "make_do",
            labelPath: "chains.tokoyama_poached.s2_opt_makedo",
            effects: { morale: -3, welfareRisk: 2, reputation: -1 },
          },
        ],
      },
    ],
  },
  {
    id: "tv_documentary",
    scope: "player_heya",
    cooldownWeeks: 40,
    trigger: { weight: 5, guard: always },
    stages: [
      {
        id: "offer",
        titlePath: "chains.tv_documentary.s0_title",
        summaryPath: "chains.tv_documentary.s0_summary",
        options: [
          {
            id: "open_doors",
            labelPath: "chains.tv_documentary.s0_opt_open",
            nextStage: { stageId: "airing", delayWeeks: 4 },
          },
          {
            id: "limited_access",
            labelPath: "chains.tv_documentary.s0_opt_limited",
            nextStage: { stageId: "bland_cut", delayWeeks: 4 },
          },
          {
            id: "refuse",
            labelPath: "chains.tv_documentary.s0_opt_refuse",
          },
        ],
      },
      {
        id: "airing",
        titlePath: "chains.tv_documentary.s1_title",
        summaryPath: "chains.tv_documentary.s1_summary",
        options: [
          {
            id: "lean_in",
            labelPath: "chains.tv_documentary.s1_opt_leanin",
            effects: { reputation: 4, heyaPressure: 3, morale: -2 },
          },
          {
            id: "distance",
            labelPath: "chains.tv_documentary.s1_opt_distance",
            effects: { reputation: 2, heyaPressure: 1 },
          },
        ],
      },
      {
        id: "bland_cut",
        titlePath: "chains.tv_documentary.s2_title",
        summaryPath: "chains.tv_documentary.s2_summary",
        options: [
          {
            id: "accept",
            labelPath: "chains.tv_documentary.s2_opt_accept",
            effects: { reputation: 1 },
          },
        ],
      },
    ],
  },
];

const byId = new Map(EVENT_CHAIN_REGISTRY.map((c) => [c.id, c]));

/** Look up a chain def by id (undefined-safe). */
export function getChainDef(chainId: string): EventChainDef | undefined {
  return byId.get(chainId);
}
