# Measurement & Calibration Playbook

## When to use

Use for simulation/balance measurement, diagnosing drift or bias, validating whether a constant/system is realistic, or deciding whether tuning is justified. Do not tune first and measure afterward.

Placeholder meanings: `<measurement-question>` is the exact health/realism question; `<harness>` names the intended measurement harness; `<horizon>` is the simulation duration/sample horizon.

## Copy-paste prompt

```text
TASK:
Measure <measurement-question> and only then decide whether calibration is justified.
PROJECT CONTEXT:
Harness: <harness>. Horizon/sample plan: <horizon>. This is sumo-manager-pro deterministic simulation work.
IN SCOPE:
- Establish baseline-first evidence at current HEAD.
- Pin seeds, sample sizes, horizons, artifact paths, and pre-registered healthy/warning/failure bands.
- Classify outcomes as defect, test-design artifact, measurement noise, or genuine balance signal.
- Tune constants only when evidence supports a real balance issue.
OUT OF SCOPE / NON-GOALS:
- No tuning to mask defects.
- No changing measurement methodology mid-run without recording why.
- No broad gameplay rewrites unrelated to the measured signal.
- No cherry-picked seeds or post-hoc bands presented as neutral validation.
REQUIRED FIRST EVIDENCE:
- Run or inspect the smallest baseline harness before any tuning.
- Record exact command, seed set, sample size, and artifact hash/path.
EXECUTION RULES:
- Use deterministic seeded runs and preserve raw artifacts.
- Separate measurement noise from repeatable signal; repeat suspect runs when practical.
- If a test/harness is wrong, fix the harness as a distinct finding rather than tuning gameplay around it.
- If a defect is found, use the bug-fix discipline before calibration.
- Treat performance/environment noise separately from simulation truth.
VERIFICATION CONTRACT:
- Baseline and post-change artifacts must be comparable.
- Acceptance uses the pre-registered bands, not vibes.
- Any tuning includes exact before/after values, sample evidence, and focused regression tests.
CLOSEOUT FORMAT:
Report baseline evidence, classification, action taken or intentionally not taken, post-change evidence, and controlled dispositions for uncertainty/residuals.
```

## Agent execution checklist

1. Select the correct harness using the `sim` skill/catalog.
2. Pre-register bands before interpreting results.
3. Capture baseline artifacts and exact commands.
4. Classify anomalies before proposing tuning.
5. Run defect fixes separately from calibration.
6. Tune only constants justified by evidence.
7. Re-run comparable measurement after any change.
8. Preserve seeds/artifacts and report uncertainty.

## Closure requirements

- Baseline precedes action.
- Every observed anomaly has a classification.
- Tuning, if any, is justified by repeatable evidence within pre-registered bands.
- Null results are valid and use `measured-null` rather than being treated as failure.
