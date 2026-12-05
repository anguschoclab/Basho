#!/usr/bin/env python3
"""Wave 7 presenter-boundary codemod.

Rewrites imports across src/ and tests/:
1. Dissolved barrels (engineAccess, worldAccess, uiModels, uiFormatters,
   uiUtilities, entityLinks, uiDigestTypes) -> intentional modules per-name.
2. Relocated engine values (RANK_HIERARCHY, toRankPosition, FACILITY_REGISTRY,
   createDefaultRecords) -> their new engine homes, everywhere.
3. Direct engine VALUE imports in UI layers (pages/components/hooks) ->
   intentional presenter modules where the name is re-exported there.

Never blind-replaces: parses each import statement, distributes names by an
explicit map, reports anything unmapped for manual handling.
"""

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path("/Users/amauricia/Documents/GitHub/sumo-manager-pro")

# ── Step 1: derive name -> module map from the new intentional modules ──────

PRESENTER_MODULES = {
    "types": "@/presenters/types",
    "format": "@/presenters/format",
    "constants": "@/presenters/constants",
    "reads": "@/presenters/reads",
    "interactive": "@/presenters/interactive",
    "actions": "@/presenters/actions",
    "utils": "@/presenters/utils",
}

def scan_module_exports(path: Path):
    """Return (values:set, types:set) of exported names in a module."""
    src = path.read_text()
    values, types = set(), set()
    # export { A, B as C, type D } from "..."
    for m in re.finditer(r"export\s+(type\s+)?\{([^}]*)\}\s+from", src):
        is_type_export = bool(m.group(1))
        for part in m.group(2).split(","):
            part = part.strip()
            if not part:
                continue
            pt = part.startswith("type ")
            part = re.sub(r"^type\s+", "", part)
            # alias: X as Y -> exported name is Y
            mm = re.search(r"\bas\s+(\w+)\s*$", part)
            name = mm.group(1) if mm else part.strip()
            if not re.match(r"^\w+$", name):
                continue
            (types if (is_type_export or pt) else values).add(name)
    # export function/const/class X
    for m in re.finditer(r"export\s+(?:async\s+)?(?:function|const|class|let)\s+(\w+)", src):
        values.add(m.group(1))
    # export type/interface X
    for m in re.finditer(r"export\s+(?:type|interface)\s+(\w+)", src):
        types.add(m.group(1))
    # export * as ns from
    for m in re.finditer(r"export\s+\*\s+as\s+(\w+)\s+from", src):
        values.add(m.group(1))
    return values, types

NAME_MAP = {}  # name -> (module_specifier, is_type)
for key, spec in PRESENTER_MODULES.items():
    vals, tys = scan_module_exports(ROOT / "src/presenters" / f"{key}.ts")
    for n in vals:
        NAME_MAP.setdefault(n, (spec, False))
    for n in tys:
        NAME_MAP.setdefault(n, (spec, True))

# ── Step 2: explicit extra mappings ─────────────────────────────────────────

# Relocated engine values -> new engine homes (apply repo-wide, incl. engine/)
RELOCATED = {
    "RANK_HIERARCHY": "@/engine/banzuke/rankHierarchy",
    "toRankPosition": "@/engine/banzuke/banzukeHelpers",
    "FACILITY_REGISTRY": "@/engine/economy/facilityRegistry",
    "createDefaultRecords": "@/engine/history/records",
}
RELOCATED_SOURCES = {
    "RANK_HIERARCHY": "@/engine/types/banzuke",
    "toRankPosition": "@/engine/types/banzuke",
    "FACILITY_REGISTRY": "@/engine/types/infrastructure",
    "createDefaultRecords": "@/engine/types/records",
}

# Projection modules behind uiModels — names exported there.
PROJ_MAP = {}  # name -> module specifier
proj_files = list((ROOT / "src/presenters/projections").glob("*.ts")) + list(
    (ROOT / "src/presenters/rikishi").glob("*.ts")
)
for pf in proj_files:
    vals, tys = scan_module_exports(pf)
    rel = "@/presenters/" + str(pf.relative_to(ROOT / "src/presenters")).replace(".ts", "").replace("/index", "")
    for n in vals | tys:
        PROJ_MAP.setdefault(n, rel)
# uiDigestTypes content moved to presenters/types — uiModels re-exported it too.

DISSOLVED = {
    "@/presenters/engineAccess",
    "@/presenters/worldAccess",
    "@/presenters/uiModels",
    "@/presenters/uiFormatters",
    "@/presenters/uiUtilities",
    "@/presenters/entityLinks",
    "@/presenters/uiDigestTypes",
}

UI_LAYER = re.compile(r"^src/(pages|components|hooks)/")

# ── Step 3: import statement parser ─────────────────────────────────────────

IMPORT_RE = re.compile(
    r"^(import)\s+(type\s+)?(\{[^}]*\}|[\w*]+(?:\s+as\s+\w+)?(?:\s*,\s*\{[^}]*\})?)\s*from\s*[\"']([^\"']+)[\"'];?",
    re.M | re.S,
)

def parse_namespec(spec: str):
    """Parse '{ A, B as C, type D }' or namespace/default. Returns list of
    (exported_name, local_name, is_type) or None if unparseable (default/ns)."""
    spec = spec.strip()
    if not spec.startswith("{"):
        return None  # default or namespace import — we don't rewrite those
    body = spec.strip()[1:-1]
    items = []
    for part in body.split(","):
        part = part.strip()
        if not part:
            continue
        pt = part.startswith("type ")
        part = re.sub(r"^type\s+", "", part).strip()
        mm = re.match(r"^(\w+)\s+as\s+(\w+)$", part)
        if mm:
            items.append((mm.group(1), mm.group(2), pt))
        elif re.match(r"^\w+$", part):
            items.append((part, part, pt))
        else:
            return None  # weird specifier — bail
    return items

def render_import(module: str, names, all_type: bool):
    """names: list of (exported, local, is_type)."""
    parts = []
    for exp, local, pt in sorted(names, key=lambda x: x[1]):
        inner = exp if exp == local else f"{exp} as {local}"
        if not all_type and pt:
            inner = "type " + inner
        parts.append(inner)
    prefix = "import type " if all_type else "import "
    return f"{prefix}{{ {', '.join(parts)} }} from \"{module}\";"

def rewrite_file(path: Path, report: list):
    src = path.read_text()
    rel = str(path.relative_to(ROOT))
    is_ui = bool(UI_LAYER.match(rel))

    def target_for(name, is_type, from_module):
        # 1. relocated engine values
        if name in RELOCATED and from_module.startswith("@/engine/types"):
            return (RELOCATED[name], False)
        # 2. projection names (uiModels dissolution)
        if from_module == "@/presenters/uiModels" and name in PROJ_MAP and name not in NAME_MAP:
            return (PROJ_MAP[name], is_type)
        # 3. intentional presenter modules
        if name in NAME_MAP:
            spec, type_in_module = NAME_MAP[name]
            return (spec, is_type or type_in_module)
        return None

    out = []
    last = 0
    changed = False
    for m in IMPORT_RE.finditer(src):
        whole = m.group(0)
        stmt_is_type = bool(m.group(2))
        namespec = m.group(3)
        from_mod = m.group(4)

        needs_rewrite = from_mod in DISSOLVED or (
            from_mod.startswith("@/engine/types") and any(n in RELOCATED for n in (parse_namespec(namespec) or []) and [x[0] for x in (parse_namespec(namespec) or [])])
        ) or (is_ui and from_mod.startswith("@/engine/") and not stmt_is_type)

        if not needs_rewrite:
            continue
        items = parse_namespec(namespec)
        if items is None:
            continue

        groups = {}  # target_module -> list of (exp, local, is_type)
        fallback = []  # names staying in original module
        unmapped = []
        rewrite_this = False
        for exp, local, pt in items:
            eff_type = stmt_is_type or pt
            t = target_for(exp, eff_type, from_mod)
            if t:
                groups.setdefault(t[0], []).append((exp, local, t[1]))
                rewrite_this = True
            elif from_mod in DISSOLVED:
                unmapped.append(exp)
            else:
                fallback.append((exp, local, eff_type))

        if unmapped:
            report.append(f"UNMAPPED {rel}: {unmapped} from {from_mod}")
        if not rewrite_this:
            continue

        changed = True
        out.append(src[last : m.start()])
        # regenerate: fallback import (if any) + one import per target module
        stmts = []
        if fallback:
            all_t = all(x[2] for x in fallback)
            stmts.append(render_import(from_mod, fallback, all_t and stmt_is_type))
        for mod, names in sorted(groups.items()):
            all_t = all(x[2] for x in names)
            stmts.append(render_import(mod, names, all_t))
        out.append("\n".join(stmts))
        last = m.end()

    if changed:
        out.append(src[last:])
        path.write_text("".join(out))
        return True
    return False

# ── Step 4: gather files and run ─────────────────────────────────────────────

r = subprocess.run(
    ["rg", "-l", "--type", "ts",
     "presenters/engineAccess|presenters/worldAccess|presenters/uiModels|presenters/uiFormatters|presenters/uiUtilities|presenters/entityLinks|presenters/uiDigestTypes|RANK_HIERARCHY|toRankPosition|FACILITY_REGISTRY|createDefaultRecords",
     "src/", "tests/"],
    capture_output=True, text=True, cwd=ROOT,
)
files = [ROOT / l for l in r.stdout.strip().splitlines() if l]
# plus all UI-layer files with direct engine imports
r2 = subprocess.run(
    ["rg", "-l", "^import .* from \"@/engine/", "src/pages", "src/components", "src/hooks"],
    capture_output=True, text=True, cwd=ROOT,
)
files += [ROOT / l for l in r2.stdout.strip().splitlines() if l]
files = sorted(set(files))

report = []
changed_files = []
for f in files:
    if f.name in ("engineAccess.ts", "worldAccess.ts", "uiModels.ts", "uiFormatters.ts",
                  "uiUtilities.ts", "entityLinks.ts", "uiDigestTypes.ts"):
        continue  # the barrels themselves — handled by deletion
    if "src/presenters/" in str(f) and f.stem in PRESENTER_MODULES:
        continue  # don't rewrite the intentional modules' own internal wiring
    try:
        if rewrite_file(f, report):
            changed_files.append(str(f.relative_to(ROOT)))
    except Exception as e:
        report.append(f"ERROR {f.relative_to(ROOT)}: {e}")

print(f"changed: {len(changed_files)} files")
for line in report[:60]:
    print(line)
if len(report) > 60:
    print(f"... +{len(report)-60} more report lines")
