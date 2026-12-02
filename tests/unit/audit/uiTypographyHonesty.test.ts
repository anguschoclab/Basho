import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("UI typography honesty", () => {
  it("numeric stat blocks use mono/tabular figures rather than proportional display type", () => {
    const basho = readFileSync("src/components/dashboard/BashoWidget.tsx", "utf8");
    expect(basho).not.toContain("text-lg font-bold font-display");

    const recap = readFileSync("src/components/recap/NarrativeSummarySections.tsx", "utf8");
    expect(recap).not.toContain("text-2xl font-display font-black text-primary");

    const preview = readFileSync("src/components/menu/HeyaPreviewSections.tsx", "utf8");
    expect(preview).not.toContain("text-xl font-display font-black");

    const kensho = readFileSync("src/components/dashboard/KenshoManagementWidget.tsx", "utf8");
    expect(kensho).toContain('className="text-2xl font-bold font-mono tabular-nums"');
  });
});
