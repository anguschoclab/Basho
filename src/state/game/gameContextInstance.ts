import { createContext } from "react";
import type { GamePhase, GameState } from "@/state/game/gameTypes";
import type { UIDigest } from "@/presenters/uiDigest";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import { type SaveSlotInfo } from "@/engine/persistence/saveload";
import { type HolidayConfig } from "@/engine/calendar/holiday";
import { getMatchesForDay } from "@/state/game/gameHelpers";

export type { GamePhase, GameState } from "@/state/game/gameTypes";

export interface GameContextValue {
  state: GameState;
  digest: UIDigest | null;
  isPending: boolean;
  createWorld: (
    seed: string,
    playerHeyaId?: string,
    oyakataConfig?: import("@/engine/types/oyakata").OyakataCreationConfig
  ) => void;
  setPhase: (phase: GamePhase) => void;
  startBasho: () => void;
  advanceDay: () => void;
  /** Returns false when drop-guarded (tick in flight) — callers can keep pre-match UI open. */
  simulateBout: (boutIndex: number, boutId?: string) => boolean;
  setBoutTactic: (boutId: string, tactic: import("@/engine/types/combat").BoutTactic) => void;
  simulateAllBouts: () => void;
  endDay: () => void;
  endBasho: () => boolean;
  simFullBasho: () => void;
  tickMultipleDays: (days: number) => void;
  advanceInterim: (weeks?: number) => void;
  advanceOneDay: () => void;
  issueRuling: (rulingId: string, severity: "lenient" | "standard" | "harsh") => void;
  goOnHoliday: (config: HolidayConfig) => void;
  saveToSlot: (slotName: string) => boolean;
  loadFromSlot: (slotName: string) => boolean;
  loadWorldDirect: (world: WorldState) => void;
  quickSave: () => boolean;
  loadFromAutosave: () => boolean;
  hasAutosave: () => boolean;
  getSaveSlots: () => SaveSlotInfo[];
  getRikishi: (id: string) => Rikishi | undefined;
  getHeya: (id: string) => Heya | undefined;
  getCurrentDayMatches: () => ReturnType<typeof getMatchesForDay>;
  getStandings: () => Array<{ rikishi: Rikishi; wins: number; losses: number }>;
  updateWorld: (world: WorldState) => void;
  /** Push the current state.world to the worker (revision-bump sync with
   *  tick-in-flight retry — pair with updateWorld for UI-side world edits). */
  syncWorld: () => void;
  advanceTutorialStep: (step: import("@/engine/types/tutorial").TutorialStep) => void;
  setTutorialFlag: (flag: keyof import("@/engine/types/tutorial").TutorialFlags) => void;
  finishExhibition: (
    flag: keyof import("@/engine/types/tutorial").TutorialFlags,
    step: import("@/engine/types/tutorial").TutorialStep
  ) => void;
  completeTutorial: () => void;
  buildInfrastructure: (
    heyaId: string,
    facilityId: import("@/engine/types/infrastructure").FacilityId
  ) => void;
  repairInfrastructure: (
    heyaId: string,
    facilityId: import("@/engine/types/infrastructure").FacilityId
  ) => void;
  assignMentor: (mentorId: string, apprenticeId: string) => void;
  removeMentor: (apprenticeId: string) => void;
  addSparringPair: (heyaId: string, aId: string, bId: string) => void;
  removeSparringPair: (heyaId: string, aId: string, bId: string) => void;
  bookmarkEntity: (entityType: string, entityId: string, note?: string) => void;
  unbookmarkEntity: (entityType: string, entityId: string) => void;
  updateBookmarkNote: (entityType: string, entityId: string, note: string) => void;
  isBookmarked: (entityType: string, entityId: string) => boolean;
  recruitSponsor: (sponsorId: string) => boolean;
  applyPressConference: (
    heyaId: string,
    effects: { reputation: number; morale: number; mediaHeat: number }
  ) => void;
  setHeyaDiet: (heyaId: string, diet: import("@/engine/types/economy").DietRegimen) => void;
  retireRikishi: (rikishiId: string, reason: string) => void;
  spendPoliticalCapital: (heyaId: string, amount: number) => void;
  setScoutingInvestment: (
    rikishiId: string,
    investment: import("@/engine/types/narrative").ScoutingInvestment
  ) => boolean;
  setKeshoConfig: (
    rikishiId: string,
    config: Partial<import("@/engine/types/keshoMawashi").KeshoMawashi>
  ) => void;
  investInFacility: (
    heyaId: string,
    axis: import("@/engine/economy/facilities").FacilityAxis,
    points: number
  ) => void;
}

export const GameContext = createContext<GameContextValue | null>(null);
