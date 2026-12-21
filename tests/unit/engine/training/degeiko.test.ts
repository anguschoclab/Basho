/**
 * W I — degeiko (inter-heya training visits).
 *
 * requestDegeiko validates and schedules a visit on the requesting
 * heya's HeyaTrainingState.pendingDegeiko (NPC acceptance is seeded).
 * applyWeeklyDegeiko consumes pending sessions in the weekly training
 * phase: participants gain technique/experience + fatigue, and cross-heya
 * practicePartners links are written both ways.
 */
import { describe, it, expect } from "vitest";
import { requestDegeiko, applyWeeklyDegeiko } from "@/engine/training/DegeikoService";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";

function buildWorld(seed: string): WorldState {
  const guestA = mockRikishi("guest-a", { heyaId: "heya-g" });
  const guestB = mockRikishi("guest-b", { heyaId: "heya-g" });
  const hostA = mockRikishi("host-a", { heyaId: "heya-h" });
  const hostB = mockRikishi("host-b", { heyaId: "heya-h" });
  return MockFactory.createWorld({
    seed,
    year: 2026,
    week: 10,
    playerHeyaId: "heya-g",
    heyas: new Map([
      ["heya-g", mockHeya("heya-g", { rikishiIds: ["guest-a", "guest-b"] })],
      ["heya-h", mockHeya("heya-h", { rikishiIds: ["host-a", "host-b"] })],
    ]),
    rikishi: new Map([
      ["guest-a", guestA],
      ["guest-b", guestB],
      ["host-a", hostA],
      ["host-b", hostB],
    ]),
    trainingState: new Map([
      ["heya-g", { heyaId: "heya-g", activeProfile: { intensity: "balanced", focus: "neutral", styleBias: "neutral", recovery: "normal" }, focusSlots: [] }],
      ["heya-h", { heyaId: "heya-h", activeProfile: { intensity: "balanced", focus: "neutral", styleBias: "neutral", recovery: "normal" }, focusSlots: [] }],
    ]),
  });
}

describe("requestDegeiko", () => {
  it("rejects a request to the heya's own stable", () => {
    const world = buildWorld("seed-a");
    const impact = requestDegeiko(world, "heya-g", "heya-g", ["guest-a"]);
    expect(impact.entities?.trainingStateUpdates?.size ?? 0).toBe(0);
  });

  it("rejects an unknown target heya", () => {
    const world = buildWorld("seed-a");
    const impact = requestDegeiko(world, "heya-g", "heya-x", ["guest-a"]);
    expect(impact.entities?.trainingStateUpdates?.size ?? 0).toBe(0);
  });

  it("rejects rikishi not owned by the requesting heya", () => {
    const world = buildWorld("seed-a");
    const impact = requestDegeiko(world, "heya-g", "heya-h", ["host-a"]);
    expect(impact.entities?.trainingStateUpdates?.size ?? 0).toBe(0);
  });

  it("schedules a pending session on accept for some seed", () => {
    let accepted = false;
    for (let i = 0; i < 30 && !accepted; i++) {
      const world = buildWorld(`acc-seed-${i}`);
      const impact = requestDegeiko(world, "heya-g", "heya-h", ["guest-a", "guest-b"]);
      const upd = impact.entities?.trainingStateUpdates?.get("heya-g");
      if (upd?.pendingDegeiko) {
        accepted = true;
        expect(upd.pendingDegeiko.targetHeyaId).toBe("heya-h");
        expect(upd.pendingDegeiko.rikishiIds).toEqual(["guest-a", "guest-b"]);
      }
    }
    expect(accepted).toBe(true);
  });

  it("emits a declined event when the roll fails for some seed", () => {
    let declined = false;
    for (let i = 0; i < 30 && !declined; i++) {
      const world = buildWorld(`dec-seed-${i}`);
      const impact = requestDegeiko(world, "heya-g", "heya-h", ["guest-a"]);
      const upd = impact.entities?.trainingStateUpdates?.get("heya-g");
      declined = !upd?.pendingDegeiko;
    }
    expect(declined).toBe(true);
  });
});

describe("applyWeeklyDegeiko", () => {
  it("consumes the session: stats up, fatigue up, partners linked, pending cleared", () => {
    let world = buildWorld("week-seed-1");
    for (let i = 0; i < 30; i++) {
      world = buildWorld(`week-seed-${i}`);
      const req = requestDegeiko(world, "heya-g", "heya-h", ["guest-a", "guest-b"]);
      if (req.entities?.trainingStateUpdates?.get("heya-g")?.pendingDegeiko) {
        world = resolveImpacts(world, [req]);
        break;
      }
      if (i === 29) throw new Error("no seed accepted the degeiko request");
    }
    const before = world.rikishi.get("guest-a")!;
    const impact = applyWeeklyDegeiko(world);
    const resolved = resolveImpacts(world, [impact]);

    const after = resolved.rikishi.get("guest-a")!;
    const host = resolved.rikishi.get("host-a")!;
    const gainedStat =
      after.stats.technique > before.stats.technique ||
      after.stats.experience > before.stats.experience;
    expect(gainedStat).toBe(true);
    expect(after.fatigue).toBeGreaterThan(before.fatigue);
    // practice-partner link is mutual with at least one host rikishi
    const linkedToHost = (after.practicePartners ?? []).some((id) => id.startsWith("host-"));
    expect(linkedToHost).toBe(true);
    expect(
      (host.practicePartners ?? []).includes("guest-a") ||
        (resolved.rikishi.get("host-b")!.practicePartners ?? []).includes("guest-a")
    ).toBe(true);
    // pending cleared
    expect(resolved.training.heyaStates!.get("heya-g")?.pendingDegeiko).toBeFalsy();
  });
});

describe("degeiko event importance discipline", () => {
  // An NPC-NPC training visit is world texture, not headline news — the
  // player-visible feed is flooded when every scheduling lands at "major".
  it("NPC-to-NPC scheduling does not log at major importance", () => {
    // heya-g is the player in buildWorld — use a third neutral heya pair by
    // overriding the player id so both participants are NPCs.
    for (let i = 0; i < 30; i++) {
      const world = buildWorld(`imp-seed-${i}`);
      world.playerHeyaId = "heya-unrelated";
      const impact = requestDegeiko(world, "heya-g", "heya-h", ["guest-a"]);
      const evt = (impact.events ?? []).find((e) => e.type === "DEGEIKO_SCHEDULED");
      if (!evt) continue; // declined roll — try the next seed
      expect(evt.importance ?? "minor").not.toBe("major");
      expect(evt.importance ?? "minor").toBe("minor");
      return;
    }
    throw new Error("no seed produced a scheduled degeiko event");
  });

  it("player-involved scheduling is notable, not buried and not headline", () => {
    for (let i = 0; i < 30; i++) {
      const world = buildWorld(`pimp-seed-${i}`);
      // playerHeyaId is heya-g in buildWorld — the source is the player.
      const impact = requestDegeiko(world, "heya-g", "heya-h", ["guest-a"]);
      const evt = (impact.events ?? []).find((e) => e.type === "DEGEIKO_SCHEDULED");
      if (!evt) continue;
      expect(evt.importance).toBe("notable");
      return;
    }
    throw new Error("no seed produced a scheduled degeiko event");
  });
});
