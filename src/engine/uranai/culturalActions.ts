import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { CivilDate } from "@/engine/calendar/civilDate";
import {
  addDaysCivil,
  compareCivilDates,
  diffDaysCivil,
  formatCivilDate,
  isValidCivilDate,
} from "@/engine/calendar/civilDate";
import type { UranaiTradition } from "@/engine/types/person";
import type {
  CulturalEventKind,
  CulturalPayment,
  CulturalRitualKind,
  CulturalScheduledAction,
} from "@/engine/types/uranai";
import type { WorldState } from "@/engine/types/world";
import { composeCulturalEffects } from "@/engine/uranai/effectComposer";
import { buildCulturalReading } from "@/engine/uranai/readings";

export interface CulturalActionRequest {
  kind: "consultation" | "ritual" | "scheduled_event";
  tradition?: UranaiTradition;
  ritual?: CulturalRitualKind;
  eventKind?: CulturalEventKind;
  actorHeyaId: string;
  targetPersonId: string;
  date: CivilDate;
  actor?: "player" | "npc";
  requestId?: string;
}

export interface CulturalActionQuote {
  ok: boolean;
  reasons: string[];
  costYen: number;
  cooldownDays: number;
  actionKey: string;
  cooldownKey: string;
  paymentId: string;
}

export interface CulturalActionCommitResult {
  status: "applied" | "rejected";
  reason?: string;
  actionKey?: string;
}

export const CULTURAL_ACTION_COSTS = {
  consultation: 30_000,
  ritual: 150_000,
  scheduled_event: 20_000,
} as const;
const COSTS = CULTURAL_ACTION_COSTS;
const COOLDOWNS = { consultation: 28, ritual: 90, scheduled_event: 7 } as const;

function specificity(request: CulturalActionRequest): string {
  return request.tradition ?? request.ritual ?? request.eventKind ?? "none";
}

export function validateCulturalAction(request: CulturalActionRequest): {
  ok: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (!request.actorHeyaId) reasons.push("missing-actor-heya");
  if (!request.targetPersonId) reasons.push("missing-target-person");
  if (!isValidCivilDate(request.date)) reasons.push("invalid-date");
  if (request.kind === "consultation" && !request.tradition) reasons.push("missing-tradition");
  if (request.kind === "ritual" && !request.ritual) reasons.push("missing-ritual");
  if (request.kind === "scheduled_event" && !request.eventKind) reasons.push("missing-event-kind");
  return { ok: reasons.length === 0, reasons };
}

export function quoteCulturalAction(request: CulturalActionRequest): CulturalActionQuote {
  const validation = validateCulturalAction(request);
  const base = `${request.kind}:${request.actorHeyaId}:${request.targetPersonId}:${specificity(request)}`;
  const actionKey = `${base}:${formatCivilDate(request.date)}`;
  return {
    ok: validation.ok,
    reasons: validation.reasons,
    costYen: COSTS[request.kind],
    cooldownDays: COOLDOWNS[request.kind],
    actionKey,
    cooldownKey: base,
    paymentId: `pay:${actionKey}`,
  };
}

function actualSpendInWindow(world: WorldState, heyaId: string, date: CivilDate): number {
  return Object.values(world.narrative.culture?.heyas?.[heyaId]?.payments ?? {}).reduce(
    (sum, payment) => {
      const age = diffDaysCivil(payment.date, date);
      return age >= 0 && age < 7 ? sum + payment.amountYen : sum;
    },
    0
  );
}

function rejection(reason: string, quote: CulturalActionQuote) {
  return {
    result: { status: "rejected" as const, reason, actionKey: quote.actionKey },
    impact: createImpactBuilder("culturalAction.rejected").build(),
  };
}

function validateLiveRequest(
  world: WorldState,
  request: CulturalActionRequest,
  quote: CulturalActionQuote
): string | undefined {
  if (!quote.ok) return quote.reasons.join(",");
  if (!world.heyas.get(request.actorHeyaId)) return "heya not found";
  if (!world.personIdentities?.has(request.targetPersonId)) return "target person not found";
  if (world.closedHeyas?.has(request.actorHeyaId)) return "heya is inactive";
  const culture = world.narrative.culture?.heyas?.[request.actorHeyaId];
  if (culture?.receipts?.[quote.actionKey])
    return "duplicate cultural action already recorded for this person/date period";
  const availableOn = culture?.cooldowns?.[quote.cooldownKey];
  if (availableOn && compareCivilDates(request.date, availableOn) < 0) return "cooldown active";
  return undefined;
}

/** Validate, quote, charge, and record a cultural action in one atomic impact. */
export function commitCulturalAction(
  world: WorldState,
  request: CulturalActionRequest
): { result: CulturalActionCommitResult; impact: StateImpact } {
  const quote = quoteCulturalAction(request);
  const invalid = validateLiveRequest(world, request, quote);
  if (invalid) return rejection(invalid, quote);
  const builder = createImpactBuilder("culturalAction");
  const now = request.date;

  if (request.kind === "scheduled_event") {
    const scheduled: CulturalScheduledAction = {
      id: `sched:${quote.actionKey}`,
      heyaId: request.actorHeyaId,
      targetPersonId: request.targetPersonId,
      eventKind: request.eventKind ?? "omikuji",
      date: request.date,
      actionKey: quote.actionKey,
      costYen: quote.costYen,
      status: "scheduled",
    };
    builder.patchHeyaCulture(request.actorHeyaId, {
      scheduledActions: { [scheduled.id]: scheduled },
      receipts: {
        [quote.actionKey]: {
          actionKey: quote.actionKey,
          heyaId: request.actorHeyaId,
          targetPersonId: request.targetPersonId,
          date: now,
          kind: request.kind,
          resultBand: "accepted",
        },
      },
    });
    return { result: { status: "applied", actionKey: quote.actionKey }, impact: builder.build() };
  }

  const heya = world.heyas.get(request.actorHeyaId);
  if (!heya) return rejection("heya not found", quote);
  if ((heya.funds ?? 0) < quote.costYen) return rejection("insufficient funds", quote);
  const cap = world.narrative.culture?.heyas?.[request.actorHeyaId]?.ritualPolicy?.weeklyBudgetYen;
  if (
    cap !== undefined &&
    actualSpendInWindow(world, request.actorHeyaId, now) + quote.costYen > cap
  ) {
    return rejection("cultural budget cap exceeded", quote);
  }

  const person = world.personIdentities?.get(request.targetPersonId);
  if (!person) return rejection("target person not found", quote);
  const builtReading = buildCulturalReading({ world, request, person, actionKey: quote.actionKey });
  const effects = composeCulturalEffects({
    seed: world.seed,
    personId: request.targetPersonId,
    date: now,
    person,
    inputs: builtReading.inputs,
  });
  const payment: CulturalPayment = {
    id: quote.paymentId,
    heyaId: request.actorHeyaId,
    personId: request.targetPersonId,
    amountYen: quote.costYen,
    date: now,
    actionKey: quote.actionKey,
    kind: request.kind,
  };
  builder.updateHeya(request.actorHeyaId, { funds: Math.round(heya.funds - quote.costYen) });
  builder.patchHeyaCulture(request.actorHeyaId, {
    payments: { [payment.id]: payment },
    receipts: {
      [quote.actionKey]: {
        actionKey: quote.actionKey,
        heyaId: request.actorHeyaId,
        targetPersonId: request.targetPersonId,
        date: now,
        kind: request.kind,
        tradition: request.tradition,
        resultBand: "accepted",
      },
    },
    readings: { [quote.actionKey]: builtReading.reading },
    knowledge: {
      [request.targetPersonId]: {
        ...(world.narrative.culture?.heyas?.[request.actorHeyaId]?.knowledge?.[
          request.targetPersonId
        ] ?? {}),
        bloodTypeKnown:
          (world.narrative.culture?.heyas?.[request.actorHeyaId]?.knowledge?.[
            request.targetPersonId
          ]?.bloodTypeKnown ??
            false) ||
          request.tradition === "bloodType",
        birthTimeKnown:
          (world.narrative.culture?.heyas?.[request.actorHeyaId]?.knowledge?.[
            request.targetPersonId
          ]?.birthTimeKnown ??
            false) ||
          request.tradition === "fourPillars",
        beliefBand:
          person.culturalProfile.ritualAffinity >= 75
            ? "devout"
            : person.culturalProfile.ritualAffinity >= 50
              ? "observant"
              : person.culturalProfile.ritualAffinity >= 25
                ? "casual"
                : "skeptical",
        lastConsultedOn: now,
      },
    },
    cooldowns: { [quote.cooldownKey]: addDaysCivil(now, quote.cooldownDays) },
    activeEffects: {
      [request.targetPersonId]: {
        personId: request.targetPersonId,
        date: now,
        expiresOn: addDaysCivil(now, request.kind === "ritual" ? 14 : 7),
        boutEfficiency: effects.boutEfficiency,
        trainingMultiplier: effects.trainingMultiplier,
        socialResponse: effects.socialResponse,
        sourceActionKey: quote.actionKey,
      },
    },
  });
  builder.logEvent(
    "CULTURAL_ACTION",
    "culture",
    {
      heyaId: request.actorHeyaId,
      heya: heya.name,
      action: request.kind,
      tradition: request.tradition,
      ritual: request.ritual,
      personId: request.targetPersonId,
      cost: quote.costYen,
      sentiment: builtReading.reading.sentiment,
      fortune: builtReading.reading.fortune,
      readingHeadline: builtReading.reading.headline,
      readingDetail: builtReading.reading.detail,
      title: builtReading.reading.headline,
      summary: builtReading.reading.detail,
    },
    { importance: "minor", heyaId: request.actorHeyaId }
  );
  return { result: { status: "applied", actionKey: quote.actionKey }, impact: builder.build() };
}

function executionRequest(action: CulturalScheduledAction): CulturalActionRequest {
  const ritual =
    action.eventKind === "omikuji" || action.eventKind === "taian_observance"
      ? "omikuji"
      : action.eventKind === "yakubarai" || action.eventKind === "yakudoshi_preparation"
        ? "yakubarai"
        : action.eventKind === "setsubun"
          ? "goma"
          : action.eventKind === "omisoka"
            ? "oharai"
            : action.eventKind === "shrine_anniversary" ||
                action.eventKind === "birthday" ||
                action.eventKind === "anniversary" ||
                action.eventKind === "tanabata"
              ? "ema"
              : "kito";
  return {
    kind: "ritual",
    ritual,
    eventKind: action.eventKind,
    actorHeyaId: action.heyaId,
    targetPersonId: action.targetPersonId ?? "",
    date: action.date,
  };
}

/** Execute due schedule rows using the same validators/payment path as manual rituals. */
export function executeScheduledCulturalActions(
  world: WorldState,
  date: CivilDate
): { impacts: StateImpact[]; results: CulturalActionCommitResult[] } {
  const impacts: StateImpact[] = [];
  const results: CulturalActionCommitResult[] = [];
  let working = world;
  for (const heyaId of Object.keys(world.narrative.culture?.heyas ?? {}).sort()) {
    const scheduled = Object.values(
      world.narrative.culture?.heyas?.[heyaId]?.scheduledActions ?? {}
    ).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    for (const action of scheduled) {
      if (action.status !== "scheduled" || compareCivilDates(action.date, date) !== 0) continue;
      const committed = commitCulturalAction(working, executionRequest(action));
      const completion = createImpactBuilder("culturalSchedule.completion").patchHeyaCulture(
        heyaId,
        {
          scheduledActions: {
            [action.id]: {
              ...action,
              status: committed.result.status === "applied" ? "completed" : "failed",
            },
          },
        }
      );
      impacts.push(committed.impact, completion.build());
      working = resolveImpacts(working, [committed.impact, completion.build()]);
      results.push(committed.result);
    }
  }
  return { impacts, results };
}
