/**
 * diagnosticsStore.ts
 * ===================
 * Bun.sql (sqlite) persistence for sim/diagnostic runs. Each harness appends
 * a run row + headline scalar metrics so drift is queryable across runs
 * (`SELECT * FROM metric_history WHERE key = 'wealthGini' ORDER BY ran_at`)
 * instead of diffing JSON artifacts by hand.
 *
 * The store is telemetry, never a hard dependency: it no-ops when the script
 * runs outside Bun (tsx/node harnesses — e.g. the orphan-gate vitest
 * subprocess) or the sqlite adapter is unavailable, and never throws upward.
 */

interface BunSql {
  (strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown[]>;
  close(): Promise<void>;
}

interface BunLike {
  SQL?: new (url: string) => BunSql;
}

export interface DiagnosticRun {
  seed: number | string;
  years: number;
  tuningMetrics: object;
  cumulativeMetrics: object;
}

const DB_URL = "sqlite://simulation-diagnostics.db";

/** Flat scalar metrics worth indexing for drift queries (kept explicit —
 * the full tuningMetrics blob lands in `metrics_json` either way). */
function headlineScalars(m: Record<string, unknown>): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  for (const [k, v] of Object.entries(m)) {
    if (typeof v === "number" && Number.isFinite(v)) out.push([k, v]);
  }
  const entropy = m["entropyAudit"] as Record<string, unknown> | undefined;
  if (entropy) {
    for (const [k, v] of Object.entries(entropy)) {
      if (typeof v === "number" && Number.isFinite(v)) out.push([`entropyAudit.${k}`, v]);
    }
  }
  return out;
}

export async function recordDiagnosticRun(
  script: string,
  run: DiagnosticRun
): Promise<void> {
  const bun = (globalThis as { Bun?: BunLike }).Bun;
  if (!bun?.SQL) return; // non-Bun runtime — skip silently

  const sql = new bun.SQL(DB_URL);
  try {
    await sql`CREATE TABLE IF NOT EXISTS diagnostic_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ran_at TEXT NOT NULL DEFAULT (datetime('now')),
      script TEXT NOT NULL,
      seed TEXT NOT NULL,
      years INTEGER NOT NULL,
      git_sha TEXT,
      metrics_json TEXT NOT NULL
    )`;
    await sql`CREATE TABLE IF NOT EXISTS metric_history (
      run_id INTEGER NOT NULL REFERENCES diagnostic_runs(id),
      key TEXT NOT NULL,
      value REAL NOT NULL
    )`;

    const gitSha = process.env.GIT_SHA ?? "";
    const metricsJson = JSON.stringify({
      tuningMetrics: run.tuningMetrics,
      cumulativeMetrics: run.cumulativeMetrics,
    });
    await sql`INSERT INTO diagnostic_runs (script, seed, years, git_sha, metrics_json)
      VALUES (${script}, ${run.seed}, ${run.years}, ${gitSha}, ${metricsJson})`;
    const [{ id: runId }] = (await sql`SELECT last_insert_rowid() AS id`) as Array<{
      id: number;
    }>;

    const scalars = [
      ...headlineScalars(run.tuningMetrics as Record<string, unknown>),
      ...headlineScalars(run.cumulativeMetrics as Record<string, unknown>),
    ];
    for (const [key, value] of scalars) {
      await sql`INSERT INTO metric_history (run_id, key, value)
        VALUES (${runId}, ${key}, ${value})`;
    }
    console.log(
      `  diagnostics store: run #${runId} recorded (${scalars.length} scalar metrics)`
    );
  } finally {
    await sql.close();
  }
}
