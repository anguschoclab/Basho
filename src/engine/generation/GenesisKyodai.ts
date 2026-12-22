/**
 * GenesisKyodai.ts — D7 worldgen sibling-pair seeding.
 *
 * The intake path (FamilyBondService.mintFamilyBonds) mints kyodai only at
 * candidate materialization, so a freshly generated world opens with zero
 * established brother pairs even though concurrent kyodai are a fixed texture
 * of real ozumo. This pass retro-links pairs of ALREADY-GENERATED genesis
 * rikishi through the canonical sibling contract — symmetric siblingIds /
 * siblingPersonIds, one shared surname, one shared origin prefecture — before
 * person coverage and family networks build, so the standard machinery
 * (shared familyUnitKey, shared parent entities, Mendelian blood-type
 * inheritance, byte-identical canonical birthplaces) produces coherent
 * family units exactly as it does for intake pairs.
 *
 * Pairing rules: both brothers domestic (the foreign-slot invariant — kyodai
 * are domestic recruits only), same origin prefecture (the shared family
 * home), birth-year gap in [1, SIBLING_MAX_AGE_GAP] (twins deferred — they
 * need same-birthdate handling). Careers stay independent — no rank/division
 * alignment; brothers never meeting on the dohyo is already a hard torikumi
 * constraint keyed off siblingIds.
 *
 * Determinism: scan order is sorted-id, all randomness draws from the
 * dedicated worldgen/kyodai rng branch — the pass never touches worldRng's
 * stream, so insertion does not shift any downstream generation.
 */
import { GENESIS_KYODAI_PAIR_TARGET, SIBLING_MAX_AGE_GAP } from "@/constants/engine/generation";
import { JAPANESE_FAMILY_NAMES, JAPANESE_GIVEN_NAMES } from "@/constants/engine/generation";
import { rngFromSeed } from "@/engine/core/rng";
import { personIdForRole } from "@/engine/generation/PersonIdentityService";
import { birthplaceForOrigin } from "@/engine/generation/birthplaceDistribution";
import { seededPick } from "@/engine/utils/random";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";

function isDomestic(r: Rikishi): boolean {
  return r.citizenshipStatus !== "foreign";
}

/** Retro-link genesis brother pairs. Mutates rikishi records in place —
 * genesis runs pre-publication, nothing has consumed the solo state. */
export function linkGenesisKyodai(world: WorldState): void {
  const rng = rngFromSeed(world.seed, "worldgen", "kyodai");
  const roster = Array.from(world.rikishi.values())
    .filter((r) => !r.isRetired && isDomestic(r))
    .sort((a, b) => a.id.localeCompare(b.id));

  const linked = new Set<string>();
  let pairsFormed = 0;

  for (const a of roster) {
    if (pairsFormed >= GENESIS_KYODAI_PAIR_TARGET) break;
    if (linked.has(a.id)) continue;

    // First compatible partner in deterministic scan order: same home
    // prefecture, bounded age gap, not already a brother in this pass.
    // A pair forms only when the shared origin pins a canonical home —
    // "Japan"-generic origins resolve no deterministic birthplace, so each
    // brother would roll an independent random one at identity minting and
    // the post-coverage origin mirrors would diverge (two brothers from
    // different prefectures — incoherent family).
    if (birthplaceForOrigin(a.origin) === undefined) continue;
    const b = roster.find(
      (cand) =>
        cand.id !== a.id &&
        !linked.has(cand.id) &&
        cand.origin === a.origin &&
        Math.abs(cand.birthYear - a.birthYear) >= 1 &&
        Math.abs(cand.birthYear - a.birthYear) <= SIBLING_MAX_AGE_GAP
    );
    if (!b) continue;

    // Canonical sibling contract — both layers cross-reference BEFORE either
    // family network builds (intake does the same in mintFamilyBonds).
    if (!a.personId) a.personId = personIdForRole("rikishi", a.id);
    if (!b.personId) b.personId = personIdForRole("rikishi", b.id);
    a.siblingIds = [...(a.siblingIds ?? []), b.id];
    b.siblingIds = [...(b.siblingIds ?? []), a.id];
    a.siblingPersonIds = [...(a.siblingPersonIds ?? []), b.personId];
    b.siblingPersonIds = [...(b.siblingPersonIds ?? []), a.personId];

    // One family name — genesis rikishi carry no realName yet, so both
    // brothers compose fresh given-name + shared-surname records.
    const surname = seededPick(rng, JAPANESE_FAMILY_NAMES);
    a.realName = `${seededPick(rng, JAPANESE_GIVEN_NAMES)} ${surname}`;
    b.realName = `${seededPick(rng, JAPANESE_GIVEN_NAMES)} ${surname}`;

    linked.add(a.id);
    linked.add(b.id);
    pairsFormed += 1;
  }
}
