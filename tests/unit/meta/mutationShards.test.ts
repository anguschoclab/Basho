import { describe, expect, it } from "vitest";
import {
  shardMembership,
  mutationRangesForDiff,
  strykerMutateEntries,
  KNOWN_SHARDS,
  type ShardName,
} from "../../../scripts/audit/lib/mutationShards";

describe("mutationShards fixtures", () => {
  it("shard membership is deterministic regardless of input file ordering", () => {
    const files = [
      "src/engine/worker/commands/heya.ts",
      "src/engine/tick/tickDaily.ts",
      "src/engine/bout/resolveBout.ts",
      "src/presenters/uiDigest.ts",
    ];
    const forward = shardMembership("worker", files);
    const reverse = shardMembership("worker", [...files].reverse());
    expect(forward).toEqual(reverse);
  });

  it("worker shard includes worker command/write-path modules", () => {
    const members = shardMembership("worker", [
      "src/engine/worker/commands/heya.ts",
      "src/engine/worker/engine.worker.ts",
      "src/engine/tick/tickDaily.ts",
    ]);
    expect(members).toContain("src/engine/worker/commands/heya.ts");
    expect(members).toContain("src/engine/worker/engine.worker.ts");
    expect(members).not.toContain("src/engine/tick/tickDaily.ts");
  });

  it("tick shard covers orchestration and pipelines but not worker", () => {
    const members = shardMembership("tick", [
      "src/engine/tick/tickDaily.ts",
      "src/engine/tick/pipelines/offSeasonPipeline.ts",
      "src/engine/tick/phases/phase01_week_health.ts",
      "src/engine/worker/engine.worker.ts",
    ]);
    expect(members).toContain("src/engine/tick/tickDaily.ts");
    expect(members).toContain("src/engine/tick/pipelines/offSeasonPipeline.ts");
    expect(members).not.toContain("src/engine/worker/engine.worker.ts");
  });

  it("excludes tests, declarations, generated files, JSON, and narrative/template assets", () => {
    const members = shardMembership("worker", [
      "src/engine/worker/commands/heya.ts",
      "src/engine/worker/commands/heya.test.ts",
      "src/engine/worker/types.d.ts",
      "src/engine/bard/domains/kyujo.json",
      "src/engine/bard/domains/crisis.ts",
      "src/generated/schema.ts",
    ]);
    expect(members).toEqual(["src/engine/worker/commands/heya.ts"]);
  });

  it("fails loudly for unknown shard names", () => {
    expect(() => shardMembership("nonexistent" as ShardName, [])).toThrow(/unknown shard/i);
  });

  it("every intended shard name is present in the registry", () => {
    for (const shard of ["worker", "tick", "bout", "economy", "presenter"] as const) {
      expect(KNOWN_SHARDS).toContain(shard);
    }
  });

  it("emits mutation ranges exactly covering changed lines", () => {
    const ranges = mutationRangesForDiff([
      { file: "src/engine/tick/tickDaily.ts", changedLines: [10, 11, 12, 45] },
    ]);
    const file = ranges["src/engine/tick/tickDaily.ts"];
    // contiguous runs collapse: 10-12 one range, 45 its own
    expect(file).toContain("10-12");
    expect(file).toContain("45");
    expect(file).not.toContain("13");
  });

  it("rejects mutation ranges for files outside the shard", () => {
    const ranges = mutationRangesForDiff(
      [{ file: "src/engine/worker/commands/heya.ts", changedLines: [5] }],
      { shard: "tick", candidateFiles: ["src/engine/tick/tickDaily.ts"] },
    );
    expect(ranges["src/engine/worker/commands/heya.ts"]).toBeUndefined();
  });
});

describe("strykerMutateEntries adapter", () => {
  it("flattens per-file ranges into one stryker entry per range", () => {
    // Stryker's range regex parses exactly one range per mutate-array entry
    // — a file with disjoint changed ranges needs multiple entries.
    const entries = strykerMutateEntries({
      "src/engine/bout/foo.ts": ["10-12", "45"],
    });
    expect(entries).toContain("src/engine/bout/foo.ts:10-12");
    expect(entries).toContain("src/engine/bout/foo.ts:45-45");
    expect(entries).toHaveLength(2);
  });

  it("emits single-line ranges as N-N — the stryker regex requires a dash", () => {
    // mutationRangesForDiff emits bare "N" for single lines as the internal
    // canonical form; stryker's /start-end/ syntax rejects dashless entries.
    const entries = strykerMutateEntries({ "src/a.ts": ["7"] });
    expect(entries).toEqual(["src/a.ts:7-7"]);
  });

  it("passes through contiguous ranges unchanged", () => {
    const entries = strykerMutateEntries({ "src/a.ts": ["3-9"] });
    expect(entries).toEqual(["src/a.ts:3-9"]);
  });

  it("orders entries deterministically by file then start line", () => {
    const entries = strykerMutateEntries({
      "src/b.ts": ["20", "2-5"],
      "src/a.ts": ["10-11"],
    });
    expect(entries).toEqual(["src/a.ts:10-11", "src/b.ts:2-5", "src/b.ts:20-20"]);
  });

  it("empty input produces empty output", () => {
    expect(strykerMutateEntries({})).toEqual([]);
  });

  it("malformed range strings fail loudly rather than emitting unparseable entries", () => {
    expect(() => strykerMutateEntries({ "src/a.ts": ["junk"] })).toThrow();
  });
});
