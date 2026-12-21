import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import {
  createPersonIdentity,
  collectHumanPersonReferences,
} from "@/engine/generation/PersonIdentityService";
import { GlobalCupService } from "@/engine/economy/GlobalCupService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";

describe("Global Cup person identity", () => {
  it("preserves elite rikishi identity and mints foreign identities for generated challengers", () => {
    const rikishi = Array.from({ length: 6 }, (_, i) =>
      mockRikishi(`r-${i}`, {
        rank: i === 0 ? "yokozuna" : "maegashira",
        division: "makuuchi",
        personId: `p-${i}`,
        injured: false,
      })
    );
    const people = new Map(
      rikishi.map((r) => [
        r.personId!,
        createPersonIdentity({ id: r.personId!, seed: "cup", birthYear: r.birthYear }),
      ])
    );
    const world = MockFactory.createWorld({
      seed: "cup-identity",
      year: 2026,
      rikishi: new Map(rikishi.map((r) => [r.id, r])),
      activeRikishiIds: new Set(rikishi.map((r) => r.id)),
      personIdentities: people,
    });
    const next = resolveImpacts(world, [GlobalCupService.initializeTournament(world)]);
    const participants = next.competition.globalCup?.participants ?? [];
    expect(participants).toHaveLength(8);
    for (const r of rikishi) {
      expect(participants.find((p) => p.rikishiId === r.id)?.personId).toBe(r.personId);
    }
    const challengers = participants.filter((p) => p.isChallenger);
    expect(challengers).toHaveLength(2);
    for (const challenger of challengers) {
      expect(challenger.personId).toBeTruthy();
      const person = next.personIdentities?.get(challenger.personId!);
      expect(person?.birthPlace.country).toBe(challenger.nationality);
      expect(person?.birthTime?.precision).toBe("exact");
      expect(
        collectHumanPersonReferences(next).some(
          (ref) =>
            ref.kind === "globalCupParticipant" &&
            ref.roleId === challenger.rikishiId &&
            ref.personId === challenger.personId
        )
      ).toBe(true);
    }
  });
});
