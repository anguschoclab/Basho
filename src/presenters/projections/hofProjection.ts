/**
 * hofProjection.ts
 *
 * Hall of Fame related projection functions.
 * Extracted from uiDigest.ts to separate concerns.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { getHallOfFame } from "@/engine/history/hallOfFame";
import type { HoFInductee } from "@/engine/history/hallOfFame";
import type { UIRikishi } from "@/presenters/rikishi/types";
import { projectRikishi } from "@/presenters/rikishi/index";

export interface UIHofInductee extends HoFInductee {
  rikishi: UIRikishi | null;
  heyaName: string;
  /** Present when the stable resolves in-world — drives the StableName link. */
  heyaId?: string;
  greatestFights: Array<{
    bashoName: string;
    kimarite: string;
    opponentName: string;
    /** Present when the opponent resolves in-world (active or historical). */
    opponentId?: string;
    isWin: boolean;
  }>;
  yushoList: Array<{
    year: number;
    bashoName: string;
  }>;
}

/**
 * Project Hall of Fame data for the HOF Page.
 */
export function projectHOFUIDigest(world: WorldState): { inductees: UIHofInductee[] } {
  // Read the canonical world.hallOfFame field through the accessor.
  const rawHof = world.history.hallOfFame ?? getHallOfFame(world);

  const inductees = rawHof.inductees.map((ind: HoFInductee) => {
    const rikishi = world.rikishi.get(ind.rikishiId);
    const heya = rikishi ? world.heyas.get(rikishi.heyaId) : null;

    // Greatest fights projection — single-pass build of last 5 wins
    const greatestFights: UIHofInductee["greatestFights"] = [];
    const history = (rikishi as Rikishi)?.history;
    if (history) {
      for (let i = history.length - 1; i >= 0 && greatestFights.length < 5; i--) {
        const m = history[i];
        if (m.win) {
          const opp = world.rikishi.get(m.opponentId) ?? world.historicalRikishi?.get(m.opponentId);
          greatestFights.push({
            bashoName: m.bashoId ?? "",
            kimarite: m.kimarite,
            opponentName: opp?.shikona ?? "—",
            opponentId: opp?.id,
            isWin: m.win,
          });
        }
      }
      greatestFights.reverse();
    }

    // Yusho list projection — single-pass collect over the persistent
    // history index (D27-R3: complete for every published basho, unlike the
    // windowed ledger); sorted chronologically as the ledger scan was.
    const yushoList: Array<{ year: number; bashoName: string }> = [];
    const summaries = Object.values(world.history.historyIndex?.basho ?? {}).sort(
      (a, b) => a.year - b.year || a.bashoNumber - b.bashoNumber
    );
    for (const br of summaries) {
      if (br.yusho === ind.rikishiId) {
        yushoList.push({ year: br.year, bashoName: br.bashoName });
      }
    }

    return {
      ...ind,
      rikishi: rikishi ? projectRikishi(rikishi, world) : null,
      heyaName: heya?.name ?? "Independent",
      heyaId: heya?.id,
      greatestFights,
      yushoList,
    };
  });

  return { inductees };
}
