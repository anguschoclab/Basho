/**
 * seasonTurnPresser.ts — W AB14 committee pressers + season pledges.
 *
 * Real sumo: the season turn is when the wrestlers' committee speaks —
 * injury honesty before the basho, quantified resolves from the top
 * ranks, veterans reflecting on limited time, the newly salaried
 * welcomed. Council delegates provide honest attribution when the
 * council exists; framing degrades to the generic committee otherwise.
 *
 * Class discipline: at most one line per class, subjects seeded. A
 * healthy rikishi never emits injury transparency; media dismissal
 * requires the firebrand press persona; initiation reads the AB2
 * debut counters and never fabricates. The quantified-resolve line
 * writes the matching pledge — copy and state can never diverge
 * because the goal is chosen first and the template path keyed to it.
 */
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { PbpLine, PbpTag } from "@/engine/bout/narrative/pbpTypes";
import { rngForWorld } from "@/engine/core/rng";
import { BardEngine } from "@/engine/bard/BardEngine";
import { getRikishi } from "@/engine/core/queries";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";

function activeSekitori(world: WorldState): Rikishi[] {
  const out: Rikishi[] = [];
  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (r && isSekitoriDivision(r.division)) out.push(r);
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export function emitSeasonTurnPresser(world: WorldState, builder: ImpactBuilder): void {
  if (world.cyclePhase !== "post_basho" && world.cyclePhase !== "pre_basho") return;
  const sekitori = activeSekitori(world);
  if (sekitori.length === 0) return;
  const rng = rngForWorld(world, "media", `season_presser_${world.year}_${world.week}`);
  const lines: PbpLine[] = [];
  const push = (text: string, idSuffix: string, tag: PbpTag): void => {
    lines.push({ text, id: `presser-${idSuffix}`, phase: "post_bout", tags: ["season_presser", tag] });
  };

  // Committee framing — delegate attribution only when the council exists.
  const delegates = world.economy?.rikishiCouncil?.delegates ?? [];
  if (delegates.length > 0) {
    const kaicho =
      delegates.find((d) => d.role === "kaicho") ??
      delegates[Math.floor(rng.next() * delegates.length)];
    const lead = BardEngine.resolve(rng, "media.season_presser.committee_lead", {
      DELEGATE: kaicho.shikona,
    });
    if (lead.text) push(lead.text, "lead", "committee");
  }

  // injury_transparency — withdrawal-recommended or carrying an injury.
  const assessments = world.runtime.preBashoAssessment?.rikishiAssessments;
  const injuryCandidates = sekitori.filter((r) => {
    if (r.injuryStatus?.severity) return true;
    const a = assessments instanceof Map ? assessments.get(r.id) : undefined;
    return a?.withdrawalRecommended === true || a?.injuryRisk === "high";
  });
  if (injuryCandidates.length > 0) {
    const subject = injuryCandidates[Math.floor(rng.next() * injuryCandidates.length)];
    const res = BardEngine.resolve(rng, "media.season_presser.injury_transparency", {
      SHIKONA: subject.shikona,
    });
    if (res.text) push(res.text, `injury-${subject.id}`, "injury_transparency");
  }

  // season_resolve — the single highest-tier: yokozuna first, else an ozeki.
  const yokozuna = sekitori.filter((r) => r.rank === "yokozuna");
  const ozeki = sekitori.filter((r) => r.rank === "ozeki");
  const resolveSubject =
    yokozuna.length > 0
      ? yokozuna[Math.floor(rng.next() * yokozuna.length)]
      : ozeki.length > 0
        ? ozeki[Math.floor(rng.next() * ozeki.length)]
        : undefined;
  if (resolveSubject) {
    const isYoko = resolveSubject.rank === "yokozuna";
    const goal: "yusho" | "perfect_score" = rng.next() < 0.5 ? "yusho" : "perfect_score";
    // Literal-path resolution per the token audit — the goal keys the path
    // so copy and written pledge can never diverge.
    const res = isYoko
      ? goal === "yusho"
        ? BardEngine.resolve(rng, "media.season_presser.resolve_yokozuna_yusho", { SHIKONA: resolveSubject.shikona })
        : BardEngine.resolve(rng, "media.season_presser.resolve_yokozuna_perfect", { SHIKONA: resolveSubject.shikona })
      : goal === "yusho"
        ? BardEngine.resolve(rng, "media.season_presser.resolve_ozeki_yusho", { SHIKONA: resolveSubject.shikona })
        : BardEngine.resolve(rng, "media.season_presser.resolve_ozeki_perfect", { SHIKONA: resolveSubject.shikona });
    if (res.text) {
      push(res.text, `resolve-${resolveSubject.id}`, "season_resolve");
      builder.updateRikishi(resolveSubject.id, {
        pledge: {
          goal,
          madeYear: world.year,
          madeBasho: world.competition?.bashoName ?? "hatsu",
        },
      });
    }
  }

  // veteran_time — age 33+ sekitori.
  const veterans = sekitori.filter((r) => world.year - r.birthYear >= 33);
  if (veterans.length > 0) {
    const subject = veterans[Math.floor(rng.next() * veterans.length)];
    const res = BardEngine.resolve(rng, "media.season_presser.veteran_time", {
      SHIKONA: subject.shikona,
    });
    if (res.text) push(res.text, `veteran-${subject.id}`, "veteran_time");
  }

  // media_dismissal — firebrand persona only, and even then rarely.
  const firebrands = sekitori.filter((r) => r.pressPersona === "firebrand");
  if (firebrands.length > 0 && rng.next() < 0.25) {
    const subject = firebrands[Math.floor(rng.next() * firebrands.length)];
    const res = BardEngine.resolve(rng, "media.season_presser.media_dismissal", {
      SHIKONA: subject.shikona,
    });
    if (res.text) push(res.text, `dismissal-${subject.id}`, "media_dismissal");
  }

  // initiation — newly salaried: the debut basho IS the most recent one.
  const debutants = sekitori.filter(
    (r) =>
      r.careerBashoCount !== undefined &&
      r.sekitoriDebutBashoCount !== undefined &&
      r.careerBashoCount === r.sekitoriDebutBashoCount
  );
  if (debutants.length > 0) {
    const subject = debutants[Math.floor(rng.next() * debutants.length)];
    const res = BardEngine.resolve(rng, "media.season_presser.initiation", {
      SHIKONA: subject.shikona,
    });
    if (res.text) push(res.text, `initiation-${subject.id}`, "initiation");
  }

  if (lines.length === 0) return;
  builder.logEvent(
    "MEDIA_RESPONSE",
    "media",
    {
      status: "season_turn_presser",
      cyclePhase: world.cyclePhase,
      narrative: lines,
    },
    { importance: "minor" }
  );
}
