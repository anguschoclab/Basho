import { describe, expect, it } from "vitest";
import type { EngineCommand } from "@/engine/worker/types";

describe("culture command contracts", () => {
  it("defines all player cultural commands in the worker union", () => {
    const commands: EngineCommand[] = [
      { type: "SET_RITUAL_POLICY", heyaId: "h", policy: { observance: "casual", weeklyBudgetYen: 1000 } },
      { type: "CONSULT_URANAI", heyaId: "h", targetPersonId: "p", tradition: "nineStarKi" },
      { type: "PERFORM_RITUAL", heyaId: "h", targetPersonId: "p", ritual: "yakubarai" },
      { type: "SCHEDULE_CULTURAL_EVENT", heyaId: "h", targetPersonId: "p", eventKind: "omikuji", date: { year: 2027, month: 1, day: 2 } },
    ];
    expect(commands.map((c) => c.type)).toEqual(["SET_RITUAL_POLICY", "CONSULT_URANAI", "PERFORM_RITUAL", "SCHEDULE_CULTURAL_EVENT"]);
  });
});
