# Plan: Editable Pine Settings in TradeViewer

## Objetivo

Hacer que el panel Pine Settings del TradeViewer permita editar inputs y
re-ejecutar el indicador Pine **en el browser**, sin re-lanzar todo el backtest.

## Estado Actual

| Componente | Estado |
|---|---|
| Modal HTML/CSS | ✅ Existe, groups + tabs (Inputs / Styles) |
| `tvPineSettings` (JS) | ✅ Contiene `inputs[]` y `styles[]` |
| Inputs rendering | ⚠ `readonly` / `disabled` en todos |
| PineEngine override | ✅ `overrides: dict[str, Any]` ya funciona |
| Runtime Python | ✅ `PineRuntime` ejecuta bar-a-bar |
| Re-run in browser | ❌ No existe. Pine→Py transpilado corre solo en Python |
| Footer | ❌ Dice "Read-only — re-run backtest to apply changes" |

## Arquitectura Propuesta

```
┌──────────────────────────────────────────────────┐
│  TradeViewer (browser, charts.html)              │
│                                                  │
│  ⚙ Pine Settings Modal                          │
│  ┌─────────────────────────────────┐             │
│  │ Input editable (number/bool/…)  │             │
│  │ [Apply] [Reset]                 │             │
│  └──────────────┬──────────────────┘             │
│                 │ onChange / Apply click          │
│                 ▼                                 │
│  tvApplyPineSettings()                           │
│  1. Leer valores editados del DOM                │
│  2. POST /pine-rerun  ← Opción A (live server)  │
│  ── o ──                                         │
│  2. Re-run inline JS  ← Opción B (wasm/precomp) │
│  ── o ──                                         │
│  2. Re-run via embedded Python (Pyodide)         │
│     ← Opción C (standalone HTML)                 │
│                 │                                 │
│                 ▼                                 │
│  Nuevos artifacts (boxes/lines/labels)           │
│  → Detach old primitives                         │
│  → Attach new primitives                         │
└──────────────────────────────────────────────────┘
```

## Opciones de Re-ejecución

### Opción A — Local HTTP server (recomendada para MVP)

**Cómo:** El backtest ya genera `charts.html`. Añadir un mini-server
(`python -m http.server` o Flask de 1 archivo) que expone un endpoint
`POST /api/pine-rerun` que recibe `{symbol, overrides}` y devuelve
`{boxes, lines, labels, plots}`.

| Pro | Contra |
|---|---|
| Reutiliza PineEngine Python entero | Requiere server corriendo |
| 0 duplicación de lógica | charts.html deja de ser 100% standalone |
| Fácil de implementar | — |

**Implementación:**

1. **`scripts/core/arpabox/backtest/pine_server.py`** (~80 líneas)
   - Flask/aiohttp micro-server
   - `POST /api/pine-rerun`: recibe `{symbol, candles_path, overrides}`
   - Instancia `PineEngine(indicator_path, overrides=overrides)`
   - Retorna `{boxes, lines, labels, plots}` JSON
   - Auto-abre `charts.html` en browser

2. **`visualize.py` — JS cambios:**
   - Quitar `readonly`/`disabled`/`pointer-events:none` de inputs
   - Añadir `[Apply]` y `[Reset]` botones en modal footer
   - `tvApplyPineSettings()`:
     - Lee valores del DOM → construye `overrides` dict
     - `fetch('/api/pine-rerun', {method:'POST', body: JSON.stringify({symbol, overrides})})`
     - Con respuesta: detach old primitives, create+attach new
   - `tvResetPineSettings()`: restaura valores originales
   - Spinner/loading state mientras re-run

3. **Runner integration:**
   - `generate_visual_report()` devuelve también el command para
     lanzar el server: `python -m arpabox.backtest.pine_server <run_dir>`
   - O: integrar en el CLI existente `bot backtest --serve`

### Opción B — Pre-computar variantes (descartada)

Generar artifacts para N combinaciones de parámetros. Exploción
combinatoria → inviable.

### Opción C — Pyodide en browser (futuro)

Cargar Pyodide + runtime.py + ArpaBox_Indicator.py en WASM.
~5MB payload, ~3s cold start. Factible pero overengineered para MVP.

## Plan de Implementación (Opción A)

### Fase 1 — Modal editable (solo UI)

| # | Tarea | Archivo | Líneas aprox |
|---|---|---|---|
| 1.1 | Quitar `readonly`/`disabled`/`pointer-events:none` | `visualize.py` CSS+JS | ~10 |
| 1.2 | Añadir `data-key` attr a cada input para mapeo | `visualize.py` JS `tvPineTab` | ~8 |
| 1.3 | Footer: reemplazar hint por `[Apply] [Reset]` | `visualize.py` HTML+JS | ~15 |
| 1.4 | `tvCollectOverrides()` — lee DOM → `{key: value}` | `visualize.py` JS | ~20 |
| 1.5 | `tvResetPineSettings()` — restaura `tvPineSettings` original | `visualize.py` JS | ~10 |
| 1.6 | Color inputs: añadir `<input type="color">` con swatch | `visualize.py` JS | ~15 |
| 1.7 | Validación: min/max/step en numeric inputs | `visualize.py` JS | ~5 |

### Fase 2 — Pine re-run server

| # | Tarea | Archivo | Líneas aprox |
|---|---|---|---|
| 2.1 | Crear `pine_server.py` con endpoint `/api/pine-rerun` | nuevo | ~80 |
| 2.2 | Endpoint lee `candles.json` del `run_dir/symbol/` | `pine_server.py` | incl. |
| 2.3 | Instancia `PineEngine` con overrides, retorna artifacts | `pine_server.py` | incl. |
| 2.4 | CORS headers para fetch desde `file://` o `localhost` | `pine_server.py` | ~5 |
| 2.5 | CLI: `python -m arpabox.backtest.pine_server <run_dir>` | `pine_server.py` | ~10 |
| 2.6 | Opción `--open` para auto-abrir browser | `pine_server.py` | ~5 |

### Fase 3 — Conectar UI ↔ Server

| # | Tarea | Archivo | Líneas aprox |
|---|---|---|---|
| 3.1 | `tvApplyPineSettings()` — POST overrides, get artifacts | `visualize.py` JS | ~30 |
| 3.2 | `tvReplacePineOverlay(symbol, artifacts)` — swap primitives | `visualize.py` JS | ~25 |
| 3.3 | Loading spinner en modal durante re-run | `visualize.py` CSS+JS | ~15 |
| 3.4 | Error handling: server offline → show fallback msg | `visualize.py` JS | ~10 |
| 3.5 | Detectar server disponible al abrir modal (`/api/health`) | `visualize.py` JS | ~10 |
| 3.6 | Si server no disponible → mostrar hint original readonly | `visualize.py` JS | ~5 |

### Fase 4 — Integración CLI

| # | Tarea | Archivo |
|---|---|---|
| 4.1 | `bot backtest --serve` flag | platform CLI |
| 4.2 | Tras generar report, lanza pine_server + abre browser | `runner.py` |
| 4.3 | Ctrl+C graceful shutdown | `pine_server.py` |

## Detalle Técnico: tvCollectOverrides()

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

## Detalle Técnico: tvReplacePineOverlay()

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

## Detalle Técnico: pine_server.py (esqueleto)

```python
"""Micro-server para re-ejecutar PineEngine con overrides editados en TradeViewer."""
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

## Notas

- **Styles tab**: colores se editan con `<input type="color">`. El
  swatch actual ya muestra el hex. Solo falta hacerlo clickeable.
- **Tooltip persistence**: los tooltips de inputs Pine (tooltip field en
  PINE_SETTINGS) se pueden mostrar como `title` attr en el label.
- **Performance**: PineEngine re-run sobre 1000 velas ≈ 200ms. Aceptable
  para interacción UI.
- **Seguridad**: el server solo escucha en `127.0.0.1`, no expuesto a red.
