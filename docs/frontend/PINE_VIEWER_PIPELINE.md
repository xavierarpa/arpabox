# Pine Viewer Pipeline — Trade Viewer Indicator Selection

## Overview

Allow users to select any pine **indicator** in Trade Viewer and edit its inputs in-memory,
re-evaluating the indicator client-side and re-rendering artifacts on the chart.

## Architecture Decision

**Evaluation target: `.ts` → `.js` (Option B)**

Browsers cannot execute TypeScript. Angular compiles `.ts` → `.js` at build time, but
dynamically-loaded pines need runtime compilation. The backend compiles `.ts` → `.js`
on-demand using `esbuild` (single file, ~10ms).

`pine-runtime.ts` ships as part of the Angular build (static). Only the pine-specific
`.js` is fetched dynamically.

---

## Full Pipeline

```
┌─────────────────────────────────────────────────────────────────────┐
│                        BUILD / TRANSPILE TIME                       │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  .pine source          pine2ts (existing)         esbuild (new)     │
│  ─────────────  ──────────────────────────  ──────────────────────  │
│                                                                     │
│  ArpaBox_Indicator.pine                                             │
│         │                                                           │
│         ▼                                                           │
│  ArpaBox_Indicator.ts    (scripts/pines/ts/)                        │
│         │                                                           │
│         ├── exports: pineMain(rt: PineRuntime)                      │
│         └── exports: PINE_SETTINGS { indicator, inputs[], styles }  │
│         │                                                           │
│         ▼                                                           │
│  ArpaBox_Indicator.js    (scripts/pines/js/)  ← NEW output dir      │
│         │                                                           │
│         ├── exports: pineMain(rt)                                   │
│         └── exports: PINE_SETTINGS                                  │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                          BACKEND (FastAPI)                           │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  GET /pines                                                         │
│    → List all .pine files                                           │
│    → Each has `kind`: "indicator" | "strategy"                      │
│      (detected via regex: first match of indicator( or strategy()   │
│    → Already exists, `kind` field already in PineFileInfo           │
│                                                                     │
│  GET /pines/{pine_path}                                             │
│    → Returns source + parsed inputs (PINE_SETTINGS equivalent)      │
│    → Already exists                                                 │
│                                                                     │
│  GET /pines/{pine_path}/js                         ← NEW endpoint   │
│    → Reads compiled .js from scripts/pines/js/                      │
│    → Returns raw JS text (Content-Type: application/javascript)     │
│    → If .js missing or stale → trigger esbuild compile on-the-fly   │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                    FRONTEND (Angular — Trade Viewer)                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  1. PINE SELECTOR (dropdown in toolbar)                             │
│     ┌──────────────────────────────────┐                            │
│     │  Indicator: [ArpaBox_Indicator ▼] │                           │
│     └──────────────────────────────────┘                            │
│     → Calls GET /pines?kind=indicator                               │
│     → Populates dropdown with available indicator pines             │
│                                                                     │
│  2. INPUT EDITOR (side panel / dialog)                              │
│     ┌──────────────────────────────────┐                            │
│     │  ▸ Box Engine                    │                            │
│     │    Swing Lookback    [1    ]     │                            │
│     │    Confirm Ratio     [0.50 ]     │                            │
│     │  ▸ Filters                       │                            │
│     │    MA500 Filter      [✓]         │                            │
│     │    MA Length          [500  ]     │                            │
│     │  ──────────────────────────────  │                            │
│     │  [Reset to Default] [Apply]      │                            │
│     └──────────────────────────────────┘                            │
│     → Loads inputs from PINE_SETTINGS (embedded in .js)             │
│     → Edits stored IN MEMORY ONLY (never modifies files)            │
│     → "Reset to Default" restores PINE_SETTINGS.inputs defaults     │
│     → Shared component extracted from pine-detail                   │
│                                                                     │
│  3. CLIENT-SIDE EVALUATION                                          │
│                                                                     │
│     User selects pine / changes input:                              │
│                                                                     │
│     a) Fetch .js bundle from GET /pines/{path}/js                   │
│     b) Extract exports via new Function():                          │
│        ┌───────────────────────────────────────────────┐            │
│        │ const module = { exports: {} };                │            │
│        │ const fn = new Function('module','exports',    │            │
│        │                         'require', jsText);    │            │
│        │ fn(module, module.exports, fakeRequire);       │            │
│        │ const { pineMain, PINE_SETTINGS } =            │            │
│        │   module.exports;                              │            │
│        └───────────────────────────────────────────────┘            │
│     c) Create PineRuntime with:                                     │
│        - candles from current backtest log (already loaded)         │
│        - input overrides from editor panel                          │
│     d) Execute: loop each bar → pineMain(rt)                       │
│     e) Collect artifacts: rt.boxes, rt.lines, rt.labels, rt.plots  │
│                                                                     │
│  4. RE-RENDER                                                       │
│     → ChartManager.clearPineArtifacts()   ← new method             │
│     → ChartManager.setPineArtifacts(newArtifacts)                   │
│     → Chart updates instantly, no backend roundtrip                 │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Data Flow — Step by Step

```
User opens Trade Viewer for a backtest run
  │
  ├─ GET /backtests/{platform}/{run_id}/tradeviewer/{symbol}
  │    → candles + existing pine_artifacts + pine_settings
  │    → Chart renders as today (no change)
  │
  ├─ GET /pines?kind=indicator
  │    → Populates indicator dropdown
  │
  User selects a different indicator
  │
  ├─ GET /pines/{selected}/js
  │    → Receives compiled JS text
  │
  ├─ Frontend extracts pineMain() + PINE_SETTINGS
  │    → Populates input editor with defaults
  │
  ├─ Frontend evaluates indicator:
  │    for each candle → pineMain(rt, inputOverrides)
  │    → Collects PineArtifacts { boxes, lines, labels, plots }
  │
  └─ ChartManager re-renders with new artifacts
       → Instant update, zero latency

  User edits an input value
  │
  ├─ Input stored in memory (signal/state)
  ├─ Re-evaluate pineMain() with updated inputs
  └─ Re-render artifacts
       → ~50-200ms for 1000 candles

  User clicks "Reset to Default"
  │
  ├─ Restore all inputs from PINE_SETTINGS.inputs[].default
  ├─ Re-evaluate + re-render
  └─ Done
```

---

## Compilation: `.ts` → `.js`

### Why?

Browsers execute JavaScript, not TypeScript. Angular's compiler handles `.ts` at
**build time**, but dynamically-loaded pine scripts need **runtime** execution.

### How?

**`esbuild`** — single file transpile, no bundling, ~10ms per file.

```bash
esbuild ArpaBox_Indicator.ts --outdir=../js --format=cjs --target=es2020
```

### When?

Two options (can do both):

1. **Build time**: Add to `pine2ts` CLI — after generating `.ts`, auto-compile to `.js`
2. **On-demand**: Backend compiles when `GET /pines/{path}/js` is called and `.js` is missing/stale

### Output structure

```
scripts/pines/
  ├── pine/                   # Source .pine files
  │   ├── ArpaBox_Indicator.pine
  │   ├── ArpaBox_Strategy.pine
  │   └── subindicators/
  │       ├── BoxEngine.pine
  │       └── MovingAverage.pine
  ├── ts/                     # Transpiled TypeScript (existing)
  │   ├── ArpaBox_Indicator.ts
  │   └── ArpaBox_Strategy.ts
  └── js/                     # Compiled JavaScript (NEW)
      ├── ArpaBox_Indicator.js
      └── ArpaBox_Strategy.js
```

---

## Pine Kind Detection

Backend already has `kind` in `PineFileInfo`. Detection regex:

```python
import re

def detect_pine_kind(source: str) -> str:
    """Read first non-comment line matching indicator( or strategy(."""
    match = re.search(r'^(indicator|strategy)\s*\(', source, re.MULTILINE)
    return match.group(1) if match else "unknown"
```

Trade Viewer dropdown filters: `kind == "indicator"` only.

---

## Input Override Mechanism

```typescript
// PINE_SETTINGS.inputs = [
//   { var: "i_bxLookback", value: 1, default: 1, type: "int", ... },
//   { var: "i_maLength",   value: 500, default: 500, type: "int", ... },
// ]

// User edits i_maLength to 200:
const overrides = { i_maLength: 200 };

// Before each bar evaluation, runtime applies overrides:
for (const input of PINE_SETTINGS.inputs) {
  rt.state[input.var] = overrides[input.var] ?? input.default;
}
```

- **In-memory only** — never writes to disk
- **Reset** = clear overrides map → all inputs revert to `PINE_SETTINGS.inputs[].default`

---

## Scope — What's Selectable

| Pine File | Kind | Selectable in Trade Viewer? |
|-----------|------|-----------------------------|
| `ArpaBox_Indicator.pine` | indicator | Yes |
| `subindicators/BoxEngine.pine` | indicator | Yes |
| `subindicators/MovingAverage.pine` | indicator | Yes |
| `ArpaBox_Strategy.pine` | strategy | No (filtered out) |

---

## New Components / Changes Summary

### Backend
| Item | Type | Description |
|------|------|-------------|
| `GET /pines/{path}/js` | New endpoint | Serves compiled `.js` for a pine |
| `esbuild` compilation | New build step | `.ts` → `.js` transpilation |

### Frontend
| Item | Type | Description |
|------|------|-------------|
| `PineInputEditorComponent` | New shared component | Extracted from pine-detail; grouped input form |
| Pine selector dropdown | New UI in Trade Viewer | Dropdown filtered to indicators |
| `PineEvaluatorService` | New service | Loads .js, executes pineMain(), collects artifacts |
| `ChartManager.clearPineArtifacts()` | New method | Clears current indicator overlay |
| Input override state | New signal/state | In-memory input values + reset logic |

### Build
| Item | Type | Description |
|------|------|-------------|
| `pine2ts` CLI extension | Changed | Add `--compile-js` flag or post-step |
| `scripts/pines/js/` | New directory | Compiled JS output |
