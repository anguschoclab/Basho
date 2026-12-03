import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { RUNTIME_SEGMENT_LEGACY_NAMES, WORLDSTATE_SEGMENTS } from "@tests/helpers/worldStateSegments";

/**
 * WorldState segmentation map — the machine-verified migration guide for the
 * Wave 6 segmentation campaign (user-directed incremental approach).
 *
 * Every WorldState field is assigned to exactly one target segment. The map
 * is complete-by-construction: it is checked against the generated
 * architecture baseline inventory, so adding a field to WorldState without
 * classifying it here fails the suite. Drift is impossible because the
 * baseline regeneration (mandated after architecture-surface changes)
 * refreshes the inventory this test reads.
 *
 * Segmentation cost distribution (measured, baseline commit 2a2c65775):
 * core+entities carry ~74% of the 5,239 consumer references; the six domain
 * segments carry ~1,330 refs across 53 fields. Migration is incremental —
 * segment by segment, gated on evidence — per the user's decision recorded
 * in the campaign plan.
 */


/** Fields in their pre-migration flat spelling, for slices in flight. */

describe("WorldState segmentation map", () => {
  const inventory = JSON.parse(
    readFileSync(
      resolve(__dirname, "../../../docs/audit/architecture/data/worldstate-fields.json"),
      "utf-8",
    ),
  ) as { fields: Array<{ name: string }> };
  const inventoryNames = inventory.fields.map((f) => f.name);

  it("assigns every WorldState field to exactly one segment", () => {
    const assigned = new Map<string, string>();
    for (const [segment, fields] of Object.entries(WORLDSTATE_SEGMENTS)) {
      for (const field of fields) {
        expect(
          assigned.has(field),
          `field "${field}" assigned to both "${assigned.get(field)}" and "${segment}"`,
        ).toBe(false);
        assigned.set(field, segment);
      }
    }

    // Every inventory field is classified — accounting for the runtime
    // segment's legacy underscore spellings, which the inventory still uses
    // until the migration slice lands.
    const unclassified: string[] = [];
    for (const name of inventoryNames) {
      const canonical = RUNTIME_SEGMENT_LEGACY_NAMES[name] ?? name;
      if (!assigned.has(canonical) && !assigned.has(name)) {
        unclassified.push(name);
      }
    }
    expect(
      unclassified,
      `unclassified WorldState fields: ${unclassified.join(", ")}`,
    ).toEqual([]);
  });

  it("covers exactly the inventory — no phantom fields in the map", () => {
    const phantoms: string[] = [];
    for (const fields of Object.values(WORLDSTATE_SEGMENTS)) {
      for (const field of fields) {
        const legacySpelling = Object.entries(RUNTIME_SEGMENT_LEGACY_NAMES).find(
          ([, canonical]) => canonical === field,
        )?.[0];
        if (!inventoryNames.includes(field) && !inventoryNames.includes(legacySpelling ?? "")) {
          phantoms.push(field);
        }
      }
    }
    expect(phantoms, `map entries with no matching WorldState field: ${phantoms.join(", ")}`).toEqual([]);
  });

  it("map size matches inventory size (93 fields at segmentation design time)", () => {
    const totalMapped = Object.values(WORLDSTATE_SEGMENTS).reduce(
      (n, fields) => n + fields.length,
      0,
    );
    // Derived dynamically — a hardcoded count would itself silently stale
    // (the exact failure the second-pass validation corrected). The pin is
    // map-vs-inventory equality, not a magic number.
    expect(totalMapped).toBe(inventoryNames.length);
  });
});
