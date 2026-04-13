---
name: 'Tools Standalone'
description: 'Pine tools are standalone — no ArpaBox coupling allowed'
applyTo: 'scripts/tools/**'
---

# Tools — Standalone Independence

The tools in `scripts/tools/` are **standalone packages**, not ArpaBox components.

## Packages

| Package | Role |
|---------|------|
| `pine_lib` | Shared parsing library (lexer, parser, AST, settings) |
| `pine2py` | Pine Script → Python converter |
| `pine2mq5` | Pine Script → MQL5 converter |
| `pines2pine` | Pine Script merger (multiple → single indicator) |

## Rules

1. **No ArpaBox references** — no hardcoded paths, names, or branding (`ArpaBox`, `arpabox`, `Arpa Box`) in code, defaults, or docstrings
2. **No workspace-relative paths** — never assume `scripts/pines/`, `scripts/tools/`, or any ArpaBox directory layout
3. **Imports use package names** — `from pine_lib.*`, `from pine2py.*`, never `from tools.*`
4. **Output defaults to input directory** — converters write next to the source file unless `-o` is given
5. **Manifest is external** — `pines2pine` receives the manifest as a CLI argument, never bundles one
6. **Generic defaults** — indicator names, shorttitles, copyright strings must be generic (e.g. `"Merged Indicator"`, `"PineIndicator"`)
7. **`pine_lib` is the only shared dependency** — tools depend on `pine_lib`, not on each other or on ArpaBox core

## ArpaBox Integration

ArpaBox-specific config (paths, indicator names, manifest) lives **outside** the tools:

- Manifest: `scripts/pines/pine/manifest.json` (workspace-level)
- Wrapper calls: invoke tools with explicit project paths
- Example: `python -m pines2pine merge scripts/pines/pine/manifest.json`

The tools themselves know nothing about ArpaBox.
