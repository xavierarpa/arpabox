# TradeViewer -- Technical Documentation

## What It Is

TradeViewer is the interactive candle viewer generated inside
`charts.html` every time you run a backtest. It displays candles for each
trade with Pine indicators overlaid (boxes, lines, labels) and drawing
tools.

It is not a web application -- it is a self-contained HTML file opened in
the browser via `file://`.

---

## Complete Pipeline: From Command to Browser

```
                        +--------------------------------------------+
                        | python -m tools bot backtest               |
                        |   --period OneHour --count 1000            |
                        +-------------------+------------------------+
                                            |
          +---------------------------------+-------------------------------------+
          |                                                                       |
 +--------v----------------------------+                                          |
 |  PHASE 1: Candle Download           |                                          |
 |                                     |                                          |
 |  main.py -> EtoroClient            |                                          |
 |  -> download_candles(iid,          |                                          |
 |     period, count)                  |                                          |
 |  -> CandleCache (if exists)         |                                          |
 |                                     |                                          |
 |  Result:                            |                                          |
 |  {symbol: [Candle,...]}             |                                          |
 +--------+----------------------------+                                          |
          |                                                                       |
          v                                                                       |
 +----------------------------------------------------------------+              |
 |  PHASE 2: run_backtest_pipeline()  (runner.py)                  |              |
 |                                                                 |              |
 |  For each symbol (BTC, GOLD, etc.):                            |              |
 |                                                                 |              |
 |  +- A) _save_candles_for_viz(candles, symbol_dir)              |              |
 |  |     -> {symbol}/candles.json                                |              |
 |  |                                                             |              |
 |  +- B) _run_pine_strategy(candles, strategy_mode=True)         |              |
 |  |     PineEngine(ArpaBox_Strategy.py, overrides)              |              |
 |  |     -> BacktestResult (trades + equity_curve)               |              |
 |  |                                                             |              |
 |  +- C) _save_pine_artifacts(candles, indicator_mode)           |              |
 |  |     PineEngine(ArpaBox_Indicator.py)                        |              |
 |  |     -> {symbol}/pine_artifacts.json                         |              |
 |  |     -> {symbol}/pine_settings.json                          |              |
 |  |                                                             |              |
 |  +- D) generate_report(result, symbol_dir)                     |              |
 |        -> {symbol}/trades.jsonl                                |              |
 |        -> {symbol}/summary.json                                |              |
 |        -> {symbol}/report.md                                   |              |
 +----------------------+------------------------------------------+              |
                        |                                                         |
                        v                                                         |
 +----------------------------------------------------------------+              |
 |  PHASE 3: generate_consolidated_report()  (report.py)           |              |
 |                                                                 |              |
 |  Aggregates metrics from all symbols:                          |              |
 |  -> run_dir/trades.jsonl   (all trades with symbol)            |              |
 |  -> run_dir/summary.json   (portfolio metrics)                 |              |
 |  -> run_dir/REPORT.md      (markdown with tables)              |              |
 |                                                                 |              |
 |  Calls:                                                         |              |
 |  generate_visual_report(run_dir)                               |              |
 +----------------------+------------------------------------------+              |
                        |                                                         |
                        v                                                         |
 +----------------------------------------------------------------+              |
 |  PHASE 4: generate_visual_report()  (visualize.py)              |              |
 |                                                                 |              |
 |  Reads:                                                         |              |
 |  - trades.jsonl + summary.json                                 |              |
 |  - {symbol}/candles.json                                       |              |
 |  - {symbol}/pine_artifacts.json                                |              |
 |  - {symbol}/pine_settings.json (first symbol)                  |              |
 |                                                                 |              |
 |  Generates:                                                     |              |
 |  -> run_dir/charts.html   (3000+ lines, self-contained)        |              |
 +----------------------+------------------------------------------+              |
                        |                                                         |
                        v                                                         |
 +----------------------------------------------------------------+              |
 |  PHASE 5: Open in Browser                                       |              |
 |                                                                 |              |
 |  webbrowser.open(charts.html)                                  |              |
 |  subprocess.Popen(["code", REPORT.md])                         |              |
 +----------------------------------------------------------------+              |
          ^                                                                       |
          +-----------------------------------------------------------------------+
```

---

## Generated File Structure

```
logs/etoro/backtest/2026-04-11_1102_OneHour/
|
+-- BTC/
|   +-- candles.json            <-- OHLCV candles for the instrument
|   +-- trades.jsonl            <-- One trade per line (JSON Lines)
|   +-- summary.json            <-- Metrics: win rate, sharpe, drawdown, etc.
|   +-- report.md               <-- Markdown report per instrument
|   +-- pine_artifacts.json     <-- Boxes, lines, labels and plots from indicator
|   +-- pine_settings.json      <-- Indicator inputs and styles (readonly)
|
+-- GOLD/
|   +-- (same structure)
|
+-- trades.jsonl                <-- Consolidated all trades
+-- summary.json                <-- Global portfolio metrics
+-- REPORT.md                   <-- Consolidated markdown report
+-- charts.html                 <-- INTERACTIVE VIEWER (~3000 lines)
```

---

## The Two PineEngines: Strategy vs Indicator

The backtest executes PineEngine **twice** per symbol for different purposes:

| | Strategy | Indicator |
|---|---|---|
| **File** | `ArpaBox_Strategy.py` | `ArpaBox_Indicator.py` |
| **Mode** | `strategy_mode=True` | `strategy_mode=False` |
| **Produces** | `trades[]` + `equity_curve[]` | `boxes[]` + `lines[]` + `labels[]` + `plots{}` |
| **Purpose** | Simulate real trades | Draw the visual indicator over candles |
| **Output** | `trades.jsonl` + `summary.json` | `pine_artifacts.json` |

The **strategy** decides WHEN to enter and exit. The **indicator** draws the
visualization (boxes, Fibonacci levels, market structure) which is then
overlaid on the chart.

---

## charts.html -- HTML Anatomy

The file is self-contained except for one CDN library:

```
+-----------------------------------------------------------+
| <head>                                                     |
|   <script src="lightweight-charts@4.2.2 CDN">             |
|   <style> 700+ lines of CSS </style>                      |
| </head>                                                    |
|                                                            |
| <body>                                                     |
|   +-----------------------------------------------------+ |
|   | Upper Dashboard                                      | |
|   | +-- Equity Curve (line chart)                        | |
|   | +-- P&L per trade (bars)                             | |
|   | +-- P&L per symbol                                   | |
|   | +-- Win/Loss pie chart                               | |
|   | +-- R-Multiples histogram                            | |
|   | +-- MAE vs MFE scatter                               | |
|   | +-- Duration per trade                               | |
|   | +-- Gantt chart (trade timeline)                     | |
|   +-----------------------------------------------------+ |
|                                                            |
|   +-----------------------------------------------------+ |
|   | TRADE VIEWER  <-- The main component                 | |
|   |                                                      | |
|   | +-- Toolbar --------------------------------+        | |
|   | | [Trade dropdown] [Prev] [Next]            |        | |
|   | | [Fit Trade] [Fit All]                      |        | |
|   | | [Pine toggle] [Pine Settings]              |        | |
|   | +-------------------------------------------+        | |
|   |                                                      | |
|   | +-- Info bar --------------------------------+       | |
|   | | LONG Entry:45000 SL:44950 Exit:45100       |       | |
|   | | P&L:+100 R:2.00 Bars:12                    |       | |
|   | +--------------------------------------------+       | |
|   |                                                      | |
|   | +------+---------------------------+----------+      | |
|   | | Rail |                           | Objects  |      | |
|   | | Sel  |   CANDLESTICK CHART       | Panel    |      | |
|   | | Line |   + Pine overlay          |          |      | |
|   | | HLn  |   + Entry/Exit markers    | Trendln1 |      | |
|   | | Rect |   + SL price lines        | HLine2   |      | |
|   | | Meas |   + Volume histogram      | Box3     |      | |
|   | | Long |                           |          |      | |
|   | | Short|                           |          |      | |
|   | | Undo |                           |          |      | |
|   | | Clr  |                           |          |      | |
|   | | Snap |                           |          |      | |
|   | +------+---------------------------+----------+      | |
|   +-----------------------------------------------------+ |
|                                                            |
|   +-----------------------------------------------------+ |
|   | Pine Settings Modal (popup)                          | |
|   | +-- Tab: Inputs (indicator parameters)               | |
|   | +-- Tab: Styles (colors)                             | |
|   +-----------------------------------------------------+ |
|                                                            |
| <script> 2000+ lines embedded JavaScript </script>         |
|                                                            |
| Data embedded as JS constants:                             |
|   const tvCandles = {...}                                  |
|   const tvTrades  = [...]                                  |
|   const tvPine    = {...}                                  |
|   const tvPineSettings = {...}                             |
| </body>                                                    |
+-----------------------------------------------------------+
```

---

## TradeViewer -- How It Works Internally

### Library: lightweight-charts v4.2.2

[lightweight-charts](https://github.com/nicknkara/lightweight-charts) by
TradingView Inc. This is the same open-source library TradingView uses
for its embedded charts. Loaded from CDN:

```html
<script src="https://unpkg.com/lightweight-charts@4.2.2/dist/lightweight-charts.standalone.production.js"></script>
```

Provides:
- `LightweightCharts.createChart()` -- creates chart instance
- `.addCandlestickSeries()` -- OHLC candle series
- `.addHistogramSeries()` -- for volume
- `.addLineSeries()` -- for MA500 and other plots
- `.setMarkers()` -- entry/exit arrows
- `.createPriceLine()` -- horizontal SL lines
- `.attachPrimitive()` -- custom primitives (boxes, lines, labels from indicator)

### Rendering Flow

```
  1. User selects trade #N in dropdown
                    |
                    v
  2. tvShowTrade(N) executes
     +-- Reads trade.symbol -> "BTC"
     +-- Reads tvCandlesSorted["BTC"] (pre-processed candles)
     +-- Finds entry_bar and exit_bar in candles
     |
     +-- 3. Create chart
     |   +-- LightweightCharts.createChart(container, options)
     |   |   options = { dark theme, crosshair, timeScale }
     |   |
     |   +-- tvSeries = chart.addCandlestickSeries()
     |   |   tvSeries.setData(allCandles)
     |   |   Colors: white=bullish, black=bearish (B&W style)
     |   |
     |   +-- tvVolSeries = chart.addHistogramSeries()
     |   |   Below candles (scaleMargins: top=0.85)
     |   |
     |   +-- 4. Pine Overlay (if tvPineVisible)
     |   |   +-- PineBoxPrimitive(boxes)     -> rectangles
     |   |   +-- PineLinePrimitive(lines)    -> lines
     |   |   +-- PineLabelPrimitive(labels)  -> labels
     |   |   +-- chart.addLineSeries(MA500)  -> moving average line
     |   |
     |   +-- 5. Trade Markers
     |   |   +-- SL price line (red, dashed)
     |   |   +-- SL final price line (orange, dashed)
     |   |   +-- Entry arrow marker (blue, up or down)
     |   |   +-- Exit arrow marker (green/red, down or up)
     |   |
     |   +-- 6. Zoom to trade area
     |       chart.timeScale().setVisibleLogicalRange(
     |         { from: entryIdx - 40, to: exitIdx + 15 }
     |       )
     |
     +-- 7. Activate toolbars and event listeners
         +-- Keyboard: left/right navigates trades
         +-- Crosshair: shows OHLCV in legend
         +-- ResizeObserver for responsive layout
```

---

## Pine Overlay -- Custom Primitives

lightweight-charts allows registering "primitives" that draw on the
chart's canvas. ArpaBox implements three:

### PineBoxPrimitive

Draws consolidation boxes (BoxEngine, StructureEngine, PivotEngine).

```
Input data (pine_artifacts.json):
{
  "t1": "2024-01-01T10:00:00Z",    <-- left edge (time)
  "t2": "2024-01-01T12:00:00Z",    <-- right edge (time)
  "top": 45150.0,                   <-- top edge (price)
  "bottom": 44900.0,                <-- bottom edge (price)
  "borderColor": "#0000FFCC",       <-- border color (hex+alpha)
  "bgColor": "#0000FF4C",           <-- fill color
  "borderWidth": 1
}

Primitive architecture:
+------------------------------------------------------------+
| PineBoxPrimitive                                            |
|   _items: BoxData[]           <-- original data (t1,t2)     |
|   _chart: Chart ref           <-- connected in attached()   |
|   _series: Series ref         <-- for priceToCoordinate     |
|   _paneViews: [PineBoxView]   <-- single view               |
|                                                             |
| PineBoxView.update()                                        |
|   For each box in _items:                                   |
|   +-- x1 = timeScale.timeToCoordinate(t1)  -> pixels       |
|   +-- x2 = timeScale.timeToCoordinate(t2)  -> pixels       |
|   +-- y1 = series.priceToCoordinate(top)   -> pixels       |
|   +-- y2 = series.priceToCoordinate(bottom) -> pixels      |
|   If any is null -> skip (outside viewport)                 |
|                                                             |
| PineBoxView.renderer() -> PineBoxRenderer                   |
|                                                             |
| PineBoxRenderer.draw(target)                                |
|   target.useBitmapCoordinateSpace(scope => {                |
|     ctx = scope.context  <-- canvas 2D context              |
|     hr = scope.horizontalPixelRatio                         |
|     vr = scope.verticalPixelRatio                           |
|     For each box:                                           |
|     +-- lx = Math.min(x1, x2) * hr                         |
|     +-- rx = Math.max(x1, x2) * hr                         |
|     +-- ty = Math.min(y1, y2) * vr                          |
|     +-- by = Math.max(y1, y2) * vr                          |
|     +-- ctx.fillRect(lx, ty, w, h)    <-- fill              |
|     +-- ctx.strokeRect(lx, ty, w, h)  <-- border            |
|   })                                                        |
|   zOrder: 'bottom'  <-- drawn below candles                 |
+------------------------------------------------------------+
```

### PineLinePrimitive

Draws indicator lines (confirmation level, links between pivots,
AB levels from PivotEngine).

```
Data: { t1, y1, t2, y2, color, style, width }
Styles: solid | dashed | dotted
zOrder: 'normal' (above boxes, below labels)
```

### PineLabelPrimitive

Text labels (pivot names: HH, HL, LH, LL, etc.)

```
Data: { t, y, text, color, textcolor, style }
Styles: label_up (text above point), label_down (below)
zOrder: 'top'
```

---

## Embedded Data Formats in charts.html

### tvCandles (candles per symbol)

```javascript
const tvCandles = {
  "BTC": [
    {"t":"2024-01-01T10:00:00Z", "o":45000, "h":45150, "l":44900, "c":45050, "v":1200},
    {"t":"2024-01-01T11:00:00Z", "o":45050, "h":45200, "l":45000, "c":45100, "v":1500}
  ],
  "GOLD": [...]
};
```

Pre-processed on load into `tvCandlesSorted[sym]`:
- Detect if intraday (multiple candles in one day)
- Convert timestamps: `"YYYY-MM-DD"` (daily) or Unix sec (intraday)
- Sort ascending, remove duplicates
- Separate into OHLC data and volume data

### tvTrades (enriched trades)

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

### tvPine (indicator artifacts per symbol)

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

### tvPineSettings (indicator configuration)

```javascript
const tvPineSettings = {
  "indicator": "Arpa Box Indicator v4",
  "inputs": [
    {
      "key": "Box Engine::Enable",
      "var": "i_bxEnabled",
      "title": "Enable",
      "type": "bool",
      "value": true,
      "group": "Box Engine"
    },
    {
      "key": "Box Engine::Swing Lookback",
      "var": "i_bxLookback",
      "title": "Swing Lookback",
      "type": "int",
      "value": 1,
      "min": 1, "max": 100,
      "group": "Box Engine"
    },
    {
      "key": "Box Engine::Confirm Ratio",
      "var": "i_bxConfirmRatio",
      "title": "Confirm Ratio",
      "type": "float",
      "value": 0.5,
      "min": 0, "max": 1, "step": 0.05,
      "group": "Box Engine"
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

TradeViewer includes drawing tools that operate on a transparent
`<canvas>` overlaid on the chart.

| Tool | Icon | What It Draws |
|---|---|---|
| Select | crosshair | Select/move existing objects |
| Trendline | / | Line between two points (price, time) |
| H-Line | -- | Horizontal price line |
| Rectangle | rect | Zone rectangle |
| Measure | ruler | Ruler: price delta, %, bars, duration |
| Long Op | up-tri | Long trade simulation (entry->SL->TP) |
| Short Op | dn-tri | Short trade simulation |
| Undo/Redo | undo/redo | Undo / redo |
| Clear | X | Delete all drawings |
| Screenshot | camera | Capture chart + drawings as PNG |

**Shortcuts:**
- `Esc` -- Deselect tool
- `Ctrl+Z` -- Undo
- `Ctrl+Shift+Z` -- Redo
- `Left` `Right` -- Previous / next trade
- `Del` -- Delete selected drawing

Drawings are saved in `tvDrawingsByTrade[tradeIdx]` and persist when
navigating between trades during the session.

---

## Time Conversion

lightweight-charts expects timestamps in two formats depending on data type:

| Type | Format | Example |
|---|---|---|
| Daily | `"YYYY-MM-DD"` string | `"2024-01-15"` |
| Intraday | Unix seconds (number) | `1705305600` |

The `isoToChartTime()` function converts:

```javascript
function isoToChartTime(iso, intraday) {
  if (!iso) return null;
  if (intraday) return Math.floor(new Date(iso).getTime() / 1000);
  return iso.substring(0, 10);  // "2024-01-15T10:00:00Z" -> "2024-01-15"
}
```

Intraday detection is automatic: if in the first 50 candles there are two
with the same date (`substring(0,10)`), it is intraday.

---

## How Boxes Reach the Chart -- Detailed Flow

```
1. Pine Script (BoxEngine.pine)
   box.new(time[lb], top, time, bot, xloc=xloc.bar_time)
   box.set_right(bx, time)
   box.set_bgcolor(bx, BX_CONFIRM_COLOR)
                |
                v  (pines2pine merger)
2. ArpaBox_Indicator.pine (merged)
   Same code, prefixes: bx_, bb_, st_, pv_
                |
                v  (pine2py transpiler)
3. ArpaBox_Indicator.py (generated Python)
   rt.box_new(bx_startIdx, bx_top, time, bx_bottom,
              border_color=bxCol, bgcolor=bxCol, xloc=rt.xloc.bar_time)
   rt.box_set_right(bx_boxDraw, time)
                |
                v  (PineEngine.run)
4. PineRuntime.boxes: list[BoxArtifact]
   BoxArtifact(id=7, left="2024-01-05T10:00:00Z",
               right="2024-01-05T18:00:00Z",
               top=45150, bottom=44900,
               border_color="#0000FFCC", bgcolor="#0000FF4C",
               xloc="bar_time")
                |
                v  (_save_pine_artifacts)
5. pine_artifacts.json
   {"boxes": [{"t1":"2024-01-05T10:00:00Z", "t2":"...",
               "top":45150, "bottom":44900,
               "borderColor":"#0000FFCC", "bgColor":"#0000FF4C"}]}
                |
                v  (visualize.py -> _build_html)
6. Embedded in charts.html as JS:
   const tvPine = {"BTC": {"boxes": [...], ...}};
                |
                v  (tvShowTrade -> Pine overlay)
7. const pineBoxData = boxes.map(bx => ({
     t1: isoToChartTime(bx.t1, intraday),
     t2: isoToChartTime(bx.t2, intraday),
     top: bx.top, bottom: bx.bottom,
     bgColor: bx.bgColor, borderColor: bx.borderColor
   }));
   const p = new PineBoxPrimitive(pineBoxData);
   tvSeries.attachPrimitive(p);
                |
                v  (lightweight-charts render loop)
8. PineBoxView.update() converts to pixel coordinates
   PineBoxRenderer.draw() paints ctx.fillRect + ctx.strokeRect
   -> Box visible on the candle chart
```

---

## Key Files Reference

| File | Purpose | Lines |
|---|---|---|
| [runner.py](../../scripts/core/arpabox/backtest/runner.py) | Orchestrates complete pipeline | ~400 |
| [visualize.py](../../scripts/core/arpabox/backtest/visualize.py) | Generates charts.html | ~3000 |
| [report.py](../../scripts/core/arpabox/backtest/report.py) | Generates trades.jsonl + summary.json + .md | ~300 |
| [types.py](../../scripts/core/arpabox/backtest/types.py) | Trade, BacktestResult | ~50 |
| [pine_engine.py](../../scripts/tools/pine2py/pine_engine.py) | Engine that executes generated .py | ~200 |
| [runtime.py](../../scripts/tools/pine2py/runtime.py) | PineRuntime, BoxArtifact, feed_bar | ~950 |
| [codegen.py](../../scripts/tools/pine2py/codegen.py) | Transpiles Pine AST -> Python | ~800 |
| [ArpaBox_Indicator.py](../../scripts/pines/py/ArpaBox_Indicator.py) | Generated indicator (auto) | ~1500 |
