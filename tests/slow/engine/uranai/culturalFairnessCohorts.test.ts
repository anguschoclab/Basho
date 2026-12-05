import { describe, expect, it } from "vitest";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { calculateWesternSign } from "@/engine/uranai/calculations";

function mean(rows: number[]): number {
  return rows.reduce((a, b) => a + b, 0) / rows.length;
}

/** Multi-seed cohort measurement. This does not prove real-world balance by
 * itself; it proves the identity generator does not couple birth month/sign,
 * blood type, or ownership-independent hidden cultural response traits. */
describe("cultural fairness cohorts", () => {
  it("keeps hidden cultural response distributions independent of birth cohorts across seeds", () => {
    const seeds = ["fairness-a", "fairness-b", "fairness-c", "fairness-d"];
    const people = seeds.flatMap((seed) =>
      Array.from({ length: 600 }, (_, i) =>
        createPersonIdentity({ id: `p-${seed}-${i}`, seed, birthYear: 1990 + (i % 20) })
      )
    );
    expect(people).toHaveLength(2400);

    const monthCounts = Array.from({ length: 12 }, () => 0);
    const bySign = new Map<string, number[]>();
    const byBlood = new Map<string, number[]>();
    for (const person of people) {
      monthCounts[person.birthDate.month - 1] += 1;
      const sign = calculateWesternSign(person.birthDate);
      bySign.set(sign, [...(bySign.get(sign) ?? []), person.culturalProfile.reassuranceResponse]);
      byBlood.set(person.bloodType, [
        ...(byBlood.get(person.bloodType) ?? []),
        person.culturalProfile.ritualAffinity,
      ]);
    }

    for (const count of monthCounts) {
      expect(count / people.length).toBeGreaterThan(0.055);
      expect(count / people.length).toBeLessThan(0.115);
    }
    expect(bySign.size).toBe(12);
    for (const rows of bySign.values()) {
      expect(rows.length).toBeGreaterThan(120);
      expect(mean(rows)).toBeGreaterThan(42);
      expect(mean(rows)).toBeLessThan(58);
    }
    expect([...byBlood.keys()].sort()).toEqual(["A", "AB", "B", "O"]);
    for (const rows of byBlood.values()) {
      expect(mean(rows)).toBeGreaterThan(43);
      expect(mean(rows)).toBeLessThan(57);
    }
  });
});
