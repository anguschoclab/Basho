/**
 * WritableWorldFields type-level extinction contract — §3 defect class (test-first RED).
 *
 * Entity collections (staff/rikishi/heyas/oyakata/personIdentities) must not
 * be writable through `worldFields` at all: a whole-collection worldField
 * write is last-write-wins across the batch, so any same-batch per-entity
 * writer is clobbered. Per-entity channels (staffUpdates, rikishiUpdates, …)
 * exist for every one of these collections — the worldField route is never
 * legitimate. After ageStaff's conversion, the type union itself narrows so
 * the class is unrepresentable.
 *
 * This is a source-contract scan of StateImpact.ts: the union members are
 * string literals in a Pick<WorldState, …> type, so the test greps the type
 * body directly. It deliberately cannot be circumvented by a cast without
 * the cast showing up in review next to a failing test.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";

const STATE_IMPACT_PATH = join(import.meta.dirname, "../../../../src/engine/core/StateImpact.ts");

function writableWorldFieldsBody(): string {
  const content = readFileSync(STATE_IMPACT_PATH, "utf-8");
  const start = content.indexOf("export type WritableWorldFields");
  expect(start, "WritableWorldFields type must exist in StateImpact.ts").toBeGreaterThanOrEqual(0);
  const end = content.indexOf(";", start);
  return content.slice(start, end);
}

describe("WritableWorldFields — entity collections are not worldField-writable", () => {
  it.each(["staff", "rikishi", "heyas", "oyakata", "personIdentities"])(
    '"%s" is absent from the WritableWorldFields union',
    (field) => {
      const body = writableWorldFieldsBody();
      const member = new RegExp(`\\|\\s*"${field}"`);
      expect(
        member.test(body),
        `"${field}" must not be worldField-writable — use the per-entity update channel instead`
      ).toBe(false);
    }
  );

  it("retains the fields the basho_bouts passthrough legitimately writes", () => {
    // The narrowing must not overreach: transientContext/activeRikishiIds/
    // shimpanPool/gyojiPool are written by the basho passthrough loop and
    // stay writable.
    const body = writableWorldFieldsBody();
    for (const field of ["transientContext", "activeRikishiIds", "shimpanPool", "gyojiPool"]) {
      expect(body.includes(`"${field}"`), `"${field}" must remain writable`).toBe(true);
    }
  });
});
