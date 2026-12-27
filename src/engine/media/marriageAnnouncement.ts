/**
 * marriageAnnouncement.ts — W AB11 marriage-chain media extension.
 *
 * Bard-only coverage texture emitted when the `rikishi_marriage` chain's
 * announcement stage resolves. Never touches the chain's effects — those
 * momentum integers are D25 migration inventory.
 *
 * Variants:
 *  - base announcement — always
 *  - master commentary — when the heya has a resolvable master
 *  - in-law reaction — honestly data-gated two-hop derivation: the groom's
 *    sibling → that sibling's spouse → an active rikishi. Generated family
 *    networks do not currently produce this configuration (spouses mint as
 *    civilians), so the variant is dark in practice until generation links
 *    in-laws — the logic is correct for when the data exists.
 */
import type { WorldState } from "@/engine/types/world";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { rngForWorld } from "@/engine/core/rng";
import { BardEngine } from "@/engine/bard/BardEngine";
import { getRikishi } from "@/engine/core/queries";

/** Resolve the groom's brothers-in-law who are active rikishi: for each
 *  sibling edge of the groom, follow that sibling's spouse edges and keep
 *  the ones whose personId belongs to an active rikishi. */
function activeRikishiInLaws(world: WorldState, groomPersonId: string | undefined): string[] {
  if (!groomPersonId) return [];
  const identity = world.personIdentities?.get(groomPersonId);
  if (!identity?.familyRelations) return [];
  const spousePersonIds: string[] = [];
  for (const edge of identity.familyRelations) {
    if (edge.relation !== "sibling") continue;
    const sibling = world.personIdentities?.get(edge.personId);
    for (const sibEdge of sibling?.familyRelations ?? []) {
      if (sibEdge.relation === "spouse") spousePersonIds.push(sibEdge.personId);
    }
  }
  if (spousePersonIds.length === 0) return [];
  const spouseSet = new Set(spousePersonIds);
  const out: string[] = [];
  for (const rikishiId of world.activeRikishiIds) {
    const r = getRikishi(world, rikishiId);
    if (r?.personId && spouseSet.has(r.personId)) out.push(r.id);
  }
  return out.sort();
}

export function emitMarriageAnnouncementCoverage(
  world: WorldState,
  rikishiId: string | undefined,
  builder: ImpactBuilder
): void {
  if (!rikishiId) return;
  const groom = getRikishi(world, rikishiId);
  if (!groom) return;
  const heya = world.heyas?.get(groom.heyaId);
  const rng = rngForWorld(world, "media", `marriage_${rikishiId}_${world.week}`);
  const lines: PbpLine[] = [];
  const push = (text: string, idSuffix: string): void => {
    lines.push({
      text,
      id: `marriage-${rikishiId}-${idSuffix}`,
      phase: "post_bout",
      tags: ["marriage_media"],
    });
  };

  const base = BardEngine.resolve(rng, "media.marriage.announcement", {
    SHIKONA: groom.shikona,
    HEYA: heya?.name ?? "his heya",
  });
  if (base.text) push(base.text, "announcement");

  const masterName = heya?.oyakataId ? world.oyakata?.get(heya.oyakataId)?.name : undefined;
  if (masterName) {
    const master = BardEngine.resolve(rng, "media.marriage.master_commentary", {
      MASTER_NAME: masterName,
    });
    if (master.text) push(master.text, "master");
  }

  for (const inLawId of activeRikishiInLaws(world, groom.personId)) {
    const inLaw = getRikishi(world, inLawId);
    if (!inLaw) continue;
    const reaction = BardEngine.resolve(rng, "media.marriage.in_law_reaction", {
      INLAW_SHIKONA: inLaw.shikona,
    });
    if (reaction.text) push(reaction.text, `inlaw-${inLawId}`);
  }

  if (lines.length === 0) return;
  builder.logEvent(
    "LIFECYCLE_EVENT",
    "career",
    {
      status: "marriage_announcement",
      rikishiId,
      heyaId: groom.heyaId,
      shikona: groom.shikona,
      narrative: lines,
    },
    { rikishiId, heyaId: groom.heyaId, importance: "minor" }
  );
}
