# Plan: Editable Pine Settings in TradeViewer

## Goal

Make the TradeViewer's Pine Settings panel allow editing inputs and
re-executing the Pine indicator **in the browser**, without re-launching the
entire backtest.

## Current State

| Component | Status |
|---|---|
| HTML/CSS Modal | :white_check_mark: Exists, groups + tabs (Inputs / Styles) |
| `tvPineSettings` (JS) | :white_check_mark: Contains `inputs[]` and `styles[]` |
| Inputs rendering | :warning: `readonly` / `disabled` on all |
| PineEngine override | :white_check_mark: `overrides: dict[str, Any]` already works |
| Python Runtime | :white_check_mark: `PineRuntime` executes bar-by-bar |
| Re-run in browser | :x: Does not exist. Pine->Py transpiled runs only in Python |
| Footer | :x: Says "Read-only -- re-run backtest to apply changes" |

## Proposed Architecture

```
+--------------------------------------------------+
|  TradeViewer (browser, charts.html)              |
|                                                  |
|  Pine Settings Modal                             |
|  +-----------------------------------+           |
|  | Editable input (number/bool/...)  |           |
|  | [Apply] [Reset]                   |           |
|  +----------------+------------------+           |
|                   | onChange / Apply click        |
|                   v                              |
|  tvApplyPineSettings()                           |
|  1. Read edited values from DOM                  |
|  2. POST /pine-rerun  <-- Option A (live server) |
|  -- or --                                        |
|  2. Re-run inline JS  <-- Option B (wasm/precomp)|
|  -- or --                                        |
|  2. Re-run via embedded Python (Pyodide)         |
|     <-- Option C (standalone HTML)               |
|                   |                              |
|                   v                              |
|  New artifacts (boxes/lines/labels)              |
|  -> Detach old primitives                        |
|  -> Attach new primitives                        |
+--------------------------------------------------+
```

## Re-execution Options

### Option A -- Local HTTP Server (recommended for MVP)

**How:** The backtest already generates `charts.html`. Add a mini-server
(`python -m http.server` or single-file Flask) that exposes a
`POST /api/pine-rerun` endpoint receiving `{symbol, overrides}` and returning
`{boxes, lines, labels, plots}`.

| Pro | Con |
|---|---|
| Reuses the entire Python PineEngine | Requires server running |
| Zero logic duplication | charts.html is no longer 100% standalone |
| Easy to implement | -- |

**Implementation:**

1. **`scripts/core/arpabox/backtest/pine_server.py`** (~80 lines)
   - Flask/aiohttp micro-server
   - `POST /api/pine-rerun`: receives `{symbol, candles_path, overrides}`
   - Instantiates `PineEngine(indicator_path, overrides=overrides)`
   - Returns `{boxes, lines, labels, plots}` JSON
   - Auto-opens `charts.html` in browser

2. **`visualize.py` -- JS changes:**
   - Remove `readonly`/`disabled`/`pointer-events:none` from inputs
   - Add `[Apply]` and `[Reset]` buttons in modal footer
   - `tvApplyPineSettings()`:
     - Reads values from DOM -> builds `overrides` dict
     - `fetch('/api/pine-rerun', {method:'POST', body: JSON.stringify({symbol, overrides})})`
     - With response: detach old primitives, create+attach new
   - `tvResetPineSettings()`: restores original values
   - Spinner/loading state during re-run

3. **Runner integration:**
   - `generate_visual_report()` also returns the command to
     launch the server: `python -m arpabox.backtest.pine_server <run_dir>`
   - Or: integrate into existing CLI `bot backtest --serve`

### Option B -- Pre-compute Variants (discarded)

Generate artifacts for N parameter combinations. Combinatorial
explosion -> infeasible.

### Option C -- Pyodide in Browser (future)

Load Pyodide + runtime.py + ArpaBox_Indicator.py in WASM.
~5MB payload, ~3s cold start. Feasible but overengineered for MVP.

## Implementation Plan (Option A)

### Phase 1 -- Editable Modal (UI only)

| # | Task | File | Approx Lines |
|---|---|---|---|
| 1.1 | Remove `readonly`/`disabled`/`pointer-events:none` | `visualize.py` CSS+JS | ~10 |
| 1.2 | Add `data-key` attr to each input for mapping | `visualize.py` JS `tvPineTab` | ~8 |
| 1.3 | Footer: replace hint with `[Apply] [Reset]` | `visualize.py` HTML+JS | ~15 |
| 1.4 | `tvCollectOverrides()` -- read DOM -> `{key: value}` | `visualize.py` JS | ~20 |
| 1.5 | `tvResetPineSettings()` -- restore original `tvPineSettings` | `visualize.py` JS | ~10 |
| 1.6 | Color inputs: add `<input type="color">` with swatch | `visualize.py` JS | ~15 |
| 1.7 | Validation: min/max/step on numeric inputs | `visualize.py` JS | ~5 |

### Phase 2 -- Pine Re-run Server

| # | Task | File | Approx Lines |
|---|---|---|---|
| 2.1 | Create `pine_server.py` with `/api/pine-rerun` endpoint | new | ~80 |
| 2.2 | Endpoint reads `candles.json` from `run_dir/symbol/` | `pine_server.py` | incl. |
| 2.3 | Instantiate `PineEngine` with overrides, return artifacts | `pine_server.py` | incl. |
| 2.4 | CORS headers for fetch from `file://` or `localhost` | `pine_server.py` | ~5 |
| 2.5 | CLI: `python -m arpabox.backtest.pine_server <run_dir>` | `pine_server.py` | ~10 |
| 2.6 | `--open` option to auto-open browser | `pine_server.py` | ~5 |

### Phase 3 -- Connect UI <-> Server

| # | Task | File | Approx Lines |
|---|---|---|---|
| 3.1 | `tvApplyPineSettings()` -- POST overrides, get artifacts | `visualize.py` JS | ~30 |
| 3.2 | `tvReplacePineOverlay(symbol, artifacts)` -- swap primitives | `visualize.py` JS | ~25 |
| 3.3 | Loading spinner in modal during re-run | `visualize.py` CSS+JS | ~15 |
| 3.4 | Error handling: server offline -> show fallback msg | `visualize.py` JS | ~10 |
| 3.5 | Detect server availability when opening modal (`/api/health`) | `visualize.py` JS | ~10 |
| 3.6 | If server unavailable -> show original readonly hint | `visualize.py` JS | ~5 |

### Phase 4 -- CLI Integration

| # | Task | File |
|---|---|---|
| 4.1 | `bot backtest --serve` flag | platform CLI |
| 4.2 | After generating report, launch pine_server + open browser | `runner.py` |
| 4.3 | Ctrl+C graceful shutdown | `pine_server.py` |

## Technical Detail: tvCollectOverrides()

```javascript
function tvCollectOverrides() {
  const overrides = {};
  document.querySelectorAll('#pineModalBody [data-key]').forEach(el => {
    const key = el.dataset.key;
    const type = el.dataset.type;
    if (type === 'bool') overrides[key] = el.checked;
    else if (type === 'int') overrides[key] = parseInt(el.value);
    else if (type === 'float') overrides[key] = parseFloat(el.value);
    else if (type === 'color') overrides[key] = el.value;
    else overrides[key] = el.value;
  });
  return overrides;
}
```

## Technical Detail: tvReplacePineOverlay()

```javascript
function tvReplacePineOverlay(symbol, artifacts) {
  // 1. Detach existing pine primitives
  tvPinePrimitives.forEach(p => tvSeries.detachPrimitive(p));
  tvPinePrimitives = [];

  // 2. Re-create from new artifacts (same logic as tvShowTrade)
  const intraday = tvSymIntraday[symbol] || false;
  if (artifacts.boxes?.length) {
    const data = artifacts.boxes.map(bx => ({
      t1: isoToChartTime(bx.t1, intraday),
      t2: isoToChartTime(bx.t2, intraday),
      top: bx.top, bottom: bx.bottom,
      bgColor: bx.bgColor, borderColor: bx.borderColor,
      borderWidth: bx.borderWidth || 1,
    })).filter(bx => bx.t1 != null && bx.t2 != null);
    if (data.length) {
      const p = new PineBoxPrimitive(data);
      tvSeries.attachPrimitive(p);
      tvPinePrimitives.push(p);
    }
  }
  // ... repeat for lines, labels, plots
}
```

## Technical Detail: pine_server.py (skeleton)

```python
"""Micro-server for re-executing PineEngine with overrides edited in TradeViewer."""
from __future__ import annotations
import json, sys
from pathlib import Path
from http.server import HTTPServer, BaseHTTPRequestHandler

class Handler(BaseHTTPRequestHandler):
    run_dir: Path

    def do_POST(self):
        if self.path == "/api/pine-rerun":
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            symbol = body["symbol"]
            overrides = body.get("overrides", {})
            candles = json.loads((self.run_dir / symbol / "candles.json").read_text())

            from tools.pine2py.pine_engine import PineEngine
            engine = PineEngine(INDICATOR_PATH, overrides=overrides)
            result = engine.run(candles)

            artifacts = _serialize(result)  # same logic as _save_pine_artifacts
            self._json(200, artifacts)

    def do_GET(self):
        if self.path == "/api/health":
            self._json(200, {"ok": True})

    def _json(self, code, data):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())
```

## Notes

- **Styles tab**: colors are edited with `<input type="color">`. The
  current swatch already displays the hex value. It just needs to be made clickable.
- **Tooltip persistence**: Pine input tooltips (tooltip field in
  PINE_SETTINGS) can be shown as a `title` attr on the label.
- **Performance**: PineEngine re-run over 1000 candles ~ 200ms. Acceptable
  for UI interaction.
- **Security**: the server only listens on `127.0.0.1`, not exposed to network.
