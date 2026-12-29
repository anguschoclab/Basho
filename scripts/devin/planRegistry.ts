import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  createCloseoutPlan,
  executeCloseoutPlan,
  renderPlanRegistryMarkdown,
  scanPlanRegistry,
  type CloseoutExecutionResult,
  type CloseoutPlan,
  type PlanRoots,
} from "./lib/planRegistryCore";

interface AuditOptions {
  write: boolean;
  format: "human" | "json";
  strict: boolean;
  strictWarnings: boolean;
}

interface CloseoutOptions {
  planId: string | null;
  apply: boolean;
  format: "human" | "json";
}

function usage(): string {
  return [
    "Usage:",
    "  bun scripts/devin/planRegistry.ts audit [--write] [--format human|json] [--strict] [--strict-warnings]",
    "  bun scripts/devin/planRegistry.ts closeout <plan-id> [--apply] [--format human|json]",
    "",
    "Audit is advisory by default. Closeout is dry-run unless --apply is supplied.",
  ].join("\n");
}

function defaultRoots(): PlanRoots {
  const home = homedir();
  const repo = process.cwd();
  return {
    activeDir: join(home, ".devin", "plans"),
    homeArchiveDir: join(home, ".devin", "plans", "archive"),
    repoArchiveDir: join(repo, "docs", "plans", "archive"),
    megaplanPath: join(repo, "docs", "plans", "megaplan.md"),
    backlogPath: join(repo, "docs", "plans", "deferred-sumo-backlog.md"),
  };
}

function parseAuditOptions(args: string[]): AuditOptions | null {
  const options: AuditOptions = {
    write: false,
    format: "human",
    strict: false,
    strictWarnings: false,
  };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--write") {
      options.write = true;
    } else if (arg === "--strict") {
      options.strict = true;
    } else if (arg === "--strict-warnings") {
      options.strictWarnings = true;
    } else if (arg === "--format") {
      const value = args[index + 1];
      if (value !== "human" && value !== "json") return null;
      options.format = value;
      index += 1;
    } else if (arg.startsWith("--format=")) {
      const value = arg.slice("--format=".length);
      if (value !== "human" && value !== "json") return null;
      options.format = value;
    } else {
      return null;
    }
  }
  return options;
}

function parseCloseoutOptions(args: string[]): CloseoutOptions | null {
  const options: CloseoutOptions = { planId: null, apply: false, format: "human" };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--apply") {
      options.apply = true;
    } else if (arg === "--format") {
      const value = args[index + 1];
      if (value !== "human" && value !== "json") return null;
      options.format = value;
      index += 1;
    } else if (arg.startsWith("--format=")) {
      const value = arg.slice("--format=".length);
      if (value !== "human" && value !== "json") return null;
      options.format = value;
    } else if (!arg.startsWith("--") && options.planId === null) {
      options.planId = arg;
    } else {
      return null;
    }
  }
  return options;
}

function auditExitCode(
  totals: { errors: number; warnings: number },
  options: AuditOptions
): 0 | 1 {
  if (options.strictWarnings && (totals.errors > 0 || totals.warnings > 0)) return 1;
  if (options.strict && totals.errors > 0) return 1;
  return 0;
}

function runAudit(args: string[]): void {
  const options = parseAuditOptions(args);
  if (!options) {
    console.error(usage());
    process.exitCode = 2;
    return;
  }
  const audit = scanPlanRegistry(defaultRoots(), { now: new Date() });
  if (options.write) {
    const outputDir = join(process.cwd(), ".devin", "local");
    mkdirSync(outputDir, { recursive: true });
    writeFileSync(join(outputDir, "plan-registry.md"), renderPlanRegistryMarkdown(audit));
    writeFileSync(join(outputDir, "plan-registry.json"), `${JSON.stringify(audit, null, 2)}\n`);
  }
  if (options.format === "json") {
    console.log(JSON.stringify(audit, null, 2));
  } else {
    process.stdout.write(renderPlanRegistryMarkdown(audit));
  }
  process.exitCode = auditExitCode(audit.totals, options);
}

function renderCloseoutHuman(plan: CloseoutPlan | CloseoutExecutionResult, applied: boolean): string {
  const lines = [
    `Closeout plan: ${plan.planId}`,
    `mode: ${applied ? "apply" : "dry-run"}`,
    `active: ${plan.activePath}`,
    `repo archive target: ${plan.repoArchivePath}`,
    `home archive target: ${plan.homeArchivePath}`,
    `active sha256: ${plan.activeSha256}`,
    "actions:",
  ];
  plan.actions.forEach((action, index) => {
    const execution = "actionResults" in plan ? plan.actionResults[index] : null;
    const suffix = execution ? ` [${execution.status}${execution.error ? `:${execution.error}` : ""}]` : "";
    lines.push(`  ${index + 1}. ${action.type} — ${action.reason}${suffix}`);
  });
  if (plan.errors.length > 0) lines.push(`errors: ${plan.errors.join(", ")}`);
  if (!applied) lines.push("No files changed. Re-run with --apply after reviewing this plan.");
  return `${lines.join("\n")}\n`;
}

function runCloseout(args: string[]): void {
  const options = parseCloseoutOptions(args);
  if (!options || !options.planId) {
    console.error(usage());
    process.exitCode = 2;
    return;
  }
  const normalizedId = options.planId.replace(/\.md$/, "");
  if (!/^plan-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedId)) {
    console.error(usage());
    process.exitCode = 2;
    return;
  }

  const plan = createCloseoutPlan(defaultRoots(), normalizedId);
  if (!options.apply) {
    if (options.format === "json") {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      process.stdout.write(renderCloseoutHuman(plan, false));
    }
    process.exitCode = plan.errors.length > 0 ? 1 : 0;
    return;
  }

  const result = executeCloseoutPlan(plan);
  if (options.format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else {
    process.stdout.write(renderCloseoutHuman(result, true));
  }
  const failed =
    result.errors.length > 0 ||
    result.actionResults.some((action) => action.status === "failed");
  process.exitCode = failed ? 1 : 0;
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(usage());
    return;
  }
  const command = args[0];
  if (command === "audit") {
    runAudit(args.slice(1));
  } else if (command === "closeout") {
    runCloseout(args.slice(1));
  } else {
    console.error(usage());
    process.exitCode = 2;
  }
}

main();
