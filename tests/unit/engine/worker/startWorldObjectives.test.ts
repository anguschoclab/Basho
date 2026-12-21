/**
 * startWorldObjectives.test.ts
 *
 * WS5 regression coverage: a new career must begin WITH active objectives.
 * Previously objectives were only issued at the first yearly boundary
 * (phase06_yearly_boundary), leaving the entire first year — exactly when
 * the player most needs direction — with an empty ObjectivesWidget.
 *
 * These tests exercise the real START_WORLD command handler pipeline:
 * generateInitialWorld (mocked) → applyOyakataCreationConfig (real, sets
 * settings.careerMode) → issueYearlyObjectives (real).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { EngineCommand } from "@/engine/worker/types";

function craftedWorld(seed: string): WorldState {
  const heya = mockHeya("h-player", {
    oyakataId: "o-player",
    funds: 10_000_000,
    politicalCapital: 50,
  });
  const oyakata = MockFactory.createOyakata("o-player", { heyaId: "h-player" });
  return makeMockWorld({
    seed,
    year: 2026,
    playerHeyaId: "h-player",
    heyas: new Map([["h-player", heya]]),
    oyakata: new Map([["o-player", oyakata]]),
  });
}

vi.mock("@/engine/generation/WorldFactory", () => ({
  generateInitialWorld: vi.fn((seed: string) => craftedWorld(seed)),
}));

import { lifecycleCommands } from "@/engine/worker/commands/lifecycle";
import { assertDefined } from "@tests/helpers/assertions";

function makeRuntime() {
  return {
    world: null as WorldState | null,
    worldVersion: 0,
    digestRevision: 0,
    simPaused: false,
    tickDepth: 0,
    post: vi.fn(),
    emitDigest: vi.fn(),
    syncWorld: vi.fn(),
    syncAndDigest: vi.fn(),
  };
}

function startWorld(
  rt: ReturnType<typeof makeRuntime>,
  cmd: Partial<Extract<EngineCommand, { type: "START_WORLD" }>> & { seed: string }
) {
  const handlers = lifecycleCommands(rt);
  const handler = handlers.START_WORLD as (c: unknown) => unknown;
  handler({ type: "START_WORLD", playerHeyaId: "h-player", ...cmd });
  return rt.world;
}

describe("START_WORLD — career-start objectives (WS5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("issues objectives at world creation in career mode", () => {
    const rt = makeRuntime();
    const world = startWorld(rt, {
      seed: "obj-start-career",
      oyakataConfig: {
        name: "Test oyakata",
        backstoryId: "yokozuna_champion",
        careerMode: "career",
      },
    });

    expect(world).not.toBeNull();
    const active = world!.history.objectivesState?.active ?? [];
    expect(active.length).toBeGreaterThanOrEqual(1);
    const sekitori = active.find((o) => o.kind === "sekitori_count");
    expect(assertDefined(sekitori).issuedYear).toBe(world!.year);
    expect(assertDefined(sekitori).deadlineYear).toBe(world!.year + 2);
    expect(assertDefined(sekitori).outcome).toBe("pending");
  });

  it("issues objectives when no oyakataConfig is supplied (undefined careerMode behaves as career)", () => {
    const rt = makeRuntime();
    const world = startWorld(rt, { seed: "obj-start-default" });

    const active = world!.history.objectivesState?.active ?? [];
    expect(active.some((o) => o.kind === "sekitori_count")).toBe(true);
  });

  it("issues objectives in ironman mode (career rules)", () => {
    const rt = makeRuntime();
    const world = startWorld(rt, {
      seed: "obj-start-ironman",
      oyakataConfig: {
        name: "Test oyakata",
        backstoryId: "yokozuna_champion",
        careerMode: "ironman",
      },
    });

    const active = world!.history.objectivesState?.active ?? [];
    expect(active.some((o) => o.kind === "sekitori_count")).toBe(true);
  });

  it("issues nothing in sandbox mode", () => {
    const rt = makeRuntime();
    const world = startWorld(rt, {
      seed: "obj-start-sandbox",
      oyakataConfig: {
        name: "Test oyakata",
        backstoryId: "yokozuna_champion",
        careerMode: "sandbox",
      },
    });

    const active = world!.history.objectivesState?.active ?? [];
    expect(active).toHaveLength(0);
  });

  it("objective issuance is idempotent — re-applying issueYearlyObjectives adds no duplicates", async () => {
    const rt = makeRuntime();
    const world = startWorld(rt, {
      seed: "obj-start-idem",
      oyakataConfig: {
        name: "Test oyakata",
        backstoryId: "yokozuna_champion",
        careerMode: "career",
      },
    });

    const { issueYearlyObjectives } = await import("@/engine/objectives/ObjectivesService");
    const { resolveImpacts } = await import("@/engine/core/ImpactResolver");
    const reapplied = resolveImpacts(world!, [issueYearlyObjectives(world!)]);
    expect(reapplied.history.objectivesState!.active).toHaveLength(
      world!.history.objectivesState!.active.length
    );
  });
});
