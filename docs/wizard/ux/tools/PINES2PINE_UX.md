# pines2pine — Merge SubIndicators

Merges multiple Pine Script SubIndicators into a single `.pine` output file.  
Supports two modes: **auto** (pick .pine files directly) and **manifest** (JSON config for repeatable builds).

---

## Entry

```
? Tool
  > Pine Tools

? What to do?
  > pines2pine — Merge Pines
```

---

## Step 1 — Select .pine files

The wizard scans `scripts/pines/` recursively for `.pine` files (excluding known outputs).

```
? Select SubIndicators to merge (space to toggle, enter to confirm)
  ◉ scripts/pines/pine/subindicators/BoxEngine.pine
  ◉ scripts/pines/pine/subindicators/StructureEngine.pine
  ◉ scripts/pines/pine/subindicators/PivotEngine.pine
  ◯ scripts/pines/pine/subindicators/MA500.pine
```

> Multi-select. At least 2 files required.

---

## Step 2 — Output path (optional)

The wizard shows existing top-level `.pine` files in `scripts/pines/pine/` as a select list:

```
? Select output .pine file
  > ArpaBox_Indicator.pine
    ArpaBox_Strategy.pine
```

> Metadata (indicator name, shorttitle, max_*_count) is auto-extracted from the selected output file on re-merge.

---

## Step 3 — Merge

### Auto mode (no manifest)

The tool auto-detects shared symbols, generates prefixes from filenames, and resolves conflicts:

```
[pines2pine] Auto mode — 3 SubIndicators
[pines2pine] Prefixes: bx (Box Engine), st (Structure Engine), pv (Pivot Engine)
[pines2pine] Shared constants: PHASE_NONE, PHASE_BUILDING, DIR_UP, DIR_DOWN
[pines2pine] Shared functions: isSwingLow, isSwingHigh
[pines2pine] Auto-renamed 12 conflicts
[pines2pine] Output: scripts/pines/pine/ArpaBox_Indicator.pine  OK
```

### Manifest mode

If a `manifest.json` is selected instead of .pine files, falls back to existing behavior:

```
[pines2pine] Reading manifest: scripts/pines/pine/manifest.json
[pines2pine] Merging 3 SubIndicators...
[pines2pine] Output: scripts/pines/pine/ArpaBox_Indicator.pine  OK
```

---

## Chain Offers

### Convert to Python

```
? Convert to Python too? (Y/n)
```

If accepted:

```
[pine2py] Converting ArpaBox_Indicator.pine → ArpaBox_Indicator.py
[pine2py] Output: scripts/pines/py/ArpaBox_Indicator.py  OK

? Convert to MQL5 too? (y/N)
```

> **Rationale:** Complete pipeline merge → convert → ready for backtest in one pass.

---

## Directives (`// @pines2pine`)

Optional per-file directives override auto-detection. Place at top of `.pine` source:

```pine
// @pines2pine prefix=bx
// @pines2pine shared PHASE_NONE PHASE_BUILDING DIR_UP DIR_DOWN
// @pines2pine rename GRP=GRP_BOX
```

| Directive | Effect |
|-----------|--------|
| `prefix=XX` | Override auto-derived prefix |
| `shared SYM1 SYM2 ...` | Mark symbols as shared (deduplicated, not renamed) |
| `rename OLD=NEW` | Explicit rename override (takes priority over auto-renames) |

When no directives are present, everything is auto-detected from filenames and AST.

---

## Tail Files (`_*.pine`)

Convention: any `.pine` file starting with `_` in a SubIndicator directory is auto-appended after the merge.

Example: `scripts/pines/pine/subindicators/_tail.pine` containing MA500 overlay code will be included in every merge that uses files from that directory.

---

## Output Metadata Extraction

When re-merging into an existing output `.pine`, the tool extracts:
- `indicator_name` from `indicator("...")` call
- `shorttitle` from `shorttitle="..."`
- `max_boxes_count`, `max_labels_count`, `max_lines_count`

These values are preserved in the re-merge unless explicitly overridden via CLI flags.

---

## Scan mode

Available as separate action or via CLI:

```
? Action
  > merge — Merge SubIndicators
    scan  — Scan symbols and detect conflicts
```

Scan works with both .pine files and manifest.json:

```
═════════════════════════════════════════════
  Box Engine
═════════════════════════════════════════════
  inputs: i_lookback, i_showBoxes
  constants: PHASE_BUILDING, PHASE_CONFIRMED, PHASE_BROKEN
  functions: detectSwing, createBox, updateBox
  vars: boxes, boxCount, isSwingHigh

═════════════════════════════════════════════
  Structure Engine
═════════════════════════════════════════════
  inputs: i_lookback, i_showLabels
  constants: PHASE_BUILDING, PHASE_CONFIRMED
  functions: detectSwing
  vars: ids, sb_boxes

⚠ CONFLICTS (same name in multiple engines):
  i_lookback                     → Box Engine, Structure Engine  [✓ auto-rename: bx_i_lookback, st_i_lookback]

  ℹ Shared (deduplicated): PHASE_BUILDING, PHASE_CONFIRMED, detectSwing
```

> In auto mode, proposed auto-renames are shown with `✓ auto-rename`.

---

## Underlying Implementation

| Aspect | Detail |
|--------|--------|
| CLI merge (manifest) | `python -m pines2pine merge manifest.json` |
| CLI merge (auto) | `python -m pines2pine merge a.pine b.pine -o out.pine` |
| CLI scan | `python -m pines2pine scan a.pine b.pine` |
| CLI generate manifest | `python -m pines2pine generate-manifest a.pine b.pine --pine-output out.pine` |
| Source | `scripts/tools/pines2pine/cli.py`, `merger.py` |
| Shared lib | `pine_lib` (lexer, parser, AST) |
| Auto-detection | Prefixes from filename, shared via set intersection, renames via `{prefix}_{name}` |
| Directives | `// @pines2pine prefix=`, `shared`, `rename` in `.pine` sources |
| Tail files | `_*.pine` in SubIndicator dirs auto-appended |
| Metadata | Extracted from existing output `indicator()` call on re-merge |
| Environment | `PYTHONPATH` set to `scripts/tools/` for resolution |

---

## Known Issues / TODO

- `extra_tail` (MA500 etc.) only supported via manifest, not in auto mode
- No `--dry-run` option exposed in wizard (CLI supports it)
- See `scripts/tools/TODO.md` §1, §6, §10 for decoupling plan
