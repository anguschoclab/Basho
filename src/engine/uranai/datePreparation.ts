import {
  compareCivilDates,
  diffDaysCivil,
  formatCivilDate,
  getBirthdayObservance,
  isBirthdayObservedOn,
  type CivilDate,
} from "@/engine/calendar/civilDate";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { mergeImpacts } from "@/engine/core/impactMerge";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import { executeScheduledCulturalActions } from "@/engine/uranai/culturalActions";
import { calculateYakudoshi } from "@/engine/uranai/calculations";
import type { CulturalActionReceipt } from "@/engine/types/uranai";

interface ObservanceSubject {
  personId: string;
  role: "rikishi" | "oyakata" | "staff";
  /** Entity lookup id for emission-time revalidation (rikishi/staff/oyakata id). */
  entityId: string;
  rikishiId?: string;
  birthDate: CivilDate;
  sex?: "male" | "female" | "unspecified";
}

interface ObservanceSubjectCacheEntry {
  rikishiIds: unknown;
  staffIds: unknown;
  oyakataId: unknown;
  personIdentities: WorldState["personIdentities"];
  subjects: ObservanceSubject[];
  /** Birthday lookup inversion: "month-day" → celebrants, in subject (personId-sorted)
   * order. Buckets inherit ordering because they are built from the sorted subject
   * list. Feb-29 birthdays stay bucketed at "2-29"; the Feb-28 observance fallback
   * in non-leap years is handled at lookup time. */
  birthdayIndex: Map<string, ObservanceSubject[]>;
}

// Keyed by heyaId string — NOT the heya object: entity objects recreate on any
// update, which would orphan WeakMap entries daily and defeat the cache before
// validation even runs. Bounded (fixed heya count).
const observanceSubjectCache = new Map<string, ObservanceSubjectCacheEntry>();

function heyaObservanceSubjects(world: WorldState, heyaId: string): ObservanceSubject[] {
  const heya = world.heyas.get(heyaId);
  if (!heya) return [];
  const cached = observanceSubjectCache.get(heyaId);
  if (
    cached &&
    cached.rikishiIds === heya.rikishiIds &&
    cached.staffIds === heya.staffIds &&
    cached.oyakataId === heya.oyakataId &&
    cached.personIdentities === world.personIdentities
  ) {
    return cached.subjects;
  }
  const subjects: ObservanceSubject[] = [];
  const seen = new Set<string>();
  // Composition-only derivation: personId/birthDate/sex are immutable, so the
  // cache survives entity updates. Retirement, entity removal, and displayName
  // are revalidated per emission (celebrants/day ≈ a handful; the Jan-1
  // yakudoshi scan is once per year) — outputs stay byte-identical.
  const push = (
    role: ObservanceSubject["role"],
    entity: { id: string; personId?: string } | undefined,
    rikishiId?: string
  ) => {
    if (!entity?.personId || seen.has(entity.personId)) return;
    const person = world.personIdentities?.get(entity.personId);
    if (!person) return;
    seen.add(entity.personId);
    subjects.push({
      personId: entity.personId,
      role,
      entityId: entity.id,
      rikishiId,
      birthDate: person.birthDate,
      sex: person.sex,
    });
  };
  for (const rikishiId of [...(heya.rikishiIds ?? [])].sort()) {
    push("rikishi", world.rikishi.get(rikishiId), rikishiId);
  }
  if (heya.oyakataId) push("oyakata", world.oyakata.get(heya.oyakataId));
  for (const staffId of [...(heya.staffIds ?? [])].sort()) push("staff", world.staff.get(staffId));
  const sorted = subjects.sort((a, b) => a.personId.localeCompare(b.personId));
  const birthdayIndex = new Map<string, ObservanceSubject[]>();
  for (const subject of sorted) {
    const key = `${subject.birthDate.month}-${subject.birthDate.day}`;
    const bucket = birthdayIndex.get(key);
    if (bucket) bucket.push(subject);
    else birthdayIndex.set(key, [subject]);
  }
  observanceSubjectCache.set(heyaId, {
    rikishiIds: heya.rikishiIds,
    staffIds: heya.staffIds,
    oyakataId: heya.oyakataId,
    personIdentities: world.personIdentities,
    subjects: sorted,
    birthdayIndex,
  });
  return sorted;
}

/** Cached birthday index for a heya — shares the subject cache entry so it is
 * invalidated by exactly the same container-reference changes. */
function heyaBirthdayIndex(world: WorldState, heyaId: string): Map<string, ObservanceSubject[]> {
  heyaObservanceSubjects(world, heyaId); // populate/refresh the shared cache entry
  return observanceSubjectCache.get(heyaId)?.birthdayIndex ?? new Map();
}

function isLeapYearCivil(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Celebrants observing a birthday on this date, in deterministic personId
 * order. Inverts the scan: instead of checking every subject's birthdate
 * against the date, look the date up directly. Feb-29 birthdays observe on
 * Feb-28 in non-leap years (mirrors getBirthdayObservance). */
function birthdayCelebrantsOn(
  world: WorldState,
  heyaId: string,
  date: CivilDate
): ObservanceSubject[] {
  const index = heyaBirthdayIndex(world, heyaId);
  const celebrants = [...(index.get(`${date.month}-${date.day}`) ?? [])];
  if (date.month === 2 && date.day === 28 && !isLeapYearCivil(date.year)) {
    celebrants.push(...(index.get("2-29") ?? []));
    celebrants.sort((a, b) => a.personId.localeCompare(b.personId));
  }
  return celebrants;
}

/** Emission-time revalidation: resolves the live displayName and confirms the
 * subject is still observable (entity present; rikishi not retired). Returns
 * null when the emission must be skipped — exactly the set the original
 * build-time filtering excluded, so outputs are byte-identical. */
function emissionSubject(
  world: WorldState,
  subject: ObservanceSubject
): { displayName: string } | null {
  let entity:
    { personId?: string; name?: string; shikona?: string; isRetired?: boolean } | undefined;
  if (subject.role === "rikishi") entity = world.rikishi.get(subject.entityId);
  else if (subject.role === "staff") entity = world.staff.get(subject.entityId);
  else entity = world.oyakata.get(subject.entityId);
  if (!entity?.personId) return null;
  if (subject.role === "rikishi" && entity.isRetired) return null;
  const person = world.personIdentities?.get(subject.personId);
  return { displayName: entity.shikona ?? entity.name ?? person?.displayName ?? subject.personId };
}

function observanceReceipt(
  actionKey: string,
  heyaId: string,
  personId: string,
  date: CivilDate,
  kind: string
): CulturalActionReceipt {
  return { actionKey, heyaId, targetPersonId: personId, date, kind, resultBand: "completed" };
}

/** Emit birthday and New-Year yakudoshi observances once per heya/person/year.
 * These are observance records, not paid rituals: they make the calendar
 * visible without silently spending stable money. Receipts are universal —
 * every stable observes its own people — but news events are emitted only
 * for the player heya. Stable-internal observances are not public news, no
 * system consumes the events, and emitting hundreds of them (the whole world
 * shares a Jan-1 yakudoshi spike) would flush the capped event log and bury
 * the feed. */
function applyAnnualCulturalObservances(
  world: WorldState,
  working: WorldState,
  date: CivilDate,
  impacts: StateImpact[]
): WorldState {
  let current = working;
  for (const heyaId of Object.keys(world.narrative.culture?.heyas ?? {}).sort()) {
    const subjects = heyaObservanceSubjects(world, heyaId);
    if (subjects.length === 0) continue;
    const isPlayerHeya = heyaId === world.playerHeyaId;
    const existing = current.narrative.culture?.heyas?.[heyaId]?.receipts ?? {};
    const receipts: Record<string, CulturalActionReceipt> = {};
    const events: Array<{
      key: string;
      subject: ObservanceSubject;
      title: string;
      summary: string;
      kind: string;
      importance: "minor" | "notable";
    }> = [];
    // Birthday lookup inversion: on ordinary days iterate only the indexed
    // celebrants — exactly the subjects the full scan would have emitted for,
    // in the same personId order, so output is byte-identical at zero scan
    // cost for the ~362 non-event days per heya-year. New-Year's Day keeps the
    // original full-cohort single pass verbatim because yakudoshi interleaves
    // with birthday emission in iteration order.
    const isNewYearsDay = date.month === 1 && date.day === 1;
    const iterationOrder = isNewYearsDay ? subjects : birthdayCelebrantsOn(world, heyaId, date);
    for (const subject of iterationOrder) {
      if (isBirthdayObservedOn(subject.birthDate, date)) {
        const key = `auto:birthday:${subject.personId}:${date.year}`;
        if (!existing[key]) {
          const live = emissionSubject(world, subject);
          if (!live) continue;
          receipts[key] = observanceReceipt(key, heyaId, subject.personId, date, "birthday");
          if (isPlayerHeya) {
            events.push({
              key,
              subject,
              kind: "birthday",
              importance: "minor",
              title: `${live.displayName} observes a birthday`,
              summary: `${live.displayName}'s birthday falls on ${formatCivilDate(date)}. The stable marks it as a cultural observance, not a competitive omen.`,
            });
          }
        }
      }
      if (date.month === 1 && date.day === 1) {
        const yakudoshi = calculateYakudoshi(subject.birthDate, date.year, subject.sex);
        if (yakudoshi.phase !== "none") {
          const key = `auto:yakudoshi:${subject.personId}:${date.year}`;
          if (!existing[key]) {
            const live = emissionSubject(world, subject);
            if (!live) continue;
            receipts[key] = observanceReceipt(
              key,
              heyaId,
              subject.personId,
              date,
              "yakudoshi_preparation"
            );
            if (isPlayerHeya) {
              events.push({
                key,
                subject,
                kind: "yakudoshi_preparation",
                importance: "notable",
                title: `${live.displayName} enters a yakudoshi year`,
                summary: `${live.displayName} is in a ${yakudoshi.phase} calamity year at counted age ${yakudoshi.countedAge}. New-Year preparation is advisory folklore; purification may be scheduled through Fortune & Tradition.`,
              });
            }
          }
        }
      }
    }
    if (Object.keys(receipts).length === 0) continue;
    const builder = createImpactBuilder("cultureDate.annualObservances").patchHeyaCulture(heyaId, {
      receipts,
    });
    for (const event of events) {
      builder.logEvent(
        "CULTURAL_ACTION",
        "culture",
        {
          heyaId,
          personId: event.subject.personId,
          observance: event.kind,
          actionKey: event.key,
          date: formatCivilDate(date),
          title: event.title,
          summary: event.summary,
        },
        { importance: event.importance, heyaId, rikishiId: event.subject.rikishiId }
      );
    }
    const impact = builder.build();
    impacts.push(impact);
    current = resolveImpacts(current, [impact]);
  }
  return current;
}

function nextBirthdayDelta(birthDate: CivilDate, date: CivilDate): number {
  const thisYear = getBirthdayObservance(birthDate, date.year);
  const delta = diffDaysCivil(date, thisYear);
  if (delta >= 0) return delta;
  return diffDaysCivil(date, getBirthdayObservance(birthDate, date.year + 1));
}

/** Chronological cultural maintenance for one entered civil date. */
export function prepareCultureForDate(world: WorldState, date: CivilDate): StateImpact {
  const impacts: StateImpact[] = [];
  const scheduled = executeScheduledCulturalActions(world, date);
  impacts.push(...scheduled.impacts);

  const working = resolveImpacts(world, impacts);
  for (const heyaId of Object.keys(working.narrative.culture?.heyas ?? {}).sort()) {
    const active = working.narrative.culture?.heyas?.[heyaId]?.activeEffects ?? {};
    const removals: typeof active = {};
    let changed = false;
    for (const [personId, effect] of Object.entries(active)) {
      if (compareCivilDates(date, effect.expiresOn) > 0) {
        removals[personId] = undefined as never;
        changed = true;
      }
    }
    if (changed) {
      const impact = createImpactBuilder("cultureDate.expiry")
        .patchHeyaCulture(heyaId, {
          activeEffects: removals,
        })
        .build();
      impacts.push(impact);
    }
  }
  // Observances push into the impacts channel; the returned world threading
  // is irrelevant here because only mergeImpacts(impacts) is consumed.
  applyAnnualCulturalObservances(world, working, date, impacts);
  return mergeImpacts(impacts);
}

/** Days until the next due scheduled action, active-effect expiry, birthday,
 * or New-Year yakudoshi breakpoint; 0 when today is a breakpoint. */
export function daysUntilNextCultureBreakpoint(world: WorldState, date: CivilDate): number {
  let best = Number.POSITIVE_INFINITY;
  for (const culture of Object.values(world.narrative.culture?.heyas ?? {})) {
    for (const action of Object.values(culture.scheduledActions ?? {})) {
      if (action.status !== "scheduled") continue;
      const delta = diffDaysCivil(date, action.date);
      if (delta >= 0) best = Math.min(best, delta);
    }
    for (const effect of Object.values(culture.activeEffects ?? {})) {
      const delta = diffDaysCivil(date, effect.expiresOn);
      if (delta >= 0) best = Math.min(best, delta);
    }
  }
  for (const heyaId of Object.keys(world.narrative.culture?.heyas ?? {}).sort()) {
    for (const subject of heyaObservanceSubjects(world, heyaId)) {
      best = Math.min(best, nextBirthdayDelta(subject.birthDate, date));
    }
  }
  const newYearDelta =
    date.month === 1 && date.day === 1
      ? 0
      : diffDaysCivil(date, {
          year: date.year + (date.month > 1 || date.day > 1 ? 1 : 0),
          month: 1,
          day: 1,
        });
  best = Math.min(best, newYearDelta);
  return Number.isFinite(best) ? best : Number.MAX_SAFE_INTEGER;
}
