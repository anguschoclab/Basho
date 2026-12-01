/**
 * v22 consolidation pins — every test encodes the CORRECT contract for a
 * bug-registry-v21 §1a item and must fail (RED) against the pre-fix
 * implementation, then pass once the fix lands.
 *
 * Item ids reference docs/audit/bug-registry-v21.md §1a queue.
 */
import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { phase00_preflight } from "@/engine/tick/phases/phase00_preflight";
import { resolveImpacts } from "@/engine/core/ImpactResolver";

// ── V22-43: tick-driven basho start must schedule Day 1 torikumi ──────────
// initializeBasho returns `matches: []`; the interactive path
// (BashoManager.buildStartBashoImpact) follows it with ensureRollingTorikumi
// which posts Days 1+2. The pre_basho → active_basho tick transition ran
// initializeBasho alone, and advanceBashoDay's ensureRollingTorikumi loops
// `d = currentDay(2)…` — Day 1 was never iterated, so every tick-driven
// basho silently fought 14 makuuchi bout-days instead of 15.
describe("V22-43 — tick-driven basho start schedules Day 1", () => {
  it("pre_basho → active_basho transition posts day-1 matches", () => {
    const world = MockFactory.createWorld({
      cyclePhase: "pre_basho",
      _interimDaysRemaining: 0,
      currentBashoName: "hatsu",
    });
    // 10 makuuchi rikishi spread across three heyas — enough for a real
    // day-1 card (5 bouts) with no same-heya pairing pressure.
    for (let i = 0; i < 10; i++) {
      const r = MockFactory.createRikishi(`mk-${i}`, {
        division: "makuuchi",
        rank: "maegashira",
        rankNumber: i + 1,
        side: i % 2 === 0 ? "east" : "west",
        heyaId: `heya-${i % 3}`,
      });
      world.rikishi.set(r.id, r);
    }
    for (let h = 0; h < 3; h++) {
      const ids = [`mk-${h}`, `mk-${h + 3}`, `mk-${h + 6}`];
      if (h === 0) ids.push("mk-9");
      world.heyas.set(`heya-${h}`, MockFactory.createHeya(`heya-${h}`, { rikishiIds: ids }));
    }

    const resolved = resolveImpacts(world, [phase00_preflight(world)]);
    expect(resolved.cyclePhase).toBe("active_basho");
    expect(resolved.currentBasho).toBeDefined();
    const day1 = (resolved.currentBasho?.matches ?? []).filter((m) => m.day === 1);
    expect(day1.length, "tick-driven basho start must post Day 1 torikumi").toBeGreaterThan(0);
    expect(resolved.currentBasho?.postedThroughDay ?? 0).toBeGreaterThanOrEqual(1);
  });
});
