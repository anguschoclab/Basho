import { describe, it, expect } from "vitest";
import {
  scanHandWrittenEventText,
  type HandWriterEntry,
} from "@tests/helpers/eventCorpus/handWriterScan";

/**
 * eventHandWriterScan — the producer-inventory enforcement gate (D4 Phase 1).
 *
 * ImpactResolver's presentation fallback chain gives producer-supplied
 * `data.title`/`data.summary` PRECEDENCE over central resolution — hand-written
 * prose embedded in the structured payload. The relocation requires a complete,
 * enforced inventory of every producer that does this, each dispositioned as
 * either (a) converted to structured context or (b) accepted as authored
 * producer content. This scan pins the inventory exactly so it can neither
 * silently grow nor silently shrink without deliberate review.
 *
 * Variable-referenced data payloads are not statically visible to the scanner
 * — in-vivo runtime capture (the corpus probe) cross-checks that gap.
 *
 * The pinned list is the PRE-RELOCATION inventory — the complete map of what
 * implementation must disposition.
 */

describe("hand-written event text producer inventory", () => {
  it("scanner sanity — finds the known hand-writers and terminates balanced extraction", () => {
    const entries = scanHandWrittenEventText();
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) {
      expect(e.file).toMatch(/^engine\//);
      expect(e.keys.length).toBeGreaterThan(0);
    }
  });

  it("the complete inventory of data.title/data.summary producers is pinned exactly", () => {
    const entries = scanHandWrittenEventText();
    // PRE-RELOCATION INVENTORY (pinned 2026-12-22), DISPOSITIONED 2026-12-23:
    // every entry below is ACCEPTED as authored producer content (disposition b)
    // after per-file review. None is a factual restatement the central policy
    // could regenerate — they are BardEngine-resolved narrative prose
    // (npc/execution, phase06_narrative, culturalActions), committee/decision
    // rationales (PrizeDistribution, LoopDecisionEngine, CrisisService), or
    // dramatic-event prose with no central-policy equivalent (weeklyTraining
    // prodigy_burnout, WorldCircuitService, scoutMissions, physioPurchase).
    // Producer-authored content is correct-by-design under the phase-1
    // contract: data.title/data.summary freeze at apply time as CONTENT and
    // resolution prefers them. Conversion of the factual-interpolation
    // minority (scoutMissions/physioPurchase/BanzukePublisher) is optional
    // future cleanup with zero bundle-weight benefit — the relocation weight
    // was the central presentation module, already moved.
    //
    // This list must never grow silently: any NEW hand-writer is a review
    // event — either convert it to structured context or consciously accept
    // it here.
    const PINNED: HandWriterEntry[] = [
    { file: "engine/achievements/AchievementService.ts", keys: ["data.title"] },
    { file: "engine/banzuke/BanzukePublisher.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/banzuke/publish/movements.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/events/chains/chainService.ts", keys: ["data.summary"] },
    // L5 conscious acceptance: the torikumi-influence whisper is producer-
    // generated narrative prose from the canonical registration module
    // (minor-visibility rumor text, no factual interpolation) — same class
    // as the accepted npc/execution content above.
    { file: "engine/governance/services/PoliticalFavorsService.ts", keys: ["data.summary"] },
    { file: "engine/governance/services/RikishiCouncilService.ts", keys: ["data.title"] },
    { file: "engine/health/InjuredEncouragement.ts", keys: ["data.title"] },
    { file: "engine/health/physioPurchase.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/lifecycle/PrizeDistribution.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/narrative/CrisisService.ts", keys: ["data.title"] },
    { file: "engine/npc/decision/LoopDecisionEngine.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/npc/execution.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/recruitment/scoutMissions.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/recruitment/YouthAcademyService.ts", keys: ["data.title"] },
    { file: "engine/tick/phases/phase06_narrative.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/training/weeklyTraining.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/training/WeightJourney.ts", keys: ["data.title"] },
    { file: "engine/uranai/culturalActions.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/uranai/datePreparation.ts", keys: ["data.summary", "data.title"] },
    { file: "engine/worldCircuit/WorldCircuitService.ts", keys: ["data.title"] },
    ];
    expect(entries).toEqual(PINNED);
  });
});
