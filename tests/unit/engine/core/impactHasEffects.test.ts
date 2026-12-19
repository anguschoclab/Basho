/**
 * impactHasEffects — canonical impact-emptiness semantics.
 *
 * Segmentation surfaced a defect class: hand-rolled emptiness checks across
 * the codebase test only a subset of channels (`worldFields` typically) and
 * go silently blind when an impact carries effects exclusively through newer
 * channels (recruitmentUpdates / runtimeUpdates / culturePatches / ...). The
 * canonical helper must treat an impact as effect-bearing when ANY channel
 * carries ANY payload, and empty otherwise — including impacts that merely
 * have empty objects/arrays present in a channel.
 */
import { describe, expect, it } from "vitest";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { PersonIdentity } from "@/engine/types/person";
import type { GovernanceRuling } from "@/engine/types/economy";
import { impactHasEffects } from "@/engine/core/StateImpact";
import type { StateImpact } from "@/engine/core/StateImpact";

describe("impactHasEffects", () => {
  it("treats a totally empty impact as effect-free", () => {
    expect(impactHasEffects({})).toBe(false);
  });

  it("treats metadata-only impacts as effect-free", () => {
    expect(impactHasEffects({ metadata: { source: "test", timestamp: 1 } } as StateImpact)).toBe(
      false
    );
  });

  it("treats empty channel objects as effect-free", () => {
    expect(impactHasEffects({ worldFields: {} })).toBe(false);
    expect(impactHasEffects({ recruitmentUpdates: {} })).toBe(false);
    expect(impactHasEffects({ runtimeUpdates: {} })).toBe(false);
    expect(impactHasEffects({ events: [] })).toBe(false);
    expect(impactHasEffects({ arrayAppends: [] })).toBe(false);
    expect(impactHasEffects({ entities: {} })).toBe(false);
    expect(impactHasEffects({ entities: { rikishiUpdates: new Map() } })).toBe(false);
    expect(impactHasEffects({ personIdentityUpserts: new Map() })).toBe(false);
    expect(impactHasEffects({ culturePatches: new Map() })).toBe(false);
    expect(impactHasEffects({ arrayAppends: [{ field: "governanceLog", items: [] }] })).toBe(false);
  });

  it("detects worldFields payloads", () => {
    expect(impactHasEffects({ worldFields: { week: 3 } })).toBe(true);
  });

  it("detects recruitmentUpdates payloads — the segmentation blindness class", () => {
    expect(impactHasEffects({ recruitmentUpdates: { activeScoutMissions: [] } })).toBe(true);
  });

  it("detects runtimeUpdates payloads", () => {
    expect(impactHasEffects({ runtimeUpdates: { interimDaysRemaining: 4 } })).toBe(true);
  });

  it("detects entity updates", () => {
    expect(impactHasEffects({ entities: { heyaUpdates: new Map([["h1", { funds: 5 }]]) } })).toBe(
      true
    );
  });

  it("detects collection operations", () => {
    expect(impactHasEffects({ collections: { rikishiToRemove: ["r1"] } })).toBe(true);
  });

  it("detects deletedEntities", () => {
    expect(impactHasEffects({ deletedEntities: { rikishiIds: ["r1"] } })).toBe(true);
  });

  it("detects events", () => {
    expect(
      impactHasEffects({
        events: [{ type: "NPC_MANAGER_DECISION", category: "narrative", data: {} }],
      })
    ).toBe(true);
  });

  it("detects personIdentityUpserts and culturePatches", () => {
    expect(impactHasEffects({
      personIdentityUpserts: new Map([
        ["p1", malformedInput<PersonIdentity>({}, "presence-probe — detector reads only map size")],
      ]),
    })).toBe(true);
    expect(impactHasEffects({ culturePatches: new Map([["h1", {}]]) })).toBe(true);
  });

  it("detects non-empty arrayAppends items", () => {
    expect(
      impactHasEffects({
        arrayAppends: [
        { field: "governanceLog", items: [malformedInput<GovernanceRuling>({}, "presence-probe — detector reads only item count")] },
      ],
      })
    ).toBe(true);
  });
});
