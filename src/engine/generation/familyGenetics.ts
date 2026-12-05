import { SeededRNG } from "@/engine/core/rng";
import type { BloodType } from "@/engine/types/person";

/** ABO blood-group inheritance — real Mendelian genetics applied to the
 * folklore blood-type identity trait. Alleles A and B are codominant, O is
 * recessive. Japan's approximate allele frequencies (A .28, B .17, O .55)
 * reproduce the phenotype distribution A 40% / O 30% / B 20% / AB 10% at
 * Hardy-Weinberg equilibrium, so inheritance preserves the population shape
 * while making families genetically coherent. */

export type Allele = "A" | "B" | "O";
export type Genotype = [Allele, Allele];

/** Japan allele frequency weights in tenths-of-a-percent resolution. */
function drawAllele(rng: SeededRNG): Allele {
  const roll = rng.int(1, 100);
  return roll <= 28 ? "A" : roll <= 45 ? "B" : "O";
}

export function phenotypeOf(genotype: Genotype): BloodType {
  const [a1, a2] = genotype;
  if ((a1 === "A" || a2 === "A") && (a1 === "B" || a2 === "B")) return "AB";
  if (a1 === "A" || a2 === "A") return "A";
  if (a1 === "B" || a2 === "B") return "B";
  return "O";
}

function sortGenotype(a1: Allele, a2: Allele): Genotype {
  const order: Record<Allele, number> = { A: 0, B: 1, O: 2 };
  return order[a1] <= order[a2] ? [a1, a2] : [a2, a1];
}

/** The family unit's latent parental genotypes, derived deterministically
 * from the unit key — never stored — so the child generation (minted first)
 * and the parent entities (minted by the network build) independently derive
 * the same alleles. */
export function parentalAllelesForUnit(
  seed: string,
  unitKey: string
): { mother: Genotype; father: Genotype } {
  const rng = new SeededRNG(`${seed}:family-genetics:${unitKey}`);
  return {
    mother: sortGenotype(drawAllele(rng), drawAllele(rng)),
    father: sortGenotype(drawAllele(rng), drawAllele(rng)),
  };
}

/** Sample a genotype conditioned on an observed phenotype — Bayesian
 * weighting across the consistent genotypes using population allele
 * frequencies (A .28, B .17, O .55). */
export function genotypeConditionedOnPhenotype(rng: SeededRNG, phenotype: BloodType): Genotype {
  const combos: { genotype: Genotype; weight: number }[] = [];
  const freqs: Record<Allele, number> = { A: 28, B: 17, O: 55 };
  const alleles: Allele[] = ["A", "B", "O"];
  for (const a1 of alleles) {
    for (const a2 of alleles) {
      const genotype = sortGenotype(a1, a2);
      if (phenotypeOf(genotype) !== phenotype) continue;
      if (combos.some((c) => c.genotype[0] === genotype[0] && c.genotype[1] === genotype[1]))
        continue;
      combos.push({ genotype, weight: freqs[a1] * freqs[a2] * (a1 === a2 ? 1 : 2) });
    }
  }
  const total = combos.reduce((sum, c) => sum + c.weight, 0);
  let roll = rng.int(1, total);
  for (const combo of combos) {
    roll -= combo.weight;
    if (roll <= 0) return combo.genotype;
  }
  return combos[combos.length - 1].genotype;
}

/** Mendelian segregation: the child receives one random allele from each
 * parent's genotype. */
export function inheritFromGenotypes(
  rng: SeededRNG,
  mother: Genotype,
  father: Genotype
): BloodType {
  const maternal = mother[rng.int(0, 1)];
  const paternal = father[rng.int(0, 1)];
  return phenotypeOf(sortGenotype(maternal, paternal));
}

/** Inherit a child's blood type from observed parental phenotypes. A missing
 * parent's alleles are drawn from the population frequency — the correct
 * marginalization over an unobserved partner. */
export function inheritFromPhenotypes(
  rng: SeededRNG,
  parentA: BloodType,
  parentB?: BloodType
): BloodType {
  const genotypeA = genotypeConditionedOnPhenotype(rng, parentA);
  const genotypeB: Genotype = parentB
    ? genotypeConditionedOnPhenotype(rng, parentB)
    : sortGenotype(drawAllele(rng), drawAllele(rng));
  return inheritFromGenotypes(rng, genotypeA, genotypeB);
}
