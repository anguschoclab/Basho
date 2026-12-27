import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import type { TalentCandidate } from "@/engine/types/talent";
import type { PersonIdentity } from "@/engine/types/person";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngForWorld } from "@/engine/core/rng";
import type { createImpactBuilder } from "@/engine/core/ImpactBuilder";

type Builder = ReturnType<typeof createImpactBuilder>;

/** Display label for a family-relation kind in legacy copy. */
const RELATION_LABEL: Record<string, string> = {
  father: "father",
  mother: "mother",
  sibling: "brother",
  child: "son",
  spouse: "husband",
};

interface LegacyHit {
  figure: string;
  relation: string;
}

/**
 * Scan the recruit's PRE-EXISTING family edges for a figure woven into the
 * signing stable's history. Legacy means retired: a family member who once
 * fought out of this heya (active-roster brothers are the sibling variant,
 * not legacy). Only edges present on the person BEFORE this materialization's
 * network build count — freshly minted parent/sibling identities are
 * civilians or simultaneous entrants, never established figures.
 */
function findLegacyFigure(
  world: WorldState,
  person: PersonIdentity | undefined,
  heyaId: string
): LegacyHit | null {
  const relations = person?.familyRelations ?? [];
  for (const rel of relations) {
    for (const [, retired] of world.historicalRikishi ?? []) {
      const r = retired as { id?: string; personId?: string; heyaId?: string; shikona?: string };
      if (r.heyaId !== heyaId) continue;
      if (r.personId !== rel.personId && r.id !== rel.personId) continue;
      if (!r.shikona) continue;
      return {
        figure: r.shikona,
        relation: RELATION_LABEL[rel.relation] ?? "relative",
      };
    }
  }
  return null;
}

/**
 * An ACTIVE sibling already rostered at the signing heya. Wrong-target
 * discipline: a brother at any other stable does not qualify — the copy
 * claims same-roster kyodai, so the check must prove it.
 */
function findSiblingInStable(
  world: WorldState,
  person: PersonIdentity | undefined,
  recruitRikishi: Rikishi,
  heyaId: string
): { figure: string } | null {
  const candidateIds = new Set<string>([
    ...(person?.familyRelations ?? [])
      .filter((r) => r.relation === "sibling")
      .map((r) => r.personId),
    ...(recruitRikishi.siblingIds ?? []),
  ]);
  if (candidateIds.size === 0) return null;
  for (const [, r] of world.rikishi) {
    if (r.id === recruitRikishi.id) continue;
    const matches = candidateIds.has(r.id) || (r.personId !== undefined && candidateIds.has(r.personId));
    if (matches && r.heyaId === heyaId) return { figure: r.shikona };
  }
  return null;
}

/** A senior stablemate out of the same school program — the pipeline texture. */
function findSchoolAlumni(
  world: WorldState,
  candidate: TalentCandidate,
  heyaId: string
): { figure: string; school: string } | null {
  const school = candidate.schoolOrigin;
  if (!school) return null;
  for (const [, r] of world.rikishi) {
    if (r.heyaId === heyaId && r.schoolOrigin === school) {
      return { figure: r.shikona, school };
    }
  }
  return null;
}

/**
 * W AB4 — signing-announcement coverage at materialization.
 *
 * Frequency discipline: only NOTABLE signings are covered — tsukedashi
 * credential holders, amateur stars, and recruits with a family/sibling
 * connection at the signing stable. Ordinary jonokuchi entrants stay
 * silent. At most one line per signing.
 *
 * Variant selection is first-match-wins in spec order: family_legacy →
 * sibling_in_stable → school_alumni → master_prediction / recruit_goal /
 * signing (the three generic frames rotate on the seeded stream). Every
 * resolve call is written literal-path with literal token keys for the
 * template-token integrity audit.
 *
 * Emitted at materialization inside `materializeCandidateToRikishiInternal`
 * — the moment the recruit becomes world-real — so player and NPC signings
 * surface identically through the same path.
 */
export function emitSigningAnnouncement(
  world: WorldState,
  builder: Builder,
  ctx: {
    rikishi: Rikishi;
    candidate: TalentCandidate;
    heya: Heya;
    /** The recruit's person identity as it existed BEFORE this
     *  materialization's family-network build (undefined for fresh persons —
     *  they carry no established edges by construction). */
    preexistingPerson?: PersonIdentity;
  }
): void {
  const { rikishi, candidate, heya, preexistingPerson } = ctx;
  const rng = rngForWorld(world, "media", `signing_${candidate.candidateId}`);

  const legacy = findLegacyFigure(world, preexistingPerson, heya.id);
  const sibling = findSiblingInStable(world, preexistingPerson, rikishi, heya.id);

  // Frequency gate — notable signings only. School-alumni texture alone
  // does not open the gate: a pipeline school is color, not news.
  const notable =
    candidate.tsukedashi !== undefined ||
    candidate.isAmateurStar === true ||
    legacy !== null ||
    sibling !== null;
  if (!notable) return;

  const heyaName = heya.name;
  let text: string | undefined;
  let suffix = "base";

  if (legacy) {
    const res = BardEngine.resolve(rng, "media.signing.family_legacy", {
      SHIKONA: rikishi.shikona,
      HEYA: heyaName,
      FIGURE: legacy.figure,
      RELATION: legacy.relation,
    });
    text = res.text;
    suffix = "legacy";
  } else if (sibling) {
    const res = BardEngine.resolve(rng, "media.signing.sibling_in_stable", {
      SHIKONA: rikishi.shikona,
      HEYA: heyaName,
      FIGURE: sibling.figure,
    });
    text = res.text;
    suffix = "sibling";
  } else {
    const alumni = findSchoolAlumni(world, candidate, heya.id);
    if (alumni) {
      const res = BardEngine.resolve(rng, "media.signing.school_alumni", {
        SHIKONA: rikishi.shikona,
        HEYA: heyaName,
        FIGURE: alumni.figure,
        SCHOOL: alumni.school,
      });
      text = res.text;
      suffix = "school";
    }
  }

  if (!text) {
    // Generic notable-signing frames rotate on the seeded stream — the
    // master's prediction, the recruit's own goal, or the plain signing note.
    const oyakataName = world.oyakata?.get(heya.oyakataId)?.shikona ?? heyaName;
    const pick = rng.int(0, 2);
    if (pick === 0) {
      const res = BardEngine.resolve(rng, "media.signing.master_prediction", {
        SHIKONA: rikishi.shikona,
        HEYA: heyaName,
        OYAKATA: oyakataName,
      });
      text = res.text;
      suffix = "master";
    } else if (pick === 1) {
      const res = BardEngine.resolve(rng, "media.signing.recruit_goal", {
        SHIKONA: rikishi.shikona,
        HEYA: heyaName,
      });
      text = res.text;
      suffix = "goal";
    } else {
      const res = BardEngine.resolve(rng, "media.signing.signing", {
        SHIKONA: rikishi.shikona,
        HEYA: heyaName,
      });
      text = res.text;
      suffix = "signing";
    }
  }

  if (!text) return;

  const line: PbpLine = {
    text,
    id: `signing-${rikishi.id}-${suffix}`,
    phase: "post_bout",
    tags: ["signing"],
  };
  builder.logEvent(
    "RECRUIT_DISCOVERED",
    "scouting",
    {
      status: "signing",
      incident: "Signing Announcement",
      narrative: [line],
    },
    {
      heyaId: heya.id,
      rikishiId: rikishi.id,
      importance: candidate.tsukedashi !== undefined || legacy !== null ? "notable" : "minor",
    }
  );
}
