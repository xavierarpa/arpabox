# pines2pine — Merge SubIndicators

Merges multiple Pine Script SubIndicators into a single `.pine` output file using a `manifest.json` configuration.

---

## Entry

```
? Tool
  > Pine Tools

? What to do?
  > pines2pine — Merge Pines
```

---

## Step 1 — Action

```
? Action
  > merge — Merge SubIndicators according to manifest
    scan  — Scan symbols and detect conflicts
```

---

## Step 2 — Select Manifest

The wizard scans `scripts/pines/` recursively for `manifest.json` files.

```
? JSON Manifest
  > scripts/pines/pine/manifest.json
    scripts/pines/pine/v2/manifest.json
```

> If no `manifest.json` found → error: `"No manifest.json found in {pines_dir}"`.

---

## Flow A: merge

### Execution

```
[pines2pine] Reading manifest: scripts/pines/pine/manifest.json
[pines2pine] Merging 4 SubIndicators + base...
[pines2pine] ─── BoxEngine.pine ───
[pines2pine] ─── BubbleEngine.pine ───
[pines2pine] ─── StructureEngine.pine ───
[pines2pine] ─── Signals.pine ───
[pines2pine] Output: scripts/pines/pine/ArpaBox_Indicator.pine  OK
```

### Chain Offer: Convert to Python

After successful merge, the wizard offers to chain `pine2py`:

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
> Default Yes for Python (most common next step), default No for MQL5 (less frequent).

---

## Flow B: scan

### Execution

```
═════════════════════════════════════════════
  BoxEngine
═════════════════════════════════════════════
  variables: isSwingHigh, isSwingLow, boxes, boxCount
  functions: detectSwing, createBox, updateBox
  constants: PHASE_BUILDING, PHASE_CONFIRMED, PHASE_BROKEN

═════════════════════════════════════════════
  BubbleEngine
═════════════════════════════════════════════
  variables: bubbles, bubbleCount, lockState
  functions: detectBubble, lockBreak
  constants: BUBBLE_LOCK, BUBBLE_BREAK

⚠ Conflicts detected:
  "directionColor" used in: BoxEngine, BubbleEngine
```

> Displays symbols per engine, grouped by category.
> Warns about name collisions (excluding shared constants/functions declared in manifest).

---

## Underlying Implementation

| Aspect | Detail |
|--------|--------|
| CLI command | `python -m pines2pine {merge\|scan} <manifest.json>` |
| Source | `scripts/tools/pines2pine/cli.py`, `merger.py` |
| Shared lib | `pine_lib` (lexer, parser, AST) |
| Config | Manifest declares engines, shared constants, renames, output path |
| Environment | `PYTHONPATH` set to `scripts/tools/` for resolution |

---

## Known Issues / TODO

- Manifest is ArpaBox-coupled (hardcoded names, paths, `extra_tail` with MA500)
- No `--dry-run` option exposed in wizard (CLI supports it)
- No auto-discovery of SubIndicators — requires manifest
- See `scripts/tools/TODO.md` §1, §6, §10 for decoupling plan
