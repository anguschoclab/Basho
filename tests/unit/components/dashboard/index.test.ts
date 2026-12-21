/**
 * dashboard/index.test.ts
 * =======================
 * Export contract for the dashboard barrel: renamed components are exported
 * under their canonical names and retired names are gone.
 */

import { describe, it, expect } from "vitest";
import * as dashboard from "@/components/dashboard/index";

describe("dashboard barrel exports", () => {
  it("exports StableHealthWidget (renamed from InstitutionWidget)", () => {
    expect(typeof dashboard.StableHealthWidget).toBe("function");
    expect((dashboard as Record<string, unknown>).InstitutionWidget).toBeUndefined();
  });

  it("exports AdvisorPanel (renamed from IntelligencePanel)", () => {
    expect(["function", "object"]).toContain(typeof dashboard.AdvisorPanel);
    expect((dashboard as Record<string, unknown>).IntelligencePanel).toBeUndefined();
  });

  it("still exports the stable overview StableWidget", () => {
    expect(typeof dashboard.StableWidget).toBe("function");
  });
});
