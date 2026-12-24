import { describe, expect, it } from "vitest";
import { phase_pre_basho_assessment } from "@/engine/tick/phases/phase_pre_basho_assessment";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";

/** W AA10 — NPC defiance: a seeded minority refuses the withdrawal advice. */
describe("phase_pre_basho_assessment — NPC defiance", () => {
  function injuredNpc(id: string) {
    return createRikishiFixture(id, {
      heyaId: "npc-heya",
      injured: true,
      injuryStatus: { type: "sprain", severity: "serious", weeksRemaining: 6 },
      injuryWeeksRemaining: 6,
    });
  }

  it("defying NPCs skip the kyujo write and log a defiance event", () => {
    // 40 injured NPCs at 12% defy — deterministic seed guarantees both
    // branches fire (P(zero defiers) ≈ 0.88^40 < 1%).
    const rikishi = new Map();
    for (let i = 0; i < 40; i++) rikishi.set(`r${i}`, injuredNpc(`r${i}`));
    const world = createWorldFixture({
      rikishi,
      cyclePhase: "pre_basho",
      playerHeyaId: "player-heya",
      runtime: { interimDaysRemaining: 10 },
      calendar: { currentWeek: 5 },
    });
    world.activeRikishiIds = new Set(rikishi.keys());

    const impact = phase_pre_basho_assessment(world);

    const kyujoUpdates = [...(impact.entities?.rikishiUpdates?.entries() ?? [])].filter(
      ([, changes]) => changes.isKyujo === true
    );
    const defiedIds = new Set(
      (impact.events ?? [])
        .filter(
          (e) => e.type === "MEDICAL_REPORT" && e.data?.incident === "Defied Withdrawal Advice"
        )
        .map((e) => e.data?.rikishiId)
    );
    expect(kyujoUpdates.length + defiedIds.size).toBe(40);
    expect(defiedIds.size).toBeGreaterThan(0);
    // Defied rikishi must NOT appear in the kyujo write set.
    for (const [id] of kyujoUpdates) expect(defiedIds.has(id)).toBe(false);
  });

  it("is deterministic — same world seed, same defiance set", () => {
    const build = () => {
      const rikishi = new Map();
      for (let i = 0; i < 20; i++) rikishi.set(`r${i}`, injuredNpc(`r${i}`));
      const world = createWorldFixture({
        rikishi,
        cyclePhase: "pre_basho",
        playerHeyaId: "player-heya",
        runtime: { interimDaysRemaining: 10 },
        calendar: { currentWeek: 5 },
      });
      world.activeRikishiIds = new Set(rikishi.keys());
      return world;
    };
    const ids = (imp: ReturnType<typeof phase_pre_basho_assessment>) =>
      (imp.events ?? [])
        .filter((e) => e.data?.incident === "Defied Withdrawal Advice")
        .map((e) => e.data?.rikishiId)
        .sort((x, y) => ((x ?? "") < (y ?? "") ? -1 : (x ?? "") > (y ?? "") ? 1 : 0));
    const a = phase_pre_basho_assessment(build());
    const b = phase_pre_basho_assessment(build());
    expect(ids(a)).toEqual(ids(b));
  });
});
