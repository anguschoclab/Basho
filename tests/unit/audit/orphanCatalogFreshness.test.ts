/**
 * orphanCatalogFreshness — the committed `.windsurf/audit/ORPHAN-CATALOG.md`
 * must always equal what `generate-orphan-catalog.ts` produces from the live
 * baseline + classification maps.
 *
 * V20-J2: the catalog drifted (177 rendered vs 184 tracked) because it was
 * hand-maintained. It is now generated — this gate fails fast if the
 * committed file diverges again. Regenerate with:
 *   bun scripts/audit/generate-orphan-catalog.ts
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { generateCatalog } from "../../../scripts/audit/generate-orphan-catalog";

const PROJECT_ROOT = join(import.meta.dirname, "../../../");
const CATALOG_PATH = join(PROJECT_ROOT, ".windsurf", "audit", "ORPHAN-CATALOG.md");

describe("ORPHAN-CATALOG freshness", () => {
  it("committed catalog equals regenerated output", () => {
    const { content, total, genuine } = generateCatalog();
    const committed = readFileSync(CATALOG_PATH, "utf-8");
    expect(
      committed,
      `ORPHAN-CATALOG.md is stale (${total} baseline entries, ${genuine} genuine) — regenerate via bun scripts/audit/generate-orphan-catalog.ts`
    ).toBe(content);
  });
});
