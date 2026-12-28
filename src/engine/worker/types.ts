import type { WorldState } from "@/engine/types/world";
import type { UIDigest } from "./digestProjections";

/**
 * Worker protocol version. Bump on ANY breaking command/event shape change.
 * Zero-backcompat policy: legacy shapes are deleted, not migrated — a version
 * mismatch must surface as an error rather than silently desynchronize.
 */
export const WORKER_PROTOCOL_VERSION = 3;

/**
 * Uniform handler outcome. Migrated handlers must return exactly one result:
 * "applied" means the command's mutation was committed; "rejected" means
 * validation refused it and the world is untouched. The dispatcher posts one
 * COMMAND_RESULT event per migrated command so the UI can surface rejections
 * rather than assuming success.
 */
export type CommandResult = { status: "applied" } | { status: "rejected"; reason: string };

/** UI -> Worker Commands */
export type EngineCommand =
  | {
      type: "START_WORLD";
      seed: string;
      playerHeyaId?: string;
      oyakataConfig?: import("@/engine/types/oyakata").OyakataCreationConfig;
    }
  | { type: "LOAD_WORLD"; world: WorldState; clientRevision: number }
  | { type: "TICK_DAY" }
  | { type: "TICK_MULTIPLE_DAYS"; days: number }
  | {
      type: "OFFER_CONTRACT";
      candidateId: string;
      heyaId: string;
      offerType?: "standard" | "aggressive";
      interest?: "low" | "medium" | "high" | "all_in";
    }
  | {
      type: "SEND_SCOUT";
      heyaId: string;
      scoutStaffId: string;
      tier: "local" | "national" | "international";
    }
  | { type: "HIRE_STAFF_CANDIDATE"; heyaId: string; candidateId: string }
  | {
      type: "SET_RIKISHI_DIET";
      rikishiId: string;
      diet: import("@/engine/types/economy").DietRegimen | null;
    }
  | { type: "SET_RIKISHI_EFFORT"; rikishiId: string; effort: "light" | "standard" | "hard" }
  | { type: "BUY_PHYSIO"; rikishiId: string }
  | {
      type: "SCOUT_POOL";
      pool: import("@/engine/types/talent").TalentPoolType;
      revealCount: number;
    }
  | { type: "SCOUT_CANDIDATE"; candidateId: string; effort: number }
  | { type: "POACH_CANDIDATE"; candidateId: string; heyaId: string }
  | {
      type: "RESOLVE_CRISIS";
      crisisId: string;
      choice: string;
    }
  | { type: "BUY_MYOSEKI"; myosekiId: string; buyerId: string; buyerHeyaId: string }
  | { type: "LEASE_MYOSEKI"; myosekiId: string; buyerId: string }
  | { type: "LIST_MYOSEKI_FOR_SALE"; myosekiId: string; holderId: string; askingPrice?: number }
  | { type: "RETURN_MYOSEKI_LEASE"; myosekiId: string; holderId: string }
  | { type: "RENEW_SPONSOR"; relationshipId: string; sponsorId: string }
  | { type: "REQUEST_BAILOUT"; heyaId: string }
  | { type: "PREPAY_LOAN"; heyaId: string; loanId: string }
  | { type: "LIST_FOR_TRANSFER"; heyaId: string; rikishiId: string }
  | { type: "MAKE_TRANSFER_OFFER"; heyaId: string; listingId: string; amountYen: number }
  | { type: "WITHDRAW_TRANSFER"; heyaId: string; listingId: string }
  | { type: "HIRE_STAFF"; heyaId: string; role: import("@/engine/types/staff").StaffRole }
  | { type: "FIRE_STAFF"; heyaId: string; staffId: string }
  | { type: "TRIGGER_SUCCESSION"; heyaId: string; successorId: string }
  | {
      type: "SET_TRAINING_STATE";
      heyaId: string;
      trainingState: import("@/engine/types/training").HeyaTrainingState;
    }
  | {
      type: "REQUEST_POLITICAL_FAVOR";
      heyaId: string;
      favorId: string;
      /** C11.4 — torikumi influence spec (matchmaking_avoid favor only). */
      influenceSpec?: {
        direction?: "attract" | "avoid";
        targetHeyaId?: string;
        boutsTotal?: number;
      };
    }
  | {
      type: "CHANGE_ICHIMON";
      heyaId: string;
      ichimon: import("@/engine/types/economy").IchimonName;
    }
  | { type: "HANDLE_MEDIA_EVENT"; eventId: string; choice: string }
  | { type: "ISSUE_RULING"; rulingId: string; severity: "lenient" | "standard" | "harsh" }
  | { type: "PAUSE_SIM" }
  | { type: "RESUME_SIM" }
  | { type: "RESOLVE_LOOP_DECISION"; decisionId: string; optionId: string }
  | { type: "WITHDRAW_RIKISHI"; rikishiId: string }
  | { type: "TREAT_INJURY"; rikishiId: string; weeks: number }
  | {
      type: "INVEST_IN_FACILITY";
      heyaId: string;
      axis: import("@/engine/economy/facilities").FacilityAxis;
      points: number;
    }
  | {
      type: "BUILD_INFRASTRUCTURE";
      heyaId: string;
      facilityId: import("@/engine/types/infrastructure").FacilityId;
    }
  | {
      type: "REPAIR_INFRASTRUCTURE";
      heyaId: string;
      facilityId: import("@/engine/types/infrastructure").FacilityId;
    }
  | { type: "ASSIGN_MENTOR"; mentorId: string; apprenticeId: string }
  | { type: "REMOVE_MENTOR"; apprenticeId: string }
  | { type: "ADD_SPARRING_PAIR"; heyaId: string; aId: string; bId: string }
  | { type: "REMOVE_SPARRING_PAIR"; heyaId: string; aId: string; bId: string }
  | { type: "REQUEST_DEGEIKO"; heyaId: string; targetHeyaId: string; rikishiIds: string[] }
  | { type: "BOOKMARK_ENTITY"; entityType: string; entityId: string; note?: string }
  | { type: "UNBOOKMARK_ENTITY"; entityType: string; entityId: string }
  | { type: "UPDATE_BOOKMARK_NOTE"; entityType: string; entityId: string; note: string }
  | { type: "ADVANCE_TUTORIAL_STEP"; step: import("@/engine/types/tutorial").TutorialStep }
  | { type: "SET_TUTORIAL_FLAG"; flag: keyof import("@/engine/types/tutorial").TutorialFlags }
  | {
      type: "FINISH_EXHIBITION";
      flag: keyof import("@/engine/types/tutorial").TutorialFlags;
      step: import("@/engine/types/tutorial").TutorialStep;
    }
  | { type: "COMPLETE_TUTORIAL" }
  | {
      type: "APPLY_PRESS_CONFERENCE";
      heyaId: string;
      reputationDelta: number;
      moraleDelta: number;
      mediaHeatDelta: number;
    }
  | { type: "SET_HEYA_DIET"; heyaId: string; diet: import("@/engine/types/economy").DietRegimen }
  | { type: "RETIRE_RIKISHI"; rikishiId: string; reason: string }
  | { type: "SPEND_POLITICAL_CAPITAL"; heyaId: string; amount: number }
  | { type: "RECRUIT_SPONSOR"; heyaId: string; sponsorId: string }
  | {
      type: "SET_SCOUTING_INVESTMENT";
      rikishiId: string;
      investment: import("@/engine/types/narrative").ScoutingInvestment;
    }
  | {
      type: "SET_KESHO_CONFIG";
      rikishiId: string;
      config: Partial<import("@/engine/types/keshoMawashi").KeshoMawashi>;
    }
  | {
      type: "ACCEPT_EXHIBITION";
      heyaId: string;
      invitationId: string;
      rikishiId?: string;
    }
  | {
      type: "DECLINE_EXHIBITION";
      heyaId: string;
      invitationId: string;
    }
  | {
      type: "GO_ON_HOLIDAY";
      config: import("@/engine/calendar/holiday").HolidayConfig;
    }
  | {
      type: "SET_TSUKEBITO";
      seniorId: string;
      tsukebitoIds: string[];
    }
  | {
      type: "REMOVE_TSUKEBITO";
      seniorId: string;
      juniorId: string;
    }
  | {
      type: "BUILD_FOREIGN_ACADEMY";
      heyaId: string;
      region: import("@/engine/worldCircuit/WorldCircuitService").ExhibitionRegion;
    }
  | {
      type: "BUILD_YOUTH_ACADEMY";
      heyaId: string;
    }
  | {
      type: "UPGRADE_YOUTH_ACADEMY";
      heyaId: string;
    }
  | {
      type: "INVEST_ACADEMY";
      heyaId: string;
      amount: number;
    }
  | {
      type: "HIRE_ACADEMY_STAFF";
      heyaId: string;
      role: import("@/engine/types/academy").AcademyStaffRole;
    }
  | {
      type: "PROMOTE_INTAKE";
      heyaId: string;
      prospectId: string;
    }
  | {
      type: "MANAGE_ACADEMY";
      heyaId: string;
      region: import("@/engine/worldCircuit/WorldCircuitService").ExhibitionRegion;
      config: import("@/engine/types/academy").AcademyConfig;
    }
  | {
      type: "PROPOSE_COUNCIL_MOTION";
      heyaId: string;
      motionType: import("@/engine/types/rikishiCouncil").RikishiCouncilMotionType;
    }
  | {
      type: "VOTE_COUNCIL_MOTION";
      motionId: string;
      vote: "for" | "against";
    }
  | {
      type: "SET_RITUAL_POLICY";
      heyaId: string;
      policy: import("@/engine/types/uranai").RitualPolicy;
    }
  | {
      type: "CONSULT_URANAI";
      heyaId: string;
      targetPersonId: string;
      tradition: import("@/engine/types/person").UranaiTradition;
    }
  | {
      type: "PERFORM_RITUAL";
      heyaId: string;
      targetPersonId: string;
      ritual: import("@/engine/types/uranai").CulturalRitualKind;
    }
  | {
      type: "SCHEDULE_CULTURAL_EVENT";
      heyaId: string;
      targetPersonId: string;
      eventKind: import("@/engine/types/uranai").CulturalEventKind;
      date: import("@/engine/calendar/civilDate").CivilDate;
    }
  | { type: "PLAYER_FOUND_STABLE" };

/** Worker -> UI Events */
export type WorkerEvent =
  | { type: "READY"; worldExists: boolean; protocolVersion: number }
  | {
      type: "TICK_COMPLETED";
      /** Absent when the tick completed against a null world — there is no
       *  digest to emit, and the store must keep its last one. */
      digest?: UIDigest;
      digestRevision?: number;
    }
  | { type: "DIGEST_UPDATED"; digest: UIDigest; digestRevision?: number }
  | {
      type: "WORLD_UPDATED";
      world: WorldState;
      version: number;
      /** True only when posted inside a pendingTick command's execution —
       *  the main thread must not treat a queued non-tick command's sync as
       *  tick completion. */
      clearsPendingTick?: boolean;
    }
  | { type: "WORLD_SYNCED"; clientRevision: number }
  | {
      type: "COMMAND_RESULT";
      commandType: EngineCommand["type"];
      status: "applied" | "rejected";
      reason?: string;
    }
  | { type: "ERROR"; message: string }
  | { type: "PROGRESS"; message: string; current: number; total: number }
  | {
      type: "PERF_TRACE";
      trace: Array<{ phaseName: string; durationMs: number; impactSize?: number }>;
    };
