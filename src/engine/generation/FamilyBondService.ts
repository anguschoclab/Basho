/**
 * FamilyBondService.ts — W H family/school/practice bonds.
 *
 * Runs at candidate materialization: a bounded-rate roll mints a sibling
 * rikishi (kyodai — same origin, bounded age gap, shared realName
 * surname, placed in a different heya when one exists; siblings never
 * meet on the dohyo), and same-school rikishi in other heyas become
 * cross-heya keiko partners.
 *
 * All rolls draw from the materialization rng — deterministic per world
 * seed, no Math.random.
 */
import {
  JAPANESE_FAMILY_NAMES,
  JAPANESE_GIVEN_NAMES,
  PRACTICE_PARTNER_CHANCE,
  PRACTICE_PARTNER_MAX,
  SIBLING_CHANCE,
  SIBLING_MAX_AGE_GAP,
  DEBUT_AGE_BASE,
} from "@/constants/engine/generation";
import { NEW_APPRENTICE_MAX_AGE } from "@/constants/engine/recruitment";
import { generateAvatarIdentity } from "@/engine/generation/avatarGenerator";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { SeededRNG } from "@/engine/core/rng";
import { convertCandidateToRikishi } from "@/engine/generation/CandidateBuilder";
import { queueRikishiIdentityAndFamilyNetwork } from "@/engine/generation/FamilyNetworkService";
import { candidateConsumesForeignSlot } from "@/engine/generation/talentPoolReads";
import { assessMaezumo } from "@/engine/generation/MaezumoService";
import { generateShikona } from "@/engine/shikona/generateShikona";
import { ensureUniqueShikona } from "@/engine/shikona/uniqueness";
import type { Rikishi } from "@/engine/types/rikishi";
import type { TalentCandidate } from "@/engine/types/talent";
import type { WorldState } from "@/engine/types/world";
import type { PersonIdentity } from "@/engine/types/person";
import { birthplaceForOrigin } from "@/engine/generation/birthplaceDistribution";
import { inheritFromGenotypes, parentalAllelesForUnit } from "@/engine/generation/familyGenetics";
import { seededPick } from "@/engine/utils/random";

/**
 * Mint sibling + keiko bonds for a just-converted rikishi. Mutates
 * `rikishi` BEFORE the caller's addRikishi so bond fields land in the
 * collection add (updateRikishi on a not-yet-added id would be dropped).
 */
export function mintFamilyBonds(
  world: WorldState,
  builder: ImpactBuilder,
  rikishi: Rikishi,
  candidate: TalentCandidate,
  heyaId: string,
  rng: SeededRNG,
  anchorIdentity?: PersonIdentity
): { familyAnchorBirthYear?: number; familyBirthPlace?: PersonIdentity["birthPlace"] } {
  const minted = mintSibling(world, builder, rikishi, candidate, heyaId, rng, anchorIdentity);
  linkKeikoPartners(world, builder, rikishi, rng);
  return minted ?? {};
}

function mintSibling(
  world: WorldState,
  builder: ImpactBuilder,
  rikishi: Rikishi,
  candidate: TalentCandidate,
  heyaId: string,
  rng: SeededRNG,
  anchorIdentity?: PersonIdentity
): { familyAnchorBirthYear: number; familyBirthPlace?: PersonIdentity["birthPlace"] } | undefined {
  if (rng.next() >= SIBLING_CHANCE) return undefined;
  // A sibling minted out-of-band would bypass the foreign-slot invariant —
  // kyodai pairs are domestic recruits only.
  if (candidateConsumesForeignSlot(candidate)) return undefined;

  const gap = (rng.bool(0.5) ? 1 : -1) * rng.int(1, SIBLING_MAX_AGE_GAP);
  const siblingPersonId = rng.uuid("person");
  // Clamp the sibling into the recruit-age band: an unclamped negative gap
  // minted under-age debutants; a positive one could push past the JSA
  // signing ceiling (E17).
  const siblingBirthYear = Math.min(
    Math.max(candidate.birthYear + gap, world.year - NEW_APPRENTICE_MAX_AGE),
    world.year - DEBUT_AGE_BASE
  );
  const siblingCandidate: TalentCandidate = {
    ...candidate,
    candidateId: `${candidate.candidateId}-sibling`,
    personId: siblingPersonId,
    name: generateShikona(`${candidate.personId}::sibling`, {
      rng,
      heyaId: undefined,
      nationality: candidate.nationality,
      rank: "jonokuchi",
      legacyShikona: undefined,
    }),
    birthYear: siblingBirthYear,
    // A fresh identity seeded by the sibling's own personId — the spread
    // used to clone the brother's avatarConfig verbatim (identical faces,
    // E17).
    avatarConfig: generateAvatarIdentity({
      seed: siblingPersonId,
      nationality: candidate.nationality,
      role: "prospect",
    }),
    competingSuitors: [],
    availabilityState: "signed",
    tags: candidate.tags.filter((t) => t !== "prodigy"),
    isEmergentProdigy: undefined,
  };

  // Prefer a different NPC heya; never silently stock the player's roster.
  // Same-heya kyodai are authentic too (they simply never meet on the dohyo).
  const siblingHeyaId =
    [...world.heyas.keys()].find((id) => id !== heyaId && id !== world.playerHeyaId) ?? heyaId;
  const sibling = convertCandidateToRikishi({
    candidate: siblingCandidate,
    rng,
    currentYear: world.year,
    heyaId: siblingHeyaId,
  });
  const uniqueName = ensureUniqueShikona({
    world,
    proposed: sibling.shikona,
    rng,
    config: { nationality: sibling.nationality },
  });
  if (uniqueName !== sibling.shikona) {
    sibling.shikona = uniqueName;
    sibling.name = uniqueName;
  }
  const maezumo = assessMaezumo(sibling, world.seed ?? "default");
  if (maezumo.rankNumber !== undefined) sibling.rankNumber = maezumo.rankNumber;
  // §3 maezumo — unranked until his preliminary next basho.
  sibling.isMaezumo = true;
  sibling.maezumoCompleted = false;

  const surname = rikishi.realName?.split(" ").pop() ?? seededPick(rng, JAPANESE_FAMILY_NAMES);
  sibling.realName = `${seededPick(rng, JAPANESE_GIVEN_NAMES)} ${surname}`;
  rikishi.realName = rikishi.realName ?? `${seededPick(rng, JAPANESE_GIVEN_NAMES)} ${surname}`;

  sibling.siblingIds = [rikishi.id];
  rikishi.siblingIds = [sibling.id];
  // Person-level cross-reference: the family network keys the shared parent
  // entities and sibling graph edges off these ids. Both brothers must carry
  // the pairing BEFORE either family network builds.
  const brotherPersonId = rikishi.personId ?? candidate.personId;
  sibling.siblingPersonIds = [brotherPersonId];
  rikishi.siblingPersonIds = [siblingPersonId];

  // The canonical identity + family network are queued together by the
  // helper — a separate upsert here would be overwritten in the impact's
  // personIdentityUpserts map by the helper's own subject upsert anyway.
  // Birthplace inheritance: brothers share one home town. The brother's
  // canonical identity is authoritative when resolvable; the shared candidate
  // origin pins the same prefecture/country as a deterministic fallback.
  const sharedBirthPlace =
    anchorIdentity?.birthPlace ??
    world.personIdentities?.get(brotherPersonId)?.birthPlace ??
    birthplaceForOrigin(candidate.originRegion);
  // The shared parents anchor to the eldest child of the family unit — both
  // brothers' network builds must produce the byte-identical parent entity no
  // matter which one the builder queue writes last.
  const familyAnchorBirthYear = Math.min(candidate.birthYear, siblingBirthYear);
  // Blood type is familial: both brothers inherit through Mendelian
  // segregation from the pair-unit's latent parental alleles. The brother's
  // identity was minted before the sibling existed (solo-unit inheritance),
  // so it is corrected in place — the batch is pre-resolution, nothing has
  // consumed the solo draw, and the network build copies the corrected
  // subject because the override lands before it runs.
  const pairUnitKey = [brotherPersonId, siblingPersonId].sort().join("+");
  const pairAlleles = parentalAllelesForUnit(world.seed, pairUnitKey);
  const siblingBloodType = inheritFromGenotypes(
    new SeededRNG(`${world.seed}:family-genetics:segregation:${siblingPersonId}`),
    pairAlleles.mother,
    pairAlleles.father
  );
  if (anchorIdentity) {
    anchorIdentity.bloodType = inheritFromGenotypes(
      new SeededRNG(`${world.seed}:family-genetics:segregation:${brotherPersonId}`),
      pairAlleles.mother,
      pairAlleles.father
    );
    builder.upsertPersonIdentity(anchorIdentity);
  }
  queueRikishiIdentityAndFamilyNetwork(world, builder, sibling, {
    ...(sharedBirthPlace ? { birthPlace: sharedBirthPlace } : {}),
    familyAnchorBirthYear,
    ...(sharedBirthPlace ? { familyBirthPlace: sharedBirthPlace } : {}),
    bloodType: siblingBloodType,
    familyUnitKey: pairUnitKey,
  });
  builder.addRikishi(sibling);
  const sibHeya = world.heyas.get(siblingHeyaId);
  if (sibHeya) {
    builder.updateHeya(siblingHeyaId, {
      rikishiIds: [...(sibHeya.rikishiIds || []), sibling.id],
    });
  }
  return {
    familyAnchorBirthYear,
    ...(sharedBirthPlace ? { familyBirthPlace: sharedBirthPlace } : {}),
  };
}

function linkKeikoPartners(
  world: WorldState,
  builder: ImpactBuilder,
  rikishi: Rikishi,
  rng: SeededRNG
): void {
  if (!rikishi.schoolOrigin) return;
  const linked: string[] = [];
  for (const r of world.rikishi.values()) {
    if (linked.length >= PRACTICE_PARTNER_MAX) break;
    if (
      r.isRetired ||
      r.id === rikishi.id ||
      r.heyaId === rikishi.heyaId ||
      r.schoolOrigin !== rikishi.schoolOrigin ||
      rng.next() >= PRACTICE_PARTNER_CHANCE
    ) {
      continue;
    }
    linked.push(r.id);
    builder.updateRikishi(r.id, {
      practicePartners: [...(r.practicePartners ?? []), rikishi.id],
    });
  }
  if (linked.length > 0) {
    rikishi.practicePartners = [...(rikishi.practicePartners ?? []), ...linked];
  }
}
