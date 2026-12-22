/**
 * preRelocationPresentationReference.ts
 * =======================================================
 * FROZEN REFERENCE COPY — the pre-relocation eventPresentation.ts exactly as
 * it existed at HEAD before the D4 Phase-1 relocation (world-reading variant).
 *
 * PROVENANCE: git show HEAD:src/engine/events/eventPresentation.ts, copied
 * verbatim except removal of a vacuous empty type-import line. DO NOT EDIT —
 * this file is the bit-exactness reference for the matrix oracle in
 * tests/unit/engine/events/eventResolutionMatrix.test.ts. If the relocation
 * is correct, the render-side snapshot-resolution presenter produces output
 * identical to this world-reading reference for every input.
 */

/**
 * eventPresentation.ts
 * =====================
 * Central presentation policy for impact-queued engine events.
 *
 * Producers log structured data and often no title/summary. Before this
 * module, ImpactResolver fell back to humanizing the event TYPE — hundreds
 * of player-visible events rendered as literally "Lifecycle Event |
 * Lifecycle Event." and every event defaulted to importance "notable",
 * which defeated the feed's minImportance filter (the firehose).
 *
 * This policy derives factual, entity-aware titles/summaries from the
 * event's structured data (type + status/incident), and calibrates default
 * importance per type+status: rare career/world events are notable for
 * everyone; routine stable-management events are notable only for the
 * player heya; everything else falls back to minor.
 *
 * Deliberately deterministic — no rng, no BardEngine. These are factual
 * one-liners, not flavor prose.
 */

import type { WorldState } from "@/engine/types/world";
import type { EventImportance, NarrativeContext } from "@/engine/types/events";
import { enrichEventContext } from "@/engine/events/domains/context";

export interface EventPresentation {
  title: string;
  summary: string;
}

/** Human labels for rikishi request machine keys — never render the raw key. */
const REQUEST_TYPE_LABELS: Record<string, string> = {
  request_rest: "rest",
  request_intensity: "a training-intensity change",
  seek_transfer: "a transfer",
  retirement_consideration: "retirement consideration",
  mentor_request: "a mentor",
  tactic_dispute: "a tactic change",
};

function requestLabel(requestType: unknown): string {
  if (typeof requestType !== "string") return "a request";
  return REQUEST_TYPE_LABELS[requestType] ?? "a request";
}

function shikonaOf(world: WorldState, id: unknown): string | undefined {
  if (typeof id !== "string") return undefined;
  const r = world.rikishi.get(id);
  return r?.shikona || r?.name || undefined;
}

function heyaNameOf(world: WorldState, id: unknown): string | undefined {
  if (typeof id !== "string") return undefined;
  return world.heyas.get(id)?.name;
}

/** Statuses marking rare, world-significant career/institution events. */
const CAREER_SIGNIFICANT = new Set([
  "retirement",
  "retired",
  "deceased",
  "hof_induction",
  "hof_eligible",
  "stable_founded",
  "oyakata_promotion",
  "elder_stock_acquired",
  "naturalization",
  "historic_achievement",
  "wins_milestone",
  "iron_man_streak",
  "origin_first",
]);

/** Routine stable-management statuses — noise unless they concern the player. */
const ROUTINE = new Set([
  "mentor_assigned",
  "sparring_pair_assigned",
  "treated",
  "withdrawn_kyujo",
  "injury",
  "injury_bout",
  "injury_aggravated",
  "recovery",
  "illness_diagnosis",
  "illness_worsens",
  "illness_recovery",
]);

function presentLifecycle(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const ctx = enrichEventContext(world, data);
  const status = typeof data.status === "string" ? data.status : "";
  const shikona = (ctx.shikona as string) ?? (typeof data.shikona === "string" ? data.shikona : undefined);
  const heyaName = (ctx.heya as string) ?? heyaNameOf(world, data.heyaId);
  const name = shikona ?? "A rikishi";

  switch (status) {
    case "mentor_assigned": {
      const mentorName = shikonaOf(world, data.mentorId) ?? "a senior stablemate";
      return {
        title: `${name} — Mentor Assigned`,
        summary: `${name} is now training under ${mentorName}'s guidance.`,
      };
    }
    case "sparring_pair_assigned": {
      const aName = shikonaOf(world, data.aId) ?? name;
      const bName = shikonaOf(world, data.bId) ?? "a stablemate";
      return {
        title: `Sparring pairing — ${aName} & ${bName}`,
        summary: `${aName} and ${bName} are now regular sparring partners.`,
      };
    }
    case "injury":
    case "injury_bout": {
      const weeks = typeof data.score === "number" && data.score > 0 ? ` — out for roughly ${data.score} week${data.score === 1 ? "" : "s"}` : "";
      return {
        title: `${name} — Injury`,
        summary: `${name} has suffered an injury${weeks}.`,
      };
    }
    case "injury_aggravated":
      return { title: `${name} — Injury Worsens`, summary: `${name}'s injury has been aggravated.` };
    case "recovery":
      return { title: `${name} — Recovery`, summary: `${name} has recovered and returns to full training.` };
    case "illness_diagnosis":
      return { title: `${name} — Illness`, summary: `${name} has been diagnosed with a serious illness.` };
    case "illness_worsens":
      return { title: `${name} — Illness Worsens`, summary: `${name}'s illness has taken a turn for the worse.` };
    case "illness_recovery":
      return { title: `${name} — Illness Recovery`, summary: `${name} has recovered from illness.` };
    case "withdrawn_kyujo":
      return { title: `${name} — Kyujo`, summary: `${name} has withdrawn (kyujo) and will miss upcoming bouts.` };
    case "treated":
      return { title: `${name} — Treatment`, summary: `${name} received medical treatment.` };
    case "request_granted":
    case "request_denied": {
      const verdict = status === "request_granted" ? "granted" : "denied";
      return {
        title: `${name} — Request ${verdict === "granted" ? "Granted" : "Denied"}`,
        summary: `${name}'s request for ${requestLabel(data.requestType)} was ${verdict}.`,
      };
    }
    case "retirement":
    case "retired": {
      const wins = typeof data.careerWins === "number" ? ` with ${data.careerWins} career wins` : "";
      return {
        title: `${name} — Intai`,
        summary: `${name} has announced their retirement (intai)${wins}.`,
      };
    }
    case "deceased":
      return { title: `${name} — Passing`, summary: `${name} has passed away.` };
    case "hof_induction":
      return { title: `${name} — Hall of Fame`, summary: `${name} has been inducted into the Hall of Fame.` };
    case "hof_eligible":
      return { title: `${name} — Hall of Fame Eligible`, summary: `${name} is now eligible for the Hall of Fame.` };
    case "wins_milestone":
      return { title: `${name} — Career Milestone`, summary: `${name} has reached a career wins milestone.` };
    case "iron_man_streak":
      return { title: `${name} — Iron Man`, summary: `${name}'s consecutive-appearance streak continues.` };
    case "elder_stock_acquired":
      return { title: `${name} — Elder Stock`, summary: `${name} has acquired elder stock (toshiyori kabu).` };
    case "stable_founded":
      return {
        title: `${heyaName ?? "A new stable"} Founded`,
        summary: `${heyaName ?? "A new stable"} has been founded.`,
      };
    case "oyakata_promotion":
      return {
        title: `New leadership at ${heyaName ?? "the stable"}`,
        summary: `A new oyakata takes command at ${heyaName ?? "the stable"}.`,
      };
    case "naturalization":
      return { title: `${name} — Naturalization`, summary: `${name} has been granted Japanese citizenship.` };
    case "transferred":
      return {
        title: `${name} — Transfer`,
        summary: `${name} has transferred${heyaName ? ` to ${heyaName}` : " to a new stable"}.`,
      };
    case "bloodline_registered":
      return { title: `Bloodline registered`, summary: `A new rikishi bloodline has been registered.` };
    case "origin_first":
      return { title: `${name} — First of their origin`, summary: `${name} is the first sekitori from their home region.` };
    case "historic_achievement": {
      const incident = typeof data.incident === "string" ? data.incident.replace(/_/g, " ") : "a historic achievement";
      return { title: `${name} — Historic Achievement`, summary: `${name} has accomplished ${incident}.` };
    }
    case "exhibition_rivalry_seeded":
      return { title: `Exhibition rivalry seeded`, summary: `A rivalry was kindled on the exhibition tour.` };
    case "sansho_ceremony":
      return { title: `Sansho ceremony`, summary: `The special prizes are conferred.` };
    default: {
      // Unknown/future lifecycle statuses: when an entity resolves, produce
      // entity-aware generic text with the humanized status — a lifecycle
      // event the world can speak about must never fall through to bare-type
      // telemetry. When no entity resolves, return null so the resolver's
      // central fallback stays deterministic and nothing is fabricated.
      const subject = shikona ?? heyaName;
      if (!subject) return null;
      const human = humanizeKey(status);
      if (!human) return null;
      const label = human.charAt(0).toUpperCase() + human.slice(1);
      return {
        title: `${subject} — ${label}`,
        summary: `${subject} — ${human}.`,
      };
    }
  }
}

function presentAward(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const ctx = enrichEventContext(world, data);
  const shikona = (ctx.shikona as string) ?? (typeof data.shikona === "string" ? data.shikona : undefined);
  const name = shikona ?? "A rikishi";
  const status = typeof data.status === "string" ? data.status : "";

  switch (status) {
    case "kensho": {
      const envelopes = typeof data.envelopes === "number" ? data.envelopes : undefined;
      const money = typeof data.kensho === "number" ? data.kensho : undefined;
      const envText = envelopes !== undefined ? `${envelopes} kensho envelope${envelopes === 1 ? "" : "s"}` : "kensho envelopes";
      const moneyText = money !== undefined ? ` (¥${money.toLocaleString("en-US")})` : "";
      return {
        title: `${name} — Kensho`,
        summary: `${name} collected ${envText}${moneyText}.`,
      };
    }
    case "special_prize": {
      const regimen = typeof data.regimen === "string" ? data.regimen : "a special prize";
      return {
        title: `${name} — ${regimen}`,
        summary: `${name} receives ${regimen}.`,
      };
    }
    default:
      if (shikona) {
        return { title: `${name} — Award`, summary: `${name} receives an award.` };
      }
      return null;
  }
}

function presentStrategyShift(world: WorldState, data: NarrativeContext): EventPresentation {
  const heyaName = heyaNameOf(world, data.heyaId) ?? "A stable";
  const intensity = typeof data.intensity === "string" ? data.intensity : undefined;
  const reasoning = typeof data.reasoning === "string" ? data.reasoning : undefined;
  const planId = typeof data.planId === "string" ? data.planId : undefined;

  const target = intensity ?? planId ?? "a new approach";
  const base = intensity
    ? `${heyaName} moves to ${intensity} training.`
    : `${heyaName} shifts toward ${target}.`;
  return {
    title: `${heyaName} shifts to ${target}`,
    summary: reasoning ? `${base} ${reasoning}` : base,
  };
}

/** Human-readable rendering of snake_case incident/machine keys. */
function humanizeKey(key: unknown): string {
  if (typeof key !== "string" || !key) return "";
  return key.replace(/_/g, " ").replace(/\|/g, ", ");
}

function presentBoutResolved(data: NarrativeContext): EventPresentation | null {
  if (data.isDraw) {
    const east = typeof data.east === "string" ? data.east : "East";
    const west = typeof data.west === "string" ? data.west : "West";
    const drawType = typeof data.drawType === "string" ? data.drawType : "a draw";
    return {
      title: `${east} — ${west} ends in ${drawType}`,
      summary: `${east} and ${west} could not be separated — ${drawType}.`,
    };
  }
  const winner = typeof data.winner === "string" ? data.winner : undefined;
  const loser = typeof data.loser === "string" ? data.loser : undefined;
  if (!winner || !loser) return null;
  const kimarite = typeof data.kimarite === "string" ? data.kimarite : undefined;
  const kinboshi = data.isKinboshi === true;
  const upset = data.upset === true;
  const titleTag = kinboshi ? "Kinboshi — " : upset ? "Upset — " : "";
  return {
    title: `${titleTag}${winner} def. ${loser}`,
    summary: `${winner} defeated ${loser}${kimarite ? ` by ${kimarite}` : ""}${kinboshi ? " — a kinboshi upset" : upset ? " — an upset" : ""}.`,
  };
}

function presentGovernanceRuling(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const shikona =
    (typeof data.shikona === "string" ? data.shikona : undefined) ?? shikonaOf(world, data.rikishiId);
  const heyaName = heyaNameOf(world, data.heyaId);
  const reason = typeof data.reason === "string" ? data.reason : undefined;
  const incident = typeof data.incident === "string" ? data.incident : undefined;
  const subject = shikona ?? heyaName;
  if (!subject && !reason && !incident) return null;
  const detail = reason ?? humanizeKey(incident);
  return {
    title: `${subject ?? "JSA"} — ruling`,
    summary: detail
      ? `${subject ? `${subject}: ` : ""}${detail}.`
      : `${subject ?? "The JSA"} receives a governance ruling.`,
  };
}

function presentMediaResponse(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const status = typeof data.status === "string" ? data.status : "";
  const incident = typeof data.incident === "string" ? data.incident : undefined;
  const shikona = typeof data.shikona === "string" ? data.shikona : undefined;
  if (status === "meta_shift" && incident) {
    return {
      title: shikona ? `${shikona} — media narrative shifts` : "Media narrative shifts",
      summary: incident,
    };
  }
  const response = typeof data.response === "string" ? data.response : undefined;
  const heyaName = heyaNameOf(world, data.heyaId);
  if (response) {
    return {
      title: `${heyaName ?? "The stable"} — press response`,
      summary: `${heyaName ?? "The stable"} chooses to ${response} in front of the press.`,
    };
  }
  if (incident) {
    return {
      title: shikona ? `${shikona} — media response` : "Media response",
      summary: incident,
    };
  }
  return null;
}

function presentBashoStatus(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const status = typeof data.status === "string" ? data.status : "";
  const shikona =
    (typeof data.shikona === "string" ? data.shikona : undefined) ?? shikonaOf(world, data.rikishiId);
  const heyaName = heyaNameOf(world, data.heyaId);
  const name = shikona ?? "A rikishi";
  switch (status) {
    case "day_advanced": {
      const day = typeof data.day === "number" ? data.day : undefined;
      return {
        title: day !== undefined ? `Day ${day}` : "Basho day advances",
        summary: day !== undefined ? `The tournament moves to day ${day}.` : "The tournament day advances.",
      };
    }
    case "callup": {
      const shikona = typeof data.shikona === "string" ? data.shikona : "A rikishi";
      const division = typeof data.division === "string" ? data.division : "the next division";
      return {
        title: `${shikona} — called up`,
        summary: `${shikona} is called up to ${division} duty.`,
      };
    }
    case "nakabi_checkpoint": {
      const leader = typeof data.leaderShikona === "string" ? data.leaderShikona : "The leader";
      const wins = typeof data.leaderWins === "number" ? data.leaderWins : undefined;
      const losses = typeof data.leaderLosses === "number" ? data.leaderLosses : undefined;
      const record = wins !== undefined && losses !== undefined ? `${wins}-${losses}` : undefined;
      const undefeated = typeof data.undefeatedCount === "number" ? data.undefeatedCount : undefined;
      return {
        title: `Nakabi — ${leader} leads${record ? ` at ${record}` : ""}`,
        summary: `Midway through the basho, ${leader} leads${record ? ` at ${record}` : ""}${undefeated !== undefined ? ` — ${undefeated} still undefeated` : ""}.`,
      };
    }
    case "meta_shift": {
      const incident = typeof data.incident === "string" ? humanizeKey(data.incident) : undefined;
      return {
        title: "Basho storyline update",
        summary: incident ? `The tournament narrative shifts — ${incident}.` : "The tournament narrative shifts.",
      };
    }
    case "exhibition_tour": {
      const participants = typeof data.participantCount === "number" ? data.participantCount : undefined;
      const days = typeof data.tourDays === "number" ? data.tourDays : undefined;
      const scale = [
        days !== undefined && `${days} days`,
        participants !== undefined && `${participants} sekitori`,
      ]
        .filter(Boolean)
        .join(", ");
      return {
        title: "Jungyo tour begins",
        summary: `The regional exhibition tour begins${scale ? ` — ${scale}` : ""}.`,
      };
    }
    case "banzuke_movement": {
      // Producer threads MovementEvent fields: from/to are "division:rankCode"
      // compact strings (or "banzuke-gai"), kind is promotion/demotion. The
      // Bard narrative prose rides in `description` and wins the summary —
      // the title's job is the compact directional fact. Division-crossing
      // moves name the division; same-division moves name the rank code,
      // which is established player-facing vocabulary (RankBadge/RivalryCard).
      const kind = data.kind === "demotion" ? "demotion" : "promotion";
      const verb = kind === "demotion" ? "demoted" : "promoted";
      const from = typeof data.from === "string" ? data.from : undefined;
      const to = typeof data.to === "string" ? data.to : undefined;
      const toParts = to?.includes(":") ? to.split(":") : undefined;
      const fromParts = from?.includes(":") ? from.split(":") : undefined;
      let dest = "";
      if (to && !toParts) dest = ` to ${to}`;
      else if (toParts && fromParts && toParts[0] !== fromParts[0]) dest = ` to ${toParts[0]}`;
      else if (toParts) dest = ` to ${toParts[1]}`;
      return {
        title: `${name} — ${verb}${dest}`,
        summary:
          from && to
            ? `${name} is ${verb} from ${from} to ${to} on the new banzuke.`
            : `${name} is ${verb} on the new banzuke.`,
      };
    }
    case "kyujo_return": {
      const missed = typeof data.bashosMissed === "number" ? data.bashosMissed : undefined;
      const narrative = typeof data.narrative === "string" && data.narrative ? data.narrative : undefined;
      const bashoText =
        missed !== undefined ? ` after missing ${missed} basho${missed === 1 ? "" : "s"}` : "";
      return {
        title: `${name} — returns from kyujo`,
        summary: narrative ?? `${name} returns to the banzuke${bashoText}.`,
      };
    }
    case "kachi_nokori": {
      const wins = typeof data.wins === "number" ? data.wins : undefined;
      const losses = typeof data.losses === "number" ? data.losses : undefined;
      const surplus = typeof data.kachiNokori === "number" ? data.kachiNokori : undefined;
      const record = wins !== undefined && losses !== undefined ? `${wins}-${losses}` : undefined;
      const surplusText =
        surplus !== undefined ? `${surplus} surplus win${surplus === 1 ? "" : "s"} (kachi-nokori)` : "kachi-nokori";
      return {
        title: `${name} — kachi-nokori`,
        summary: `${name} finishes ${record ?? "the basho with a winning record"} — ${surplusText} banked toward mochikyukin.`,
      };
    }
    default: {
      // Entity-aware generic — same contract as presentLifecycle's default:
      // a basho-status event the world can speak about must never fall
      // through to bare-type telemetry. Covers the long tail of rare statuses
      // (gomenfuda_posted, sekitori_presser, ozeki_promotion, sanction
      // warnings, pledges, watch notices) and every future status, with facts
      // riding in the producer description/summary chain. Heya-scoped
      // statuses (JSA sanctions) resolve the stable when no rikishi is
      // threaded. When no entity resolves, a self-contained incident (the
      // election shapes) still carries the facts — only when neither exists
      // do we return null so nothing is fabricated.
      const human = humanizeKey(status);
      if (!human) return null;
      const label = human.charAt(0).toUpperCase() + human.slice(1);
      const subject = shikona ?? heyaName;
      if (!subject) {
        const incident = typeof data.incident === "string" && data.incident ? data.incident : undefined;
        if (!incident) return null;
        return {
          title: label,
          summary: incident.endsWith(".") ? incident : `${incident}.`,
        };
      }
      return {
        title: `${subject} — ${label}`,
        summary: `${subject} — ${human}.`,
      };
    }
  }
}

function presentMedicalReport(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const shikona =
    (typeof data.shikona === "string" ? data.shikona : undefined) ?? shikonaOf(world, data.rikishiId) ?? "A rikishi";
  const severity = typeof data.severity === "string" ? data.severity : undefined;
  const posture = typeof data.posture === "string" ? data.posture : undefined;
  const facts = [severity && `${severity} severity`, posture && `${posture} posture`]
    .filter(Boolean)
    .join(", ");
  return {
    title: `${shikona} — medical report`,
    summary: facts ? `${shikona}'s medical report: ${facts}.` : `${shikona} receives a medical report.`,
  };
}

function presentWelfareCompliance(data: NarrativeContext): EventPresentation | null {
  const heyaName =
    (typeof data.heyaname === "string" ? data.heyaname : undefined) ??
    (typeof data.heyaName === "string" ? (data.heyaName) : undefined);
  const status = typeof data.status === "string" ? data.status : undefined;
  const reason = typeof data.reason === "string" ? humanizeKey(data.reason) : undefined;
  if (!heyaName && !status) return null;
  return {
    title: `${heyaName ?? "Stable"} — welfare ${status ?? "update"}`,
    summary: `${heyaName ?? "The stable"}'s welfare compliance moves to ${status ?? "review"}${reason ? ` — drivers: ${reason}` : ""}.`,
  };
}

function presentNpcManagerDecision(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const decision = typeof data.decision === "string" ? data.decision : undefined;
  const heyaName = heyaNameOf(world, data.heyaId);
  if (decision) {
    return {
      title: `${heyaName ?? "Rival stable"} — front office`,
      summary: `${heyaName ? `${heyaName}: ` : ""}${decision}.`,
    };
  }
  // NPCStrategyFramework shape: archetype/action/entity keys + free-text reasoning.
  const action = typeof data.action === "string" ? humanizeKey(data.action) : undefined;
  const sponsor = typeof data.sponsor === "string" ? data.sponsor : undefined;
  const reasoning = typeof data.reasoning === "string" ? data.reasoning : undefined;
  if (action || reasoning) {
    const detail = sponsor ? `${action} — ${sponsor}` : (action ?? reasoning);
    return {
      title: `${heyaName ?? "Rival stable"} — front office`,
      summary: `${heyaName ? `${heyaName}: ` : ""}${detail}.`,
    };
  }
  // Recruitment-bidding shape: candidateName/bidAmount — rival pursuit of a
  // recruit is exactly the world texture scouting should surface.
  const candidate = typeof data.candidateName === "string" ? data.candidateName : undefined;
  if (candidate) {
    const bid = typeof data.bidAmount === "number" ? ` (¥${Math.round(data.bidAmount).toLocaleString("en-US")})` : "";
    return {
      title: `${heyaName ?? "Rival stable"} — recruitment move`,
      summary: `${heyaName ?? "A rival stable"} pursues ${candidate}${bid}.`,
    };
  }
  // Strategy-declaration shape (npc/ticks.ts): {strategy, ambition} — the
  // stable's directional pivot is exactly the intelligence a player scans
  // rival behavior for.
  const strategy = typeof data.strategy === "string" ? humanizeKey(data.strategy) : undefined;
  if (strategy) {
    return {
      title: `${heyaName ?? "Rival stable"} — strategy shift`,
      summary: `${heyaName ?? "A rival stable"} adopts a ${strategy} strategy.`,
    };
  }
  return null;
}

function presentDegeikoScheduled(data: NarrativeContext): EventPresentation | null {
  const heya = typeof data.heya === "string" ? data.heya : undefined;
  const target = typeof data.targetHeya === "string" ? data.targetHeya : undefined;
  const count = Array.isArray(data.rikishiIds) ? data.rikishiIds.length : undefined;
  const sizeText = count !== undefined ? `${count} rikishi` : "a delegation";
  if (!heya || !target) {
    // Degenerate edge — a stable dissolved mid-session leaves the name keys
    // unthreaded. Degrade to the delegation facts rather than bare telemetry;
    // the event itself is real even when the entities are gone.
    if (count === undefined) return null;
    return {
      title: "Degeiko session scheduled",
      summary: `A stable sends ${sizeText} to train at another stable.`,
    };
  }
  return {
    title: `${heya} — degeiko at ${target}`,
    summary: `${heya} sends ${sizeText} to train at ${target}.`,
  };
}

function presentDegeikoCompleted(data: NarrativeContext): EventPresentation | null {
  const heya = typeof data.heya === "string" ? data.heya : undefined;
  const target = typeof data.targetHeya === "string" ? data.targetHeya : undefined;
  const count = Array.isArray(data.rikishiIds) ? data.rikishiIds.length : undefined;
  const sizeText = count !== undefined ? `${count} rikishi` : "The delegation";
  const singular = count === undefined || count === 1;
  if (!heya || !target) {
    if (count === undefined) return null;
    return {
      title: "Degeiko session completed",
      summary: `${sizeText} complete${singular ? "s" : ""} degeiko training at a host stable.`,
    };
  }
  return {
    title: `${heya} — degeiko completed at ${target}`,
    summary: `${sizeText} from ${heya} complete${singular ? "s" : ""} degeiko training at ${target}.`,
  };
}

function presentPoliticalFavorRedeemed(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const heyaName = heyaNameOf(world, data.heyaId);
  const incident = typeof data.incident === "string" && data.incident ? data.incident : undefined;
  const favorId = typeof data.favorId === "string" ? data.favorId : undefined;
  const cost = typeof data.cost === "number" ? data.cost : undefined;
  if (!heyaName && !incident && !favorId) return null;
  const fallback = favorId
    ? `${heyaName ?? "The stable"} redeems a faction favor — ${humanizeKey(favorId)}${cost !== undefined ? ` (cost ${cost} political capital)` : ""}.`
    : `${heyaName ?? "The stable"} redeems a faction favor.`;
  return {
    title: `${heyaName ?? "Stable"} — faction favor redeemed`,
    summary: incident ? (incident.endsWith(".") ? incident : `${incident}.`) : fallback,
  };
}

function presentSanshoConditional(data: NarrativeContext): EventPresentation | null {
  const prize = typeof data.prize === "string" ? data.prize : undefined;
  const shikona = typeof data.shikona === "string" ? data.shikona : undefined;
  const condition = typeof data.condition === "string" ? data.condition : undefined;
  if (!prize && !shikona) return null;
  return {
    title: `${shikona ?? "A rikishi"} — ${prize ?? "sansho"} watch`,
    summary: `${shikona ?? "A rikishi"}${condition ? ` has ${condition} the` : " is in contention for the"} ${prize ?? "special prize"}.`,
  };
}

function presentRetirementAnnounced(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const shikona =
    (typeof data.shikona === "string" ? data.shikona : undefined) ??
    shikonaOf(world, data.rikishiId) ??
    "A rikishi";
  const rank = typeof data.rankAtRetirement === "string" ? data.rankAtRetirement : undefined;
  const wins = typeof data.careerWins === "number" ? data.careerWins : undefined;
  const facts = [
    rank && `retires as a ${rank}`,
    wins !== undefined && `${wins} career wins`,
    typeof data.age === "number" && `aged ${data.age}`,
  ]
    .filter(Boolean)
    .join(", ");
  return {
    title: `${shikona} — intai`,
    summary: facts ? `${shikona} announces retirement — ${facts}.` : `${shikona} announces retirement.`,
  };
}

function presentManagementDecision(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const heyaName = heyaNameOf(world, data.heyaId);
  const intensity = typeof data.intensity === "string" ? data.intensity : undefined;
  const focus = typeof data.focus === "string" ? data.focus : undefined;
  if (!heyaName && !intensity && !focus) return null;
  const direction = [intensity, focus].filter(Boolean).join(" / ");
  return {
    title: `${heyaName ?? "Stable"} — training direction`,
    summary: direction
      ? `${heyaName ?? "The stable"} sets a ${direction} training direction.`
      : `${heyaName ?? "The stable"} reviews its training direction.`,
  };
}

function presentFacilityUpgraded(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const heyaName =
    heyaNameOf(world, data.heyaId) ??
    (typeof data.heyaname === "string" ? data.heyaname : undefined);
  const facility =
    (typeof data.facility === "string" ? data.facility : undefined) ??
    (typeof data.axis === "string" ? data.axis : undefined);
  const level = typeof data.level === "number" ? data.level : undefined;
  const incident = typeof data.incident === "string" ? data.incident : undefined;
  // Axis-investment shape: from/to point movement rather than a level.
  const from = typeof data.from === "number" ? data.from : undefined;
  const to = typeof data.to === "number" ? data.to : undefined;
  if (!facility && !incident) return null;
  const what = facility ?? "a facility";
  const movement =
    from !== undefined && to !== undefined ? ` from ${from} to ${to}` : level !== undefined ? ` to level ${level}` : "";
  return {
    title: `${heyaName ?? "Stable"} — facility improvement`,
    summary:
      incident ?? `${heyaName ?? "The stable"} invests in its ${what}${movement}.`,
  };
}

function presentFinancialAlert(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const heyaName =
    heyaNameOf(world, data.heyaId) ??
    (typeof data.heyaname === "string" ? data.heyaname : undefined);
  const reason = typeof data.reason === "string" ? data.reason : undefined;
  const incident = typeof data.incident === "string" ? humanizeKey(data.incident) : undefined;
  const status = typeof data.status === "string" ? data.status : undefined;
  // Loan shapes thread `reason` (strings-attached detail); crisis shapes
  // (dramaGenerator insolvency) thread only `incident`; NPC awareness shapes
  // thread only `decision` — all three are factual.
  const decision = typeof data.decision === "string" ? humanizeKey(data.decision) : undefined;
  const detail = reason ?? incident ?? decision;
  if (!detail) return null;
  return {
    title: `${heyaName ?? "Stable"} — financial ${status ?? "alert"}`,
    summary: detail.endsWith(".") ? detail : `${detail}.`,
  };
}

function presentPhaseTransition(data: NarrativeContext): EventPresentation | null {
  const from = typeof data.from === "string" ? humanizeKey(data.from) : undefined;
  const to = typeof data.to === "string" ? humanizeKey(data.to) : undefined;
  const basho = typeof data.basho === "string" ? data.basho : undefined;
  if (!to) return null;
  const bashoText = basho ? `the ${basho} basho` : "the tournament";
  return {
    title: basho ? `${basho} — ${to}` : `Tournament — ${to}`,
    summary:
      to === "active basho"
        ? `The ${basho ?? ""} basho begins.`
        : `${bashoText[0].toUpperCase()}${bashoText.slice(1)} moves from ${from ?? "the previous phase"} to ${to}.`,
  };
}

function presentRivalryHeatSpike(data: NarrativeContext): EventPresentation | null {
  const winner = typeof data.winner === "string" ? data.winner : undefined;
  const loser = typeof data.loser === "string" ? data.loser : undefined;
  if (!winner || !loser) return null;
  return {
    title: `${winner} — ${loser} rivalry heats up`,
    summary: `The ${winner}–${loser} rivalry intensifies.`,
  };
}

function presentTrainingUpdate(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const shikona =
    (typeof data.shikona === "string" ? data.shikona : undefined) ?? shikonaOf(world, data.rikishiId);
  if (!shikona) return null;
  const status = typeof data.status === "string" ? data.status : "";
  const incident = typeof data.incident === "string" ? humanizeKey(data.incident) : undefined;
  const score = typeof data.score === "number" ? data.score : undefined;
  if (status === "debuff") {
    const what = incident ?? "a training setback";
    return {
      title: `${shikona} — training setback`,
      summary: `${shikona} suffers ${what}${score !== undefined && score < 0 ? ` (${score} power)` : ""}.`,
    };
  }
  // Milestone shape: status carries the training focus, score the power level
  // crossed. Archetype-evolution events carry producer title/summary and
  // never reach this policy.
  const focus = status ? humanizeKey(status) : undefined;
  return {
    title: `${shikona} — training milestone`,
    summary: `${shikona}'s${focus ? ` ${focus}` : ""} training pays off — power reaches ${score ?? "a new level"}.`,
  };
}

function presentKeshoCreated(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const shikona =
    (typeof data.shikona === "string" ? data.shikona : undefined) ?? shikonaOf(world, data.rikishiId);
  if (!shikona) return null;
  const tier = typeof data.tier === "string" ? data.tier : undefined;
  return {
    title: `${shikona} — kesho-mawashi`,
    summary: `${shikona} receives ${tier ? `a ${tier}-tier` : "their"} kesho-mawashi.`,
  };
}

function presentSparringRivalrySeeded(data: NarrativeContext): EventPresentation | null {
  const shikona = typeof data.shikona === "string" ? data.shikona : undefined;
  const rival = typeof data.rival === "string" ? data.rival : undefined;
  if (!shikona || !rival) return null;
  const tone = typeof data.tone === "string" ? humanizeKey(data.tone) : undefined;
  return {
    title: `${shikona} — ${rival} sparring rivalry`,
    summary: `A${tone ? ` ${tone}` : ""} sparring rivalry kindles between ${shikona} and ${rival}.`,
  };
}

function presentRecordBroken(data: NarrativeContext): EventPresentation | null {
  const incident = typeof data.incident === "string" ? data.incident : undefined;
  const shikona =
    (typeof data.shikona === "string" ? data.shikona : undefined) ??
    (typeof data.rikishiName === "string" ? data.rikishiName : undefined);
  if (!incident && !shikona) return null;
  const wins = typeof data.wins === "number" ? data.wins : undefined;
  const previous = typeof data.previousHolder === "string" ? data.previousHolder : undefined;
  const facts = [
    wins !== undefined && `${wins} wins`,
    previous && `passing ${previous}`,
  ]
    .filter(Boolean)
    .join(", ");
  return {
    title: `${shikona ?? "Record books"} — record broken`,
    summary: incident
      ? `${incident.endsWith(".") ? incident.slice(0, -1) : incident}${facts ? ` — ${facts}` : ""}.`
      : `${shikona} enters the all-time record books${facts ? ` — ${facts}` : ""}.`,
  };
}

function presentGlobalCupStart(data: NarrativeContext): EventPresentation | null {
  const incident = typeof data.incident === "string" ? data.incident : undefined;
  return {
    title: "Worlds Exhibition begins",
    summary: incident ?? "The global exhibition cup begins.",
  };
}

function presentWorldMetaEvolution(data: NarrativeContext): EventPresentation | null {
  const status = typeof data.status === "string" ? data.status : undefined;
  const incident = typeof data.incident === "string" ? data.incident : undefined;
  if (!status && !incident) return null;
  const era = status ? humanizeKey(status) : undefined;
  return {
    title: `The meta shifts${era ? ` — ${era} era` : ""}`,
    summary: incident ?? `The world enters a ${era ?? "new"} phase.`,
  };
}

function presentOyakataMoodShift(data: NarrativeContext): EventPresentation | null {
  const mood = typeof data.newMood === "string" ? data.newMood : undefined;
  if (!mood) return null;
  return {
    title: "Oyakata mood shifts",
    summary: `The stablemaster's mood turns ${mood}.`,
  };
}

function presentRecruitDiscovered(data: NarrativeContext): EventPresentation | null {
  const status = typeof data.status === "string" ? data.status : "";
  const candidate = typeof data.candidateName === "string" ? data.candidateName : undefined;
  if (candidate) {
    return {
      title: `${candidate} — scouting lead`,
      summary: `${candidate} has been scouted as a recruitment prospect.`,
    };
  }
  if (status === "window_opened" || status === "window_closed") {
    const open = status === "window_opened";
    return {
      title: `Recruitment window ${open ? "opens" : "closes"}`,
      summary: `The recruitment window ${open ? "opens — new candidates can be scouted" : "closes for this intake period"}.`,
    };
  }
  return null;
}

function presentCrisisResponse(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const heyaName = heyaNameOf(world, data.heyaId);
  const crisisId = typeof data.crisisId === "string" ? humanizeKey(data.crisisId) : undefined;
  if (!heyaName && !crisisId) return null;
  return {
    title: `${heyaName ?? "Stable"} — crisis response`,
    summary: `${heyaName ?? "The stable"} responds to the ${crisisId ?? "unfolding"} crisis.`,
  };
}

function presentFacilityDegraded(world: WorldState, data: NarrativeContext): EventPresentation | null {
  const heyaName =
    heyaNameOf(world, data.heyaId) ??
    (typeof data.heyaname === "string" ? data.heyaname : undefined);
  if (!heyaName) return null;
  const reason = typeof data.reason === "string" ? humanizeKey(data.reason) : undefined;
  return {
    title: `${heyaName} — facilities degrade`,
    summary: `${heyaName}'s facilities degrade${reason ? ` — ${reason}` : ""}.`,
  };
}

function presentPreBashoJournalism(data: NarrativeContext): EventPresentation | null {
  const headlines = Array.isArray(data.headlines)
    ? data.headlines.filter((h): h is string => typeof h === "string")
    : [];
  const lead = headlines[0];
  const more =
    headlines.length > 1
      ? ` — and ${headlines.length - 1} more stor${headlines.length === 2 ? "y" : "ies"} in the pre-basho press`
      : "";
  return {
    title: "The press preview the basho",
    summary: lead ? `${lead}${more}.` : "The pre-basho press roundup is in.",
  };
}

function presentGlobalCupFinale(data: NarrativeContext): EventPresentation | null {
  const winner = typeof data.winnerName === "string" ? data.winnerName : undefined;
  const incident = typeof data.incident === "string" ? data.incident : undefined;
  if (!winner && !incident) return null;
  return {
    title: `${winner ?? "A champion"} — Global Champion`,
    summary: incident ?? `${winner ?? "The winner"} is crowned Global Champion.`,
  };
}

/**
 * Derive factual, entity-aware presentation for an impact-queued event.
 * Returns null when no specific mapping exists — the resolver then falls
 * back to its entity-aware generic, never the bare humanized type when
 * entities can be resolved.
 */
export function presentEvent(
  world: WorldState,
  type: string,
  data: NarrativeContext
): EventPresentation | null {
  switch (type) {
    case "LIFECYCLE_EVENT":
      return presentLifecycle(world, data);
    case "AWARD_CONFERRED":
      return presentAward(world, data);
    case "STRATEGY_SHIFT":
      return presentStrategyShift(world, data);
    case "BOUT_RESOLVED":
      return presentBoutResolved(data);
    case "GOVERNANCE_RULING":
      return presentGovernanceRuling(world, data);
    case "MEDIA_RESPONSE":
      return presentMediaResponse(world, data);
    case "BASHO_STATUS":
      return presentBashoStatus(world, data);
    case "MEDICAL_REPORT":
      return presentMedicalReport(world, data);
    case "WELFARE_COMPLIANCE":
      return presentWelfareCompliance(data);
    case "NPC_MANAGER_DECISION":
      return presentNpcManagerDecision(world, data);
    case "DEGEIKO_SCHEDULED":
      return presentDegeikoScheduled(data);
    case "DEGEIKO_COMPLETED":
      return presentDegeikoCompleted(data);
    case "POLITICAL_FAVOR_REDEEMED":
      return presentPoliticalFavorRedeemed(world, data);
    case "SANSHO_CONDITIONAL":
      return presentSanshoConditional(data);
    case "RETIREMENT_ANNOUNCED":
      return presentRetirementAnnounced(world, data);
    case "MANAGEMENT_DECISION":
      return presentManagementDecision(world, data);
    case "FACILITY_UPGRADED":
      return presentFacilityUpgraded(world, data);
    case "RIVALRY_HEAT_SPIKE":
      return presentRivalryHeatSpike(data);
    case "TRAINING_UPDATE":
      return presentTrainingUpdate(world, data);
    case "KESHO_CREATED":
      return presentKeshoCreated(world, data);
    case "SPARRING_RIVALRY_SEEDED":
      return presentSparringRivalrySeeded(data);
    case "RECORD_BROKEN":
      return presentRecordBroken(data);
    case "GLOBAL_CUP_START":
      return presentGlobalCupStart(data);
    case "WORLD_META_EVOLUTION":
      return presentWorldMetaEvolution(data);
    case "OYAKATA_MOOD_SHIFT":
      return presentOyakataMoodShift(data);
    case "RECRUIT_DISCOVERED":
      return presentRecruitDiscovered(data);
    case "CRISIS_RESPONSE":
      return presentCrisisResponse(world, data);
    case "FACILITY_DEGRADED":
      return presentFacilityDegraded(world, data);
    case "PRE_BASHO_JOURNALISM":
      return presentPreBashoJournalism(data);
    case "GLOBAL_CUP_FINALE":
      return presentGlobalCupFinale(data);
    case "FINANCIAL_ALERT":
      return presentFinancialAlert(world, data);
    case "PHASE_TRANSITION":
      return presentPhaseTransition(data);
    default:
      return null;
  }
}

/** Acute injury statuses whose importance scales with threaded severity. */
const ACUTE_INJURY_STATUSES = new Set(["injury", "injury_bout", "injury_aggravated"]);

/**
 * Normalize event severity for importance scaling. Only the acute vocabulary
 * counts — "none" (injury-domain for no acute injury), missing, and unknown
 * values yield no usable severity and must never inflate importance.
 */
function acuteSeverity(data: NarrativeContext): "minor" | "moderate" | "serious" | "critical" | undefined {
  const sev = data.severity;
  if (sev === "minor" || sev === "moderate" || sev === "serious" || sev === "critical") return sev;
  return undefined;
}

/**
 * Default importance when the producer did not specify one.
 *
 * Calibration: rare career/world events are notable for everyone; routine
 * stable-management noise is notable only for the player's heya; request
 * outcomes are notable regardless (rikishi agency is a core system the
 * player should observe); everything else — and every unknown type —
 * falls back to minor. Producers can always opt in explicitly.
 *
 * Acute injuries scale with threaded severity: serious/critical are major
 * for everyone (a rival's wrecked knee is strategically relevant intelligence),
 * moderate is notable for everyone, while minor — and events carrying no
 * usable severity — stay ownership-scoped so the feed does not fill with
 * every NPC strain.
 */
export function defaultImportanceFor(
  world: WorldState,
  type: string,
  data: NarrativeContext
): EventImportance {
  const heyaId = typeof data.heyaId === "string" ? data.heyaId : undefined;
  const isPlayer = heyaId !== undefined && heyaId === world.playerHeyaId;
  const status = typeof data.status === "string" ? data.status : "";

  switch (type) {
    case "LIFECYCLE_EVENT": {
      if (status === "request_granted" || status === "request_denied") return "notable";
      if (CAREER_SIGNIFICANT.has(status)) return "notable";
      if (ACUTE_INJURY_STATUSES.has(status)) {
        const severity = acuteSeverity(data);
        if (severity === "serious" || severity === "critical") return "major";
        if (severity === "moderate") return "notable";
        return isPlayer ? "notable" : "minor";
      }
      if (ROUTINE.has(status)) return isPlayer ? "notable" : "minor";
      return isPlayer ? "notable" : "minor";
    }
    case "AWARD_CONFERRED": {
      if (status === "special_prize") return "notable";
      return isPlayer ? "notable" : "minor";
    }
    case "STRATEGY_SHIFT":
      return isPlayer ? "notable" : "minor";
    case "BOUT_RESOLVED":
      // Bout producers set importance explicitly from match intensity; the
      // default only backstops producer paths that omit it.
      return isPlayer ? "notable" : "minor";
    case "RETIREMENT_ANNOUNCED":
      return "notable";
    case "DEGEIKO_SCHEDULED":
    case "DEGEIKO_COMPLETED":
      return isPlayer ? "notable" : "minor";
    case "POLITICAL_FAVOR_REDEEMED":
      return isPlayer ? "notable" : "minor";
    case "BASHO_STATUS": {
      // Day-advance telemetry is plumbing, not news; call-ups are real movement.
      const s = typeof data.status === "string" ? data.status : "";
      if (s === "day_advanced") return "minor";
      return isPlayer ? "notable" : "minor";
    }
    case "WELFARE_COMPLIANCE":
      return isPlayer ? "notable" : "minor";
    case "MEDICAL_REPORT":
      return isPlayer ? "notable" : "minor";
    case "FACILITY_UPGRADED":
      return isPlayer ? "notable" : "minor";
    case "SANSHO_CONDITIONAL":
      return "notable";
    case "RIVALRY_HEAT_SPIKE":
      return "notable";
    default:
      return "minor";
  }
}
