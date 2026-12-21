import { describe, it, expect } from "vitest";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

// buildStartBashoImpact returns a StateImpact — resolution is the caller's job.
// import { buildStartBashoImpact } from "@/engine/lifecycle/BashoManager";

function makeWorldForBasho(): WorldState {
  return makeMockWorld({
    cyclePhase: "pre_basho",
    competition: {
      basho: undefined,
    },
    events: { version: "1.0.0", log: [], dedupe: {} },
  });
}

describe("BashoManager.buildStartBashoImpact — EventBus migration", () => {
  it("buildStartBashoImpact returns StateImpact with BASHO_STATUS event queued", async () => {
    const { buildStartBashoImpact } = await import("@/engine/lifecycle/BashoManager");
    const world = makeWorldForBasho();
    const result = buildStartBashoImpact(world, "hatsu");

    // buildStartBashoImpact returns a StateImpact — check for events array
    // buildStartBashoImpact returns a StateImpact — events is a first-class channel.
    const bashoEvent = result.events?.find((e) => e.type === "BASHO_STATUS");
    expect(typeof bashoEvent).toBe("object");
  });

  it("impact includes currentBasho and cyclePhase world field updates", async () => {
    const { buildStartBashoImpact } = await import("@/engine/lifecycle/BashoManager");
    const world = makeWorldForBasho();
    const result = buildStartBashoImpact(world, "hatsu");

    expect(typeof result.competitionUpdates?.basho).toBe("object");
    expect(result.worldFields?.cyclePhase).toBe("active_basho");
  });

  it("no direct EventBus.bashoStatus call — world.narrative.events log is NOT mutated by buildStartBashoImpact alone", async () => {
    const { buildStartBashoImpact } = await import("@/engine/lifecycle/BashoManager");
    const world = makeWorldForBasho();
    const initialLogLength = world.narrative.events?.log?.length ?? 0;

    buildStartBashoImpact(world, "hatsu");

    // buildStartBashoImpact must NOT mutate world.narrative.events directly
    expect(world.narrative.events?.log?.length ?? 0).toBe(initialLogLength);
  });
});
