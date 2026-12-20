/**
 * Flat-standings scan gate — self-tests (§3 wave, test-first RED).
 *
 * The scan gate flags min/max/leader computations that iterate the flat
 * basho.standings table without division scoping. Detection lives in
 * engine-reviewer's reviewSource (violation type "Flat Standings Scan") so
 * these self-tests mirror the engineReviewerSelfTest pattern, and a
 * correctnessTraps-style gate test applies it across src/engine,
 * src/presenters, src/components, and src/pages.
 *
 * Positive samples iterate the table computing a max/leader with no
 * division scoping in the loop window. Negative samples: division-scoped
 * scans, per-entry .get() lookups, iterations that compute no max/leader,
 * and the @standings-whole-table annotation for legitimate whole-table
 * passes (integrity checks, rebuilds).
 */
import { describe, expect, it } from "vitest";
import { reviewSource } from "../../../scripts/audit/engine-reviewer";

const VIOLATION_TYPE = "Flat Standings Scan";

function flagged(content: string): boolean {
  return reviewSource(content, "sample.ts").some((v) => v.type === VIOLATION_TYPE);
}

describe("flat-standings scan gate — positive samples (must flag)", () => {
  it("flags a max-wins scan destructuring the flat table", () => {
    const src = [
      "let maxWins = 0;",
      "for (const [, rec] of standings) {",
      "  if (rec.wins > maxWins) maxWins = rec.wins;",
      "}",
    ].join("\n");
    expect(flagged(src)).toBe(true);
  });

  it("flags a leader scan over standings.values()", () => {
    const src = [
      "let leaderWins = 0;",
      "for (const record of standings.values()) {",
      "  if (record.wins > leaderWins) leaderWins = record.wins;",
      "}",
    ].join("\n");
    expect(flagged(src)).toBe(true);
  });

  it("flags a best-wins scan over standings.entries()", () => {
    const src = [
      "let best = 0;",
      "for (const [id, rec] of basho.standings.entries()) {",
      "  if (rec.wins > best) best = rec.wins;",
      "}",
    ].join("\n");
    expect(flagged(src)).toBe(true);
  });

  it("flags max-computation spread over a few lines inside the loop", () => {
    const src = [
      "let maxWins = 0;",
      "for (const [, rec] of standings ?? []) {",
      "  const w = rec.wins;",
      "  if (w > maxWins) {",
      "    maxWins = w;",
      "  }",
      "}",
    ].join("\n");
    expect(flagged(src)).toBe(true);
  });

  // ── Check 8b: sort-based leaderboard construction (no for-of loop) ──

  it("flags a spread-and-sort flat leaderboard (the TrendsPage shape)", () => {
    const src = [
      "const leaders = [...standings.entries()]",
      "  .map(([id, s]) => ({ r: getRikishi(world, id), ...s }))",
      "  .filter((x) => !!x.r)",
      "  .sort((a, b) => b.wins - a.wins || a.losses - b.losses)",
      "  .slice(0, 5);",
    ].join("\n");
    expect(flagged(src)).toBe(true);
  });

  it("flags an Array.from + sort flat leaderboard", () => {
    const src = [
      "const arr = Array.from(basho.standings.entries()).map(([id, rec]) => ({ id, ...rec }));",
      "arr.sort((a, b) => b.wins - a.wins);",
      "const top5 = arr.slice(0, 5);",
    ].join("\n");
    expect(flagged(src)).toBe(true);
  });
});

describe("flat-standings scan gate — negative samples (must not flag)", () => {
  it("does not flag a division-scoped sort leaderboard", () => {
    const src = [
      "const leaders = [...standings.entries()]",
      "  .map(([id, s]) => ({ r: getRikishi(world, id), ...s }))",
      "  .filter((x) => !!x.r && x.r.division === \"makuuchi\")",
      "  .sort((a, b) => b.wins - a.wins)",
      "  .slice(0, 5);",
    ].join("\n");
    expect(flagged(src)).toBe(false);
  });

  it("does not flag an annotated whole-table sort pass", () => {
    const src = [
      "// @standings-whole-table — integrity audit iterates every division deliberately",
      "const rows = [...standings.entries()]",
      "  .sort((a, b) => b.wins - a.wins);",
    ].join("\n");
    expect(flagged(src)).toBe(false);
  });

  it("does not flag materialization without a wins-sort", () => {
    const src = [
      "const entries = Array.from(standings.entries());",
      "for (const [id, rec] of entries) {",
      "  table.set(id, rec);",
      "}",
    ].join("\n");
    expect(flagged(src)).toBe(false);
  });

  it("does not flag a division-scoped scan", () => {
    const src = [
      "let maxWins = 0;",
      "for (const [rid, rec] of standings) {",
      "  const r = rikishi.get(rid);",
      "  if (!r || r.division !== division) continue;",
      "  if (rec.wins > maxWins) maxWins = rec.wins;",
      "}",
    ].join("\n");
    expect(flagged(src)).toBe(false);
  });

  it("does not flag per-entry lookups — .get() is not an iteration", () => {
    const src = [
      "const rec = standings.get(id);",
      "const wins = standings.get(otherId)?.wins ?? 0;",
    ].join("\n");
    expect(flagged(src)).toBe(false);
  });

  it("does not flag iterations that compute no max/leader", () => {
    const src = [
      "let total = 0;",
      "for (const [, rec] of standings) {",
      "  total += rec.wins;",
      "}",
    ].join("\n");
    expect(flagged(src)).toBe(false);
  });

  it("does not flag annotated legitimate whole-table passes", () => {
    const src = [
      "let maxWins = 0;",
      "// @standings-whole-table integrity audit compares every entry",
      "for (const [, rec] of standings) {",
      "  if (rec.wins > maxWins) maxWins = rec.wins;",
      "}",
    ].join("\n");
    expect(flagged(src)).toBe(false);
  });

  it("does not flag division-scoped scans using the canonical helper", () => {
    const src = [
      "const maxWins = getLeaderWins(basho, world, east.division);",
    ].join("\n");
    expect(flagged(src)).toBe(false);
  });
});

describe("whole-collection worldField scan rule", () => {
  function flaggedWorldField(content: string): boolean {
    return reviewSource(content, "sample.ts").some(
      (v) => v.type === "Whole-Collection WorldField Write"
    );
  }

  it("flags literal whole-collection writes — the cast-circumvention path", () => {
    expect(flaggedWorldField('builder.updateWorldField("staff", nextStaff);')).toBe(true);
    expect(flaggedWorldField('builder.updateWorldField("rikishi" as never, map);')).toBe(true);
    expect(flaggedWorldField('builder.updateWorldField("heyas", map);')).toBe(true);
    expect(flaggedWorldField('builder.updateWorldField("personIdentities", map);')).toBe(true);
  });

  it("does not flag legitimate worldField writes", () => {
    expect(flaggedWorldField('builder.updateWorldField("year", 2027);')).toBe(false);
    expect(flaggedWorldField('builder.updateWorldField("gyojiPool", pool);')).toBe(false);
    expect(flaggedWorldField('builder.updateWorldField("transientContext", ctx);')).toBe(false);
  });
});
