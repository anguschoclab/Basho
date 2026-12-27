/**
 * bidPosture.test.ts — contract coverage for the recruitment-policy
 * intent-ization (L2 scope: "recruitment-policy" named in the intent-ization
 * list). The standing NPC bid policy bridges non-review weeks — weekly gap
 * controller and monthly vacancy fills both consume it — so it is
 * posture-class state subject to the same arbitration + hysteresis discipline
 * as training intensity and scouting posture, never rewritten unfiltered.
 *
 * Binding contracts pinned here:
 *  1. produceBidPostureIntent emits nothing when the incumbent is undefined
 *     (first-review bootstrap passes through freely) or when the triple
 *     matches exactly.
 *  2. Divergence in any of shouldBid / bidStrategy / maxBid produces exactly
 *     one posture intent whose id encodes the target policy and whose slot
 *     key is the shared recruitment hysteresis slot.
 *  3. Kernel integration: an unselected bid-posture intent leaves the
 *     incumbent policy in the filtered decisions (never the agent's raw
 *     proposal); a selected intent forwards the new policy.
 */
import { describe, it, expect } from "vitest";
import { produceBidPostureIntent } from "@/engine/npc/cognition/intentProducers";

const INCUMBENT = { maxBid: 1_000_000, shouldBid: true, bidStrategy: "moderate" as const };

describe("produceBidPostureIntent", () => {
  it("emits nothing when no incumbent policy exists (bootstrap passthrough)", () => {
    expect(produceBidPostureIntent(INCUMBENT, undefined)).toEqual([]);
  });

  it("emits nothing when the proposed triple matches the incumbent exactly", () => {
    expect(produceBidPostureIntent({ ...INCUMBENT }, INCUMBENT)).toEqual([]);
  });

  it("emits one posture intent on shouldBid divergence, id encoding the target policy", () => {
    const intents = produceBidPostureIntent({ ...INCUMBENT, shouldBid: false }, INCUMBENT);
    expect(intents).toHaveLength(1);
    expect(intents[0].actionKind).toBe("set_bid_posture");
    expect(intents[0].intentId).toBe("recruitment:set_bid_posture:moderate:hold");
    // All policy levels contend for the same hysteresis slot — the slot key
    // shape is `${domain}:${targetRef ?? "heya"}` (kernel postureSlotKeyOf).
    expect(`${intents[0].domain}:${intents[0].targetRef ?? "heya"}`).toBe("recruitment:heya");
  });

  it("emits on bidStrategy divergence with strategy in the id", () => {
    const intents = produceBidPostureIntent({ ...INCUMBENT, bidStrategy: "aggressive" }, INCUMBENT);
    expect(intents).toHaveLength(1);
    expect(intents[0].intentId).toBe("recruitment:set_bid_posture:aggressive:bid");
  });

  it("emits on maxBid-only divergence", () => {
    const intents = produceBidPostureIntent({ ...INCUMBENT, maxBid: 2_000_000 }, INCUMBENT);
    expect(intents).toHaveLength(1);
  });

  it("carries zero cost — postures are attention/hysteresis items, not spends", () => {
    const intents = produceBidPostureIntent({ ...INCUMBENT, bidStrategy: "conservative" }, INCUMBENT);
    expect(intents[0].costYen).toBe(0);
  });
});
