# TradeViewer — Documentación Técnica

## Qué es

TradeViewer es el visor interactivo de velas que se genera dentro de
`charts.html` cada vez que corres un backtest.  Muestra las velas de cada
trade con los indicadores Pine superpuestos (cajas, líneas, labels) y
herramientas de dibujo.

No es una aplicación web — es un HTML autocontenido que se abre en el
browser con `file://`.

---

## Pipeline Completo: Del Comando al Browser

```
                        ┌────────────────────────────────────────┐
                        │ python -m tools bot backtest           │
                        │   --period OneHour --count 1000        │
                        └───────────────┬────────────────────────┘
                                        │
          ┌─────────────────────────────┴─────────────────────────────┐
          │                                                           │
 ┌────────▼────────────────────┐                                      │
 │  FASE 1: Descarga de velas  │                                      │
 │                              │                                      │
 │  main.py → EtoroClient      │                                      │
 │  → download_candles(iid,    │                                      │
 │     period, count)          │                                      │
 │  → CandleCache (si existe)  │                                      │
 │                              │                                      │
 │  Resultado:                  │                                      │
 │  {symbol: [Candle,...]}     │                                      │
 └────────┬────────────────────┘                                      │
          │                                                           │
          ▼                                                           │
 ┌──────────────────────────────────────────────────────────────┐     │
 │  FASE 2: run_backtest_pipeline()  (runner.py)                │     │
 │                                                              │     │
 │  Para cada símbolo (BTC, GOLD, etc.):                       │     │
 │                                                              │     │
 │  ┌─ A) _save_candles_for_viz(candles, symbol_dir)           │     │
 │  │     → {symbol}/candles.json                              │     │
 │  │                                                          │     │
 │  ├─ B) _run_pine_strategy(candles, strategy_mode=True)      │     │
 │  │     PineEngine(ArpaBox_Strategy.py, overrides)           │     │
 │  │     → BacktestResult (trades + equity_curve)             │     │
 │  │                                                          │     │
 │  ├─ C) _save_pine_artifacts(candles, indicator_mode)        │     │
 │  │     PineEngine(ArpaBox_Indicator.py)                     │     │
 │  │     → {symbol}/pine_artifacts.json                       │     │
 │  │     → {symbol}/pine_settings.json                        │     │
 │  │                                                          │     │
 │  └─ D) generate_report(result, symbol_dir)                  │     │
 │        → {symbol}/trades.jsonl                              │     │
 │        → {symbol}/summary.json                              │     │
 │        → {symbol}/report.md                                 │     │
 └──────────────────────┬───────────────────────────────────────┘     │
                        │                                             │
                        ▼                                             │
 ┌──────────────────────────────────────────────────────────────┐     │
 │  FASE 3: generate_consolidated_report()  (report.py)         │     │
 │                                                              │     │
 │  Agrega métricas de todos los símbolos:                     │     │
 │  → run_dir/trades.jsonl   (todos los trades con symbol)     │     │
 │  → run_dir/summary.json   (métricas portfolio)              │     │
 │  → run_dir/REPORT.md      (markdown con tablas)             │     │
 │                                                              │     │
 │  Llama a:                                                    │     │
 │  generate_visual_report(run_dir)                            │     │
 └──────────────────────┬───────────────────────────────────────┘     │
                        │                                             │
                        ▼                                             │
 ┌──────────────────────────────────────────────────────────────┐     │
 │  FASE 4: generate_visual_report()  (visualize.py)            │     │
 │                                                              │     │
 │  Lee:                                                        │     │
 │  - trades.jsonl + summary.json                              │     │
 │  - {symbol}/candles.json                                    │     │
 │  - {symbol}/pine_artifacts.json                             │     │
 │  - {symbol}/pine_settings.json (primer símbolo)             │     │
 │                                                              │     │
 │  Genera:                                                     │     │
 │  → run_dir/charts.html   (3000+ líneas, self-contained)     │     │
 └──────────────────────┬───────────────────────────────────────┘     │
                        │                                             │
                        ▼                                             │
 ┌──────────────────────────────────────────────────────────────┐     │
 │  FASE 5: Abrir en browser                                    │     │
 │                                                              │     │
 │  webbrowser.open(charts.html)                               │     │
 │  subprocess.Popen(["code", REPORT.md])                      │     │
 └──────────────────────────────────────────────────────────────┘     │
          ▲                                                           │
          └───────────────────────────────────────────────────────────┘
```

---

## Estructura de Archivos Generados

```
logs/etoro/backtest/2026-04-11_1102_OneHour/
│
├── BTC/
│   ├── candles.json            ← Velas OHLCV del instrumento
│   ├── trades.jsonl            ← Un trade por línea (JSON Lines)
│   ├── summary.json            ← Métricas: win rate, sharpe, drawdown, etc.
│   ├── report.md               ← Reporte markdown por instrumento
│   ├── pine_artifacts.json     ← Cajas, líneas, labels y plots del indicador
│   └── pine_settings.json      ← Inputs y styles del indicador (readonly)
│
├── GOLD/
│   └── (misma estructura)
│
├── trades.jsonl                ← Consolidado de todos los trades
├── summary.json                ← Métricas globales de portfolio
├── REPORT.md                   ← Reporte consolidado markdown
└── charts.html                 ← VISOR INTERACTIVO (~3000 líneas)
```

---

## Los Dos PineEngine: Estrategia vs Indicador

El backtest ejecuta PineEngine **dos veces** por símbolo con distintos fines:

| | Estrategia | Indicador |
|---|---|---|
| **Archivo** | `ArpaBox_Strategy.py` | `ArpaBox_Indicator.py` |
| **Modo** | `strategy_mode=True` | `strategy_mode=False` |
| **Produce** | `trades[]` + `equity_curve[]` | `boxes[]` + `lines[]` + `labels[]` + `plots{}` |
| **Propósito** | Simular operaciones reales | Dibujar el indicador visual sobre las velas |
| **Salida** | `trades.jsonl` + `summary.json` | `pine_artifacts.json` |

La **estrategia** decide CUÁNDO entrar y salir.  El **indicador** dibuja la
visualización (cajas, niveles Fibonacci, estructura de mercado) que luego se
superpone en el chart.

---

## charts.html — Anatomía del HTML

El archivo es autocontenido excepto por una librería CDN:

```
┌─────────────────────────────────────────────────────────┐
│ <head>                                                   │
│   <script src="lightweight-charts@4.2.2 CDN">           │
│   <style> 700+ líneas de CSS </style>                    │
│ </head>                                                  │
│                                                          │
│ <body>                                                   │
│   ┌─────────────────────────────────────────────────┐   │
│   │ Dashboard Superior                               │   │
│   │ ├── Equity Curve (chart de línea)               │   │
│   │ ├── P&L por trade (barras)                      │   │
│   │ ├── P&L por símbolo                             │   │
│   │ ├── Win/Loss pie chart                          │   │
│   │ ├── R-Multiples histogram                       │   │
│   │ ├── MAE vs MFE scatter                          │   │
│   │ ├── Duración por trade                          │   │
│   │ └── Gantt chart (timeline de trades)            │   │
│   └─────────────────────────────────────────────────┘   │
│                                                          │
│   ┌─────────────────────────────────────────────────┐   │
│   │ TRADE VIEWER  ← El componente principal         │   │
│   │                                                  │   │
│   │ ┌─ Toolbar ─────────────────────────────────┐  │   │
│   │ │ [Dropdown trade] [◀ Prev] [▶ Next]        │  │   │
│   │ │ [⊞ Fit Trade] [⊟ Fit All]                 │  │   │
│   │ │ [🔵 Pine toggle] [⚙ Pine Settings]        │  │   │
│   │ └───────────────────────────────────────────┘  │   │
│   │                                                  │   │
│   │ ┌─ Info bar ────────────────────────────────┐  │   │
│   │ │ LONG Entry:45000 SL:44950 Exit:45100      │  │   │
│   │ │ P&L:+100 R:2.00 Bars:12                   │  │   │
│   │ └───────────────────────────────────────────┘  │   │
│   │                                                  │   │
│   │ ┌────┬──────────────────────────┬──────────┐  │   │
│   │ │Rail│                          │ Objects  │  │   │
│   │ │ ✛  │   CANDLESTICK CHART     │ Panel    │  │   │
│   │ │ ／ │   + Pine overlay        │          │  │   │
│   │ │ ― │   + Entry/Exit markers  │ Trendln1 │  │   │
│   │ │ ▭  │   + SL price lines     │ HLine2   │  │   │
│   │ │ 📐 │   + Volume histogram   │ Box3     │  │   │
│   │ │ ▲  │                          │          │  │   │
│   │ │ ▼  │                          │          │  │   │
│   │ │ ↩↪ │                          │          │  │   │
│   │ │ ✕  │                          │          │  │   │
│   │ │ 📷 │                          │          │  │   │
│   │ └────┴──────────────────────────┴──────────┘  │   │
│   └─────────────────────────────────────────────────┘   │
│                                                          │
│   ┌─────────────────────────────────────────────────┐   │
│   │ Pine Settings Modal (popup)                      │   │
│   │ ├── Tab: Inputs (parámetros del indicador)      │   │
│   │ └── Tab: Styles (colores)                       │   │
│   └─────────────────────────────────────────────────┘   │
│                                                          │
│ <script> 2000+ líneas JavaScript empotrado </script>     │
│                                                          │
│ Datos empotrados como constantes JS:                     │
│   const tvCandles = {...}                                │
│   const tvTrades  = [...]                                │
│   const tvPine    = {...}                                │
│   const tvPineSettings = {...}                           │
│ </body>                                                  │
└─────────────────────────────────────────────────────────┘
```

---

## TradeViewer — Cómo Funciona por Dentro

### Librería: lightweight-charts v4.2.2

[lightweight-charts](https://github.com/nicknkara/lightweight-charts) de
TradingView Inc.  Es la misma librería open-source que usa TradingView
para sus charts embebidos.  Se carga desde CDN:

```html
<script src="https://unpkg.com/lightweight-charts@4.2.2/dist/lightweight-charts.standalone.production.js"></script>
```

Provee:
- `LightweightCharts.createChart()` — crea instancia del gráfico
- `.addCandlestickSeries()` — serie de velas OHLC
- `.addHistogramSeries()` — para volumen
- `.addLineSeries()` — para MA500 y otros plots
- `.setMarkers()` — flechas de entry/exit
- `.createPriceLine()` — líneas horizontales de SL
- `.attachPrimitive()` — primitivos custom (cajas, líneas, labels del indicador)

### Flujo de Renderizado

```
  1. Usuario selecciona trade #N en dropdown
                    │
                    ▼
  2. tvShowTrade(N) se ejecuta
     ├── Lee trade.symbol → "BTC"
     ├── Lee tvCandlesSorted["BTC"] (velas pre-procesadas)
     ├── Busca entry_bar y exit_bar en las velas
     │
     ├── 3. Crear chart
     │   ├── LightweightCharts.createChart(container, options)
     │   │   options = { dark theme, crosshair, timeScale }
     │   │
     │   ├── tvSeries = chart.addCandlestickSeries()
     │   │   tvSeries.setData(allCandles)
     │   │   Colores: blanco=alcista, negro=bajista (B&W style)
     │   │
     │   ├── tvVolSeries = chart.addHistogramSeries()
     │   │   Debajo de velas (scaleMargins: top=0.85)
     │   │
     │   ├── 4. Pine Overlay (si tvPineVisible)
     │   │   ├── PineBoxPrimitive(boxes)     → rectángulos
     │   │   ├── PineLinePrimitive(lines)    → líneas
     │   │   ├── PineLabelPrimitive(labels)  → etiquetas
     │   │   └── chart.addLineSeries(MA500)  → línea de media
     │   │
     │   ├── 5. Trade Markers
     │   │   ├── SL price line (roja, dashed)
     │   │   ├── SL final price line (naranja, dashed)
     │   │   ├── Entry arrow marker (azul, ▲ o ▼)
     │   │   └── Exit arrow marker (verde/rojo, ▼ o ▲)
     │   │
     │   └── 6. Zoom al área del trade
     │       chart.timeScale().setVisibleLogicalRange(
     │         { from: entryIdx - 40, to: exitIdx + 15 }
     │       )
     │
     └── 7. Activar toolbars y event listeners
         ├── Keyboard: ←→ navega trades
         ├── Crosshair: muestra OHLCV en leyenda
         └── ResizeObserver para responsive
```

---

## Pine Overlay — Primitivos Custom

lightweight-charts permite registrar "primitivos" que se dibujan sobre el
canvas del gráfico.  ArpaBox implementa tres:

### PineBoxPrimitive

Dibuja las cajas de consolidación (BoxEngine, StructureEngine, PivotEngine).

```
Dato de entrada (pine_artifacts.json):
{
  "t1": "2024-01-01T10:00:00Z",    ← borde izquierdo (tiempo)
  "t2": "2024-01-01T12:00:00Z",    ← borde derecho (tiempo)
  "top": 45150.0,                   ← borde superior (precio)
  "bottom": 44900.0,                ← borde inferior (precio)
  "borderColor": "#0000FFCC",       ← color borde (hex+alpha)
  "bgColor": "#0000FF4C",           ← color relleno
  "borderWidth": 1
}

Arquitectura del primitivo:
┌──────────────────────────────────────────────────────────┐
│ PineBoxPrimitive                                          │
│   _items: BoxData[]           ← datos originales (t1,t2) │
│   _chart: Chart ref           ← se conecta en attached()  │
│   _series: Series ref         ← para priceToCoordinate    │
│   _paneViews: [PineBoxView]   ← un sólo view             │
│                                                           │
│ PineBoxView.update()                                      │
│   Para cada box en _items:                                │
│   ├── x1 = timeScale.timeToCoordinate(t1)  → pixels      │
│   ├── x2 = timeScale.timeToCoordinate(t2)  → pixels      │
│   ├── y1 = series.priceToCoordinate(top)   → pixels      │
│   └── y2 = series.priceToCoordinate(bottom) → pixels     │
│   Si alguno es null → skip (fuera del viewport)          │
│                                                           │
│ PineBoxView.renderer() → PineBoxRenderer                  │
│                                                           │
│ PineBoxRenderer.draw(target)                              │
│   target.useBitmapCoordinateSpace(scope => {              │
│     ctx = scope.context  ← canvas 2D context              │
│     hr = scope.horizontalPixelRatio                       │
│     vr = scope.verticalPixelRatio                         │
│     Para cada box:                                        │
│     ├── lx = Math.min(x1, x2) * hr                       │
│     ├── rx = Math.max(x1, x2) * hr                       │
│     ├── ty = Math.min(y1, y2) * vr                       │
│     ├── by = Math.max(y1, y2) * vr                       │
│     ├── ctx.fillRect(lx, ty, w, h)    ← relleno          │
│     └── ctx.strokeRect(lx, ty, w, h)  ← borde            │
│   })                                                      │
│   zOrder: 'bottom'  ← se dibuja debajo de las velas      │
└──────────────────────────────────────────────────────────┘
```

### PineLinePrimitive

Dibuja líneas del indicador (nivel de confirmación, links entre pivots,
niveles AB del PivotEngine).

```
Dato: { t1, y1, t2, y2, color, style, width }
Estilos: solid | dashed | dotted
zOrder: 'normal' (encima de cajas, debajo de labels)
```

### PineLabelPrimitive

Etiquetas de texto (nombres de pivots: HH, HL, LH, LL, etc.)

```
Dato: { t, y, text, color, textcolor, style }
Estilos: label_up (texto arriba del punto), label_down (debajo)
zOrder: 'top'
```

---

## Formato de Datos Empotrados en charts.html

### tvCandles (velas por símbolo)

```javascript
const tvCandles = {
  "BTC": [
    {"t":"2024-01-01T10:00:00Z", "o":45000, "h":45150, "l":44900, "c":45050, "v":1200},
    {"t":"2024-01-01T11:00:00Z", "o":45050, "h":45200, "l":45000, "c":45100, "v":1500}
  ],
  "GOLD": [...]
};
```

Se pre-procesan al cargar en `tvCandlesSorted[sym]`:
- Detectar si intradía (múltiples velas en un día)
- Convertir timestamps: `"YYYY-MM-DD"` (daily) o Unix sec (intradía)
- Ordenar ascendente, eliminar duplicados
- Separar en datos OHLC y datos de volumen

### tvTrades (trades enriquecidos)

```javascript
const tvTrades = [
  {
    "idx": 0,
    "symbol": "BTC",
    "direction": "BULLISH",
    "entry": 45000,
    "sl": 44950,
    "sl_final": 44960,
    "exit": 45100,
    "entry_bar": 100,
    "exit_bar": 112,
    "entry_time": "2024-01-05T10:00:00Z",
    "exit_time": "2024-01-05T22:00:00Z",
    "box_top": 45150,
    "box_bottom": 44900,
    "pnl": 100.0,
    "r_multiple": 2.0,
    "label": "#1 BTC LONG +100.00 (+2.00R)"
  }
];
```

### tvPine (artefactos del indicador por símbolo)

```javascript
const tvPine = {
  "BTC": {
    "boxes": [
      {"t1":"...", "t2":"...", "top":45150, "bottom":44900,
       "borderColor":"#0000FFCC", "bgColor":"#0000FF4C", "borderWidth":1}
    ],
    "lines": [
      {"t1":"...", "t2":"...", "y1":45050, "y2":45050,
       "color":"#FFFF00B2", "style":"dashed", "width":1}
    ],
    "labels": [
      {"t":"...", "y":45150, "text":"HH",
       "color":"rgba(0,255,0,0.6)", "textcolor":"#ffffff", "style":"label_down"}
    ],
    "plots": {
      "MA500": {
        "data": [{"time":"...", "value":44500}, ...],
        "color": "rgba(255,255,255,0.8)",
        "linewidth": 1
      }
    }
  }
};
```

### tvPineSettings (configuración del indicador)

```javascript
const tvPineSettings = {
  "indicator": "Arpa Box Indicator v4",
  "inputs": [
    {
      "key": "▸ Box Engine::Activar",
      "var": "i_bxEnabled",
      "title": "Activar",
      "type": "bool",
      "value": true,
      "group": "▸ Box Engine"
    },
    {
      "key": "▸ Box Engine::Swing Lookback",
      "var": "i_bxLookback",
      "title": "Swing Lookback",
      "type": "int",
      "value": 1,
      "min": 1, "max": 100,
      "group": "▸ Box Engine"
    },
    {
      "key": "▸ Box Engine::Confirm Ratio",
      "var": "i_bxConfirmRatio",
      "title": "Confirm Ratio",
      "type": "float",
      "value": 0.5,
      "min": 0, "max": 1, "step": 0.05,
      "group": "▸ Box Engine"
    }
  ],
  "styles": [
    {
      "key": "BX_BUILD_COLOR",
      "name": "Building",
      "type": "color",
      "value": "#0000003F"
    }
  ]
};
```

---

## Drawing Tools

El TradeViewer incluye herramientas de dibujo que operan sobre un
`<canvas>` transparente superpuesto al chart.

| Herramienta | Icono | Qué dibuja |
|---|---|---|
| Select | ✛ | Seleccionar/mover objetos existentes |
| Trendline | ／ | Línea entre dos puntos (precio, tiempo) |
| H-Line | ― | Línea horizontal de precio |
| Rectangle | ▭ | Rectángulo de zona |
| Measure | 📐 | Regla: precio Δ, %, barras, duración |
| Long Op | ▲ | Simulación de operación long (entry→SL→TP) |
| Short Op | ▼ | Simulación de operación short |
| Undo/Redo | ↩↪ | Deshacer / rehacer |
| Clear | ✕ | Borrar todos los dibujos |
| Screenshot | 📷 | Captura chart + dibujos como PNG |

**Shortcuts:**
- `Esc` — Deseleccionar herramienta
- `Ctrl+Z` — Undo
- `Ctrl+Shift+Z` — Redo
- `←` `→` — Trade anterior / siguiente
- `Del` — Borrar dibujo seleccionado

Los dibujos se guardan en `tvDrawingsByTrade[tradeIdx]` y persisten al
navegar entre trades durante la sesión.

---

## Conversión de Tiempos

lightweight-charts espera tiempos en dos formatos según el tipo de datos:

| Tipo | Formato | Ejemplo |
|---|---|---|
| Daily | `"YYYY-MM-DD"` string | `"2024-01-15"` |
| Intradía | Unix seconds (number) | `1705305600` |

La función `isoToChartTime()` convierte:

```javascript
function isoToChartTime(iso, intraday) {
  if (!iso) return null;
  if (intraday) return Math.floor(new Date(iso).getTime() / 1000);
  return iso.substring(0, 10);  // "2024-01-15T10:00:00Z" → "2024-01-15"
}
```

La detección intradía es automática: si en las primeras 50 velas hay
dos con la misma fecha (`substring(0,10)`), es intradía.

---

## Cómo Llegan las Cajas al Chart — Flujo Detallado

```
1. Pine Script (BoxEngine.pine)
   box.new(time[lb], top, time, bot, xloc=xloc.bar_time)
   box.set_right(bx, time)
   box.set_bgcolor(bx, BX_CONFIRM_COLOR)
                │
                ▼  (pines2pine merger)
2. ArpaBox_Indicator.pine (merged)
   Mismo código, prefijos: bx_, bb_, st_, pv_
                │
                ▼  (pine2py transpiler)
3. ArpaBox_Indicator.py (Python generado)
   rt.box_new(bx_startIdx, bx_top, time, bx_bottom,
              border_color=bxCol, bgcolor=bxCol, xloc=rt.xloc.bar_time)
   rt.box_set_right(bx_boxDraw, time)
                │
                ▼  (PineEngine.run)
4. PineRuntime.boxes: list[BoxArtifact]
   BoxArtifact(id=7, left="2024-01-05T10:00:00Z",
               right="2024-01-05T18:00:00Z",
               top=45150, bottom=44900,
               border_color="#0000FFCC", bgcolor="#0000FF4C",
               xloc="bar_time")
                │
                ▼  (_save_pine_artifacts)
5. pine_artifacts.json
   {"boxes": [{"t1":"2024-01-05T10:00:00Z", "t2":"...",
               "top":45150, "bottom":44900,
               "borderColor":"#0000FFCC", "bgColor":"#0000FF4C"}]}
                │
                ▼  (visualize.py → _build_html)
6. Empotrado en charts.html como JS:
   const tvPine = {"BTC": {"boxes": [...], ...}};
                │
                ▼  (tvShowTrade → Pine overlay)
7. const pineBoxData = boxes.map(bx => ({
     t1: isoToChartTime(bx.t1, intraday),
     t2: isoToChartTime(bx.t2, intraday),
     top: bx.top, bottom: bx.bottom,
     bgColor: bx.bgColor, borderColor: bx.borderColor
   }));
   const p = new PineBoxPrimitive(pineBoxData);
   tvSeries.attachPrimitive(p);
                │
                ▼  (lightweight-charts render loop)
8. PineBoxView.update() convierte a coordenadas pixel
   PineBoxRenderer.draw() pinta ctx.fillRect + ctx.strokeRect
   → Caja visible en el gráfico de velas
```

---

## Archivos Clave con Línea de Referencia

| Archivo | Propósito | Líneas |
|---|---|---|
| [runner.py](../../scripts/core/arpabox/backtest/runner.py) | Orquesta pipeline completo | ~400 |
| [visualize.py](../../scripts/core/arpabox/backtest/visualize.py) | Genera charts.html | ~3000 |
| [report.py](../../scripts/core/arpabox/backtest/report.py) | Genera trades.jsonl + summary.json + .md | ~300 |
| [types.py](../../scripts/core/arpabox/backtest/types.py) | Trade, BacktestResult | ~50 |
| [pine_engine.py](../../scripts/tools/pine2py/pine_engine.py) | Motor que ejecuta .py generado | ~200 |
| [runtime.py](../../scripts/tools/pine2py/runtime.py) | PineRuntime, BoxArtifact, feed_bar | ~950 |
| [codegen.py](../../scripts/tools/pine2py/codegen.py) | Transpila Pine AST → Python | ~800 |
| [ArpaBox_Indicator.py](../../scripts/pines/py/ArpaBox_Indicator.py) | Indicador generado (auto) | ~1500 |
| [ArpaBox_Strategy.py](../../scripts/pines/py/ArpaBox_Strategy.py) | Estrategia generada (auto) | ~1500 |
