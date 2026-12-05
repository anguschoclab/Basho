import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (path.endsWith(".ts")) out.push(path);
  }
  return out;
}

describe("runtime rikishi family-network coverage", () => {
  it("every production StateImpact rikishi creation site queues canonical identity and family upserts", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(join(process.cwd(), "src/engine"))) {
      const text = readFileSync(file, "utf8");
      if (!text.includes("builder.addRikishi")) continue;
      const centralPath = file.endsWith("src/engine/generation/TalentPoolMaterialization.ts");
      if (!centralPath && !text.includes("queueRikishiIdentityAndFamilyNetwork"))
        offenders.push(file);
      if (centralPath && !text.includes("queueRikishiFamilyNetwork")) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
