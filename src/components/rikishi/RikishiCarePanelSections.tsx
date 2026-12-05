/**
 * RikishiCarePanelSections — injury card detail + injury history list.
 * Split from RikishiCarePanel (function-length budget).
 */
import { useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import type { Rikishi } from "@/engine/types/rikishi";
import type { EngineEvent } from "@/engine/types/events";
import type { DietRegimen } from "@/engine/types/economy";
import { CULTURAL_ACTION_COSTS, PHYSIO_SESSION_COST } from "@/presenters/constants";
import { BODY_AREA_LABELS, INJURY_TYPE_LABELS, formatCivilDate } from "@/presenters/format";
import { findNextRokuyoDate, getWorldCivilDate } from "@/presenters/reads";
import type { EngineCommand } from "@/presenters/types";
import type { WorldState } from "@/presenters/uiDigest";

const DIETS: DietRegimen[] = ["austerity", "maintenance", "heavy_bulk", "premium"];
const EFFORTS = ["light", "standard", "hard"] as const;

/** Named injury card — type, severity, body part, est. days out. */
export function InjuryCard({
  status,
  weeksRemaining,
}: {
  status: NonNullable<Rikishi["injuryStatus"]>;
  weeksRemaining: number;
}) {
  return (
    <div className="rounded border border-[hsl(var(--border))] bg-destructive/5 p-3 space-y-1 text-xs">
      <div className="font-medium">
        {status.type ? (INJURY_TYPE_LABELS[status.type] ?? status.type) : "Injury"}
        {status.severity && status.severity !== "none" ? (
          <span className="ml-2 text-[hsl(var(--muted-foreground))] capitalize">
            {status.severity}
          </span>
        ) : null}
      </div>
      <div className="text-[hsl(var(--muted-foreground))]">
        {status.location ? `${BODY_AREA_LABELS[status.location] ?? status.location} · ` : ""}~
        {Math.max(0, weeksRemaining * 7)} days out
      </div>
    </div>
  );
}

/** Injury history — engine events of category "injury" for this rikishi. */
export function InjuryHistory({ events }: { events: EngineEvent[] }) {
  return (
    <div className="space-y-0.5">
      <div className="text-[hsl(var(--muted-foreground))] text-xs">Injury History</div>
      {events.map((e) => (
        <div key={e.id} className="text-xs text-[hsl(var(--muted-foreground))]">
          Y{e.year} · W{e.week} — {e.title}
        </div>
      ))}
    </div>
  );
}

type UranaiTraditionCommand = Extract<EngineCommand, { type: "CONSULT_URANAI" }>["tradition"];
type CulturalRitualCommand = Extract<EngineCommand, { type: "PERFORM_RITUAL" }>["ritual"];

const TRADITIONS: Array<[UranaiTraditionCommand, string]> = [
  ["western", "Western horoscope"],
  ["rokuyo", "Rokuyō day"],
  ["omikuji", "Omikuji"],
  ["eto", "Eto zodiac"],
  ["nineStarKi", "Nine Star Ki"],
  ["fourPillars", "Four Pillars"],
  ["sukuyo", "Sukuyō mansion"],
  ["yakudoshi", "Yakudoshi"],
  ["bloodType", "Blood-type folklore"],
];
const RITUALS: Array<[CulturalRitualCommand, string]> = [
  ["omikuji", "Omikuji draw"],
  ["kito", "Kitō prayer"],
  ["oharai", "Oharai purification"],
  ["yakubarai", "Yakubarai purification"],
  ["ema", "Ema vow plaque"],
  ["omamori", "Omamori charm"],
  ["hamaya", "Hamaya arrow"],
  ["goma", "Goma fire ritual"],
  ["ofuda", "Ofuda talisman"],
];

/** Paid player-facing uranai actions. These are optional cultural reassurance
 * actions — never medical, eligibility, or talent overrides. */
export function CulturalCareControls({
  rikishi,
  heyaId,
  funds,
  world,
  sendCommand,
}: {
  rikishi: Rikishi;
  heyaId: string;
  funds: number;
  world?: WorldState;
  sendCommand: (cmd: EngineCommand) => boolean;
}) {
  const [tradition, setTradition] = useState<UranaiTraditionCommand>("western");
  const [ritual, setRitual] = useState<CulturalRitualCommand>("omikuji");
  const personId = rikishi.personId;
  const today = world ? getWorldCivilDate(world) : undefined;
  const nextTaian = today ? findNextRokuyoDate(today, "taian") : undefined;
  const consultCost = CULTURAL_ACTION_COSTS.consultation;
  const ritualCost = CULTURAL_ACTION_COSTS.ritual;
  const selectClass = "bg-transparent border border-[hsl(var(--border))] rounded px-2 py-1";
  const buttonClass =
    "text-xs font-medium px-3 py-1.5 rounded border border-[hsl(var(--border))] disabled:opacity-40";

  if (!personId) {
    return (
      <div className="text-xs text-[hsl(var(--muted-foreground))]">
        Cultural profile unavailable for this person.
      </div>
    );
  }

  const run = (cmd: EngineCommand, success: string) => {
    if (sendCommand(cmd)) toast.success(success);
    else toast.error("Cultural action was rejected — check funds, cooldown, and budget policy.");
  };

  return (
    <div className="rounded border border-[hsl(var(--border))] bg-muted/10 p-3 space-y-2 text-xs">
      <div className="font-medium uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
        Uranai & Observances
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={tradition}
          onChange={(e) => setTradition(e.target.value as UranaiTraditionCommand)}
          className={selectClass}
        >
          {TRADITIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={funds < consultCost}
          onClick={() =>
            run(
              { type: "CONSULT_URANAI", heyaId, targetPersonId: personId, tradition },
              `Consultation arranged for ${rikishi.shikona}`
            )
          }
          className={buttonClass}
        >
          Consult · ¥{consultCost.toLocaleString("en-US")}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={ritual}
          onChange={(e) => setRitual(e.target.value as CulturalRitualCommand)}
          className={selectClass}
        >
          {RITUALS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={funds < ritualCost}
          onClick={() =>
            run(
              { type: "PERFORM_RITUAL", heyaId, targetPersonId: personId, ritual },
              `Ritual performed for ${rikishi.shikona}`
            )
          }
          className={buttonClass}
        >
          Perform · ¥{ritualCost.toLocaleString("en-US")}
        </button>
        {nextTaian && (
          <button
            type="button"
            disabled={funds < ritualCost}
            onClick={() =>
              run(
                {
                  type: "SCHEDULE_CULTURAL_EVENT",
                  heyaId,
                  targetPersonId: personId,
                  eventKind: "omikuji",
                  date: nextTaian,
                },
                `Omikuji scheduled for ${rikishi.shikona} on ${formatCivilDate(nextTaian)}`
              )
            }
            className={buttonClass}
            title="Schedules an omikuji observance on the next Taian in the validated rokuyō calendar. Scheduling is free; the ritual is charged on the day it executes."
          >
            Omikuji on Taian {formatCivilDate(nextTaian)} · ¥{ritualCost.toLocaleString("en-US")} on
            the day
          </button>
        )}
      </div>
    </div>
  );
}

/** Diet + effort selects and the paid physio button (P3/P6 commands). */
export function CareControls({
  rikishi,
  injured,
  physioAffordable,
  sendCommand,
}: {
  rikishi: Rikishi;
  injured: boolean;
  physioAffordable: boolean;
  sendCommand: (cmd: EngineCommand) => boolean;
}) {
  const handleDietChange = (e: ChangeEvent<HTMLSelectElement>) => {
    sendCommand({
      type: "SET_RIKISHI_DIET",
      rikishiId: rikishi.id,
      diet: (e.target.value || null) as DietRegimen | null,
    });
  };
  const handleEffortChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const accepted = sendCommand({
      type: "SET_RIKISHI_EFFORT",
      rikishiId: rikishi.id,
      effort: e.target.value as (typeof EFFORTS)[number],
    });
    if (accepted) toast.success(`${rikishi.shikona}: effort → ${e.target.value}`);
  };
  const handlePhysioClick = () => {
    const accepted = sendCommand({ type: "BUY_PHYSIO", rikishiId: rikishi.id });
    if (accepted) toast.success(`Physio booked for ${rikishi.shikona}`);
  };

  return (
    <div className="flex flex-wrap items-center gap-3 text-xs">
      <label className="flex items-center gap-1.5">
        <span className="text-[hsl(var(--muted-foreground))]">Diet</span>
        <select
          value={rikishi.diet ?? ""}
          onChange={handleDietChange}
          className="bg-transparent border border-[hsl(var(--border))] rounded px-2 py-1"
        >
          <option value="">Heya default</option>
          {DIETS.map((d) => (
            <option key={d} value={d}>
              {d.replace("_", " ")}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1.5">
        <span className="text-[hsl(var(--muted-foreground))]">Effort</span>
        <select
          value={rikishi.effortLevel ?? "standard"} // design-ok: absent effortLevel IS standard effort in the engine — the select reflects true engine state, not an invention
          onChange={handleEffortChange}
          className="bg-transparent border border-[hsl(var(--border))] rounded px-2 py-1"
        >
          {EFFORTS.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
      </label>
      {injured && (
        <button
          type="button"
          disabled={!physioAffordable}
          onClick={handlePhysioClick}
          className="ml-auto text-xs font-medium px-3 py-1.5 rounded border border-[hsl(var(--border))] disabled:opacity-40"
          title="Paid physiotherapy session — removes 1 week of recovery"
        >
          Physio session · ¥{PHYSIO_SESSION_COST.toLocaleString("en-US")}
        </button>
      )}
    </div>
  );
}
