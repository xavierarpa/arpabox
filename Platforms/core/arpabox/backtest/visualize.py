"""Generate interactive HTML charts from backtest results.

Uses Chart.js via CDN — no Python dependencies needed.
Reads trades.jsonl + summary.json and produces a self-contained HTML file.
"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any


def generate_visual_report(run_dir: Path) -> Path | None:
    """Create ``charts.html`` from a backtest run directory.

    Expects ``trades.jsonl`` and ``summary.json`` at *run_dir*.
    Returns the path to the HTML file, or *None* if data is missing.
    """
    trades_path = run_dir / "trades.jsonl"
    summary_path = run_dir / "summary.json"

    if not trades_path.exists() or not summary_path.exists():
        return None

    trades: list[dict[str, Any]] = []
    with open(trades_path) as f:
        for line in f:
            line = line.strip()
            if line:
                trades.append(json.loads(line))

    with open(summary_path) as f:
        summary = json.load(f)

    # Leer velas por símbolo para el visor de trades
    candles_by_symbol: dict[str, list[dict[str, Any]]] = {}
    boxes_by_symbol: dict[str, list[dict[str, Any]]] = {}
    ma500_by_symbol: dict[str, list[float | None]] = {}
    pine_by_symbol: dict[str, dict[str, Any]] = {}
    pine_settings: dict[str, Any] = {}
    for child in sorted(run_dir.iterdir()):
        if child.is_dir():
            candles_file = child / "candles.json"
            if candles_file.exists():
                with open(candles_file) as f:
                    candles_by_symbol[child.name] = json.load(f)
            boxes_file = child / "boxes.json"
            if boxes_file.exists():
                with open(boxes_file) as f:
                    boxes_by_symbol[child.name] = json.load(f)
            ma500_file = child / "ma500.json"
            if ma500_file.exists():
                with open(ma500_file) as f:
                    ma500_by_symbol[child.name] = json.load(f)
            pine_file = child / "pine_artifacts.json"
            if pine_file.exists():
                with open(pine_file) as f:
                    pine_by_symbol[child.name] = json.load(f)
            # Settings compartido — leer una sola vez
            if not pine_settings:
                settings_file = child / "pine_settings.json"
                if settings_file.exists():
                    with open(settings_file) as f:
                        pine_settings = json.load(f)

    html = _build_html(trades, summary, run_dir.name, candles_by_symbol,
                       boxes_by_symbol, ma500_by_symbol, pine_by_symbol,
                       pine_settings)
    out = run_dir / "charts.html"
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)

    return out


def _build_html(
    trades: list[dict[str, Any]],
    summary: dict[str, Any],
    run_name: str,
    candles_by_symbol: dict[str, list[dict[str, Any]]] | None = None,
    boxes_by_symbol: dict[str, list[dict[str, Any]]] | None = None,
    ma500_by_symbol: dict[str, list[float | None]] | None = None,
    pine_by_symbol: dict[str, dict[str, Any]] | None = None,
    pine_settings: dict[str, Any] | None = None,
) -> str:
    """Build self-contained HTML with Chart.js charts."""

    # --- Prepare data series ---
    # Equity curve (cumulative P&L)
    initial = summary.get("initial_capital_per_instrument") or summary.get("initial_capital", 10_000)
    equity = [initial]
    for t in trades:
        equity.append(round(equity[-1] + t["pnl"], 2))

    # P&L per trade
    pnl_values = [round(t["pnl"], 2) for t in trades]
    pnl_colors = ["#22c55e" if p > 0 else "#ef4444" if p < 0 else "#666666" for p in pnl_values]
    trade_labels = [f"#{i+1} {t['symbol']}" for i, t in enumerate(trades)]

    # P&L by symbol
    sym_pnl: dict[str, float] = {}
    sym_wins: dict[str, int] = {}
    sym_losses: dict[str, int] = {}
    sym_trades: dict[str, int] = {}
    for t in trades:
        s = t["symbol"]
        sym_pnl[s] = round(sym_pnl.get(s, 0) + t["pnl"], 2)
        sym_trades[s] = sym_trades.get(s, 0) + 1
        if t["pnl"] > 0:
            sym_wins[s] = sym_wins.get(s, 0) + 1
        elif t["pnl"] < 0:
            sym_losses[s] = sym_losses.get(s, 0) + 1

    symbols = sorted(sym_pnl.keys())
    sym_pnl_values = [sym_pnl[s] for s in symbols]
    sym_pnl_colors = ["#22c55e" if v > 0 else "#ef4444" if v < 0 else "#666666" for v in sym_pnl_values]
    sym_win_values = [sym_wins.get(s, 0) for s in symbols]
    sym_loss_values = [sym_losses.get(s, 0) for s in symbols]

    # Win/Loss/BE counts
    total_wins = sum(1 for t in trades if t["pnl"] > 0)
    total_losses = sum(1 for t in trades if t["pnl"] < 0)
    total_be = sum(1 for t in trades if t["pnl"] == 0)

    # Trade durations (bars held)
    durations = [t.get("exit_bar", 0) - t.get("entry_bar", 0) for t in trades]
    dur_colors = ["#22c55e" if trades[i]["pnl"] > 0 else "#ef4444" if trades[i]["pnl"] < 0 else "#666666" for i in range(len(trades))]

    # R-multiples
    r_values = [round(t.get("r_multiple", 0), 2) for t in trades]
    r_colors = ["#22c55e" if r > 0 else "#ef4444" if r < 0 else "#666666" for r in r_values]

    # MAE / MFE
    mae_values = [round(t.get("mae", 0), 2) for t in trades]
    mfe_values = [round(t.get("mfe", 0), 2) for t in trades]

    # MAE vs MFE scatter data
    scatter_data = []
    for t in trades:
        mae_abs = abs(round(t.get("mae", 0), 2))
        mfe_abs = round(t.get("mfe", 0), 2)
        pnl = t.get("pnl", 0)
        color = "#22c55e" if pnl > 0 else "#ef4444" if pnl < 0 else "#666666"
        sym = t.get("symbol", "?")
        r_mult = round(t.get("r_multiple", 0), 2)
        scatter_data.append({"x": mae_abs, "y": mfe_abs, "color": color, "label": f"#{len(scatter_data)+1} {sym} R:{r_mult}"})

    # BE / Trail counts
    be_count = sum(1 for t in trades if t.get("sl_moved_be"))
    trail_count = sum(1 for t in trades if t.get("sl_trailed"))
    avg_bars = round(sum(durations) / len(durations), 1) if durations else 0
    avg_r = round(sum(r_values) / len(r_values), 2) if r_values else 0

    # Metrics
    m = summary.get("metrics", {})

    # Gantt data
    gantt_entries = []
    for i, t in enumerate(trades):
        et = t.get("entry_time", "")
        xt = t.get("exit_time", "")
        if et and xt:
            gantt_entries.append({
                "label": f"#{i+1} {t['symbol']}",
                "entry": et,
                "exit": xt,
                "pnl": round(t["pnl"], 2),
                "duration": _fmt_duration(et, xt),
            })
    gantt_height = max(200, len(gantt_entries) * 36 + 60)

    # --- Trade Viewer (candlestick) data ---
    has_candles = bool(candles_by_symbol)
    candles_json = json.dumps(candles_by_symbol) if has_candles else "{}"
    boxes_json = json.dumps(boxes_by_symbol or {})
    ma500_json = json.dumps(ma500_by_symbol or {})
    pine_json = json.dumps(pine_by_symbol or {})
    pine_settings_json = json.dumps(pine_settings or {})
    # Datos de trades enriquecidos para el visor
    tv_trades = []
    for i, t in enumerate(trades):
        pnl_val = t["pnl"]
        r_val = t.get("r_multiple", 0)
        dir_label = "LONG" if t["direction"] == "BULLISH" else "SHORT"
        pnl_str = f"{pnl_val:+.2f}" if pnl_val != 0 else "BE"
        tv_trades.append({
            "idx": i,
            "symbol": t["symbol"],
            "direction": t["direction"],
            "entry": t["entry"],
            "sl": t.get("sl", t.get("sl_final", 0)),
            "sl_final": t.get("sl_final", t.get("sl", 0)),
            "exit": t["exit"],
            "entry_bar": t.get("entry_bar", 0),
            "exit_bar": t.get("exit_bar", 0),
            "entry_time": t.get("entry_time", ""),
            "exit_time": t.get("exit_time", ""),
            "box_top": t.get("box_top", 0),
            "box_bottom": t.get("box_bottom", 0),
            "pnl": pnl_val,
            "r_multiple": round(r_val, 2),
            "label": f"#{i+1} {t['symbol']} {dir_label} {pnl_str} ({r_val:+.2f}R)",
        })
    tv_trades_json = json.dumps(tv_trades)

    trade_viewer_html = ""
    trade_viewer_js = ""
    if has_candles and trades:
        # Opciones del dropdown
        options_html = ''
        for tv in tv_trades:
            options_html += f'      <option value="{tv["idx"]}">{tv["label"]}</option>\n'

        trade_viewer_html = f"""
<!-- Trade Viewer (Candlestick) -->
<div class="card wide" style="margin-bottom:24px;">
  <h2><span class="tip" data-tip="Interactive candlestick chart — scroll, zoom with mouse wheel, navigate trades with ← →">Trade Viewer</span></h2>
  <div class="tv-toolbar">
    <select class="tv-select" id="tvSelect" onchange="tvShowTrade(this.value)">
      {options_html}
    </select>
    <div class="tv-nav-toolbar" id="tvNavToolbar" style="display:none;">
      <button class="tv-draw-btn" onclick="tvPrevTrade()" title="Previous trade (←)">◀ Prev</button>
      <button class="tv-draw-btn" onclick="tvNextTrade()" title="Next trade (→)">▶ Next</button>
      <div class="tv-draw-sep"></div>
      <button class="tv-draw-btn" onclick="tvFitTrade()" title="Zoom to trade area">⊞ Fit Trade</button>
      <button class="tv-draw-btn" onclick="tvFitAll()" title="Show all candles">⊟ Fit All</button>
      <div class="tv-draw-sep tv-pine-only" style="display:none"></div>
      <button class="tv-draw-btn tv-pine-toggle tv-pine-only" id="tvPineToggle" onclick="tvTogglePine()" title="Toggle Pine indicator overlay" style="display:none">🔵 Pine</button>
      <button class="tv-draw-btn tv-pine-only" id="tvPineSettingsBtn" onclick="tvOpenPineSettings()" title="Pine indicator settings" style="display:none">⚙</button>
    </div>
  </div>
  <div class="tv-info" id="tvInfo"></div>
  <div id="tvOhlcLegend" class="tv-ohlc-legend"></div>
  <div class="tv-workspace" id="tvWorkspace">
    <div class="tv-left-rail" id="tvLeftRail" style="display:none;">
      <button class="tv-tool-btn active" data-tool="" onclick="tvSetDrawTool(null)" title="Select (Esc)">✛</button>
      <div class="tv-rail-sep"></div>
      <button class="tv-tool-btn" data-tool="trendline" onclick="tvSetDrawTool('trendline')" title="Trendline">／</button>
      <button class="tv-tool-btn" data-tool="hline" onclick="tvSetDrawTool('hline')" title="Horizontal Line">―</button>
      <div class="tv-rail-sep"></div>
      <button class="tv-tool-btn" data-tool="box" onclick="tvSetDrawTool('box')" title="Rectangle">▭</button>
      <div class="tv-rail-sep"></div>
      <button class="tv-tool-btn" data-tool="metric" onclick="tvSetDrawTool('metric')" title="Measure (price, %, bars, time)">📐</button>
      <div class="tv-rail-sep"></div>
      <button class="tv-tool-btn" onclick="tvUndoDrawing()" title="Undo (Ctrl+Z)">↩</button>
      <button class="tv-tool-btn" onclick="tvRedoDrawing()" title="Redo (Ctrl+Shift+Z)">↪</button>
      <button class="tv-tool-btn tv-tool-danger" onclick="tvClearDrawings()" title="Clear all">✕</button>
      <div class="tv-rail-sep"></div>
      <button class="tv-tool-btn" onclick="tvScreenshot()" title="Screenshot">📷</button>
    </div>
    <div class="tv-main-area">
      <div id="tradeViewerChart">
        <div class="tv-empty">Select a trade from the dropdown to view its candlestick chart.</div>
      </div>
    </div>
    <aside class="tv-objects-panel" id="tvObjectsPanel" style="display:none;">
      <div class="tv-objects-header">
        <span>Objects</span>
        <div class="tv-objects-actions">
          <button onclick="tvToggleAllDrawings()" title="Toggle all visibility">👁</button>
          <button onclick="tvClearDrawings()" title="Delete all">🗑</button>
        </div>
      </div>
      <div class="tv-objects-list" id="tvObjectsList">
        <div class="tv-obj-empty">No drawings yet</div>
      </div>
    </aside>
  </div>
</div>
<!-- Pine Settings Modal -->
<div class="pine-modal-overlay" id="pineModalOverlay" onclick="tvClosePineSettings(event)">
  <div class="pine-modal" onclick="event.stopPropagation()">
    <div class="pine-modal-header">
      <span class="pine-modal-title" id="pineModalTitle">Pine Settings</span>
      <button class="pine-modal-close" onclick="tvClosePineSettings()">&times;</button>
    </div>
    <div class="pine-modal-tabs">
      <button class="pine-tab active" onclick="tvPineTab('inputs',this)">Inputs</button>
      <button class="pine-tab" onclick="tvPineTab('styles',this)">Styles</button>
    </div>
    <div class="pine-modal-body" id="pineModalBody"></div>
    <div class="pine-modal-footer">
      <span class="pine-modal-hint">Read-only — re-run backtest to apply changes</span>
    </div>
  </div>
</div>
"""
        trade_viewer_js = f"""
// --- Trade Viewer (lightweight-charts) ---
const tvCandles = {candles_json};
const tvTrades = {tv_trades_json};
const tvBoxes = {boxes_json};
const tvMA500 = {ma500_json};
const tvPine = {pine_json};
const tvPineSettings = {pine_settings_json};
let tvPineVisible = Object.keys(tvPine).length > 0;
let tvPinePrimitives = [];  // refs para toggle
let tvChart = null;
let tvSeries = null;
let tvVolSeries = null;
let tvMaSeries = null;
let tvResizeObs = null;
let tvCurrentIdx = -1;
let tvCurrentAllCandles = null;
let tvCurrentIntraday = false;
let tvTradeEntryIdx = -1;
let tvTradeExitIdx = -1;

// Detectar si un array de velas es intradía (más de una vela comparte la misma fecha)
function tvIsIntraday(candles) {{
  if (!candles || candles.length < 2) return false;
  const days = new Set();
  for (let i = 0; i < Math.min(candles.length, 50); i++) {{
    const d = candles[i].t ? candles[i].t.substring(0, 10) : '';
    if (days.has(d)) return true;
    days.add(d);
  }}
  return false;
}}

// Convertir ISO a formato lightweight-charts: 'YYYY-MM-DD' para daily, Unix seconds para intradía
function isoToChartTime(iso, intraday) {{
  if (!iso) return null;
  if (intraday) {{
    return Math.floor(new Date(iso).getTime() / 1000);
  }}
  return iso.substring(0, 10);
}}

// Pre-procesar velas por símbolo: convertir a formato chart, ordenar ascendente, eliminar duplicados
const tvCandlesSorted = {{}};
const tvVolBySym = {{}};
const tvSymIntraday = {{}};
for (const sym of Object.keys(tvCandles)) {{
  const intraday = tvIsIntraday(tvCandles[sym]);
  tvSymIntraday[sym] = intraday;
  const mapped = tvCandles[sym]
    .map(c => ({{ time: isoToChartTime(c.t, intraday), open: c.o, high: c.h, low: c.l, close: c.c, volume: c.v || 0 }}))
    .filter(c => c.time != null && c.open != null && c.high != null && c.low != null && c.close != null);
  mapped.sort((a, b) => a.time < b.time ? -1 : a.time > b.time ? 1 : 0);
  const seen = new Set();
  const deduped = mapped.filter(c => {{
    if (seen.has(c.time)) return false;
    seen.add(c.time);
    return true;
  }});
  tvCandlesSorted[sym] = deduped.map(c => ({{ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }}));
  tvVolBySym[sym] = deduped.map(c => ({{
    time: c.time,
    value: c.volume,
    color: c.close >= c.open ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)',
  }}));
}}

function tvFindBarIndex(data, isoTime, intraday) {{
  const t = isoToChartTime(isoTime, intraday);
  if (t == null) return -1;
  for (let i = 0; i < data.length; i++) {{
    if (data[i].time === t) return i;
  }}
  // Fallback: barra más cercana
  let best = -1, bestDiff = Infinity;
  if (intraday) {{
    for (let i = 0; i < data.length; i++) {{
      const diff = Math.abs(data[i].time - t);
      if (diff < bestDiff) {{ bestDiff = diff; best = i; }}
    }}
  }} else {{
    for (let i = 0; i < data.length; i++) {{
      const diff = Math.abs(new Date(data[i].time).getTime() - new Date(t).getTime());
      if (diff < bestDiff) {{ bestDiff = diff; best = i; }}
    }}
  }}
  return best;
}}

// --- Navigation ---
function tvPrevTrade() {{
  const sel = document.getElementById('tvSelect');
  const cur = parseInt(sel.value);
  if (cur > 0) {{ sel.value = cur - 1; tvShowTrade(cur - 1); }}
  else if (cur < 0 && tvTrades.length > 0) {{ sel.value = 0; tvShowTrade(0); }}
}}
function tvNextTrade() {{
  const sel = document.getElementById('tvSelect');
  const cur = parseInt(sel.value);
  if (cur < tvTrades.length - 1) {{ sel.value = cur + 1; tvShowTrade(cur + 1); }}
}}
function tvFitTrade() {{
  if (!tvChart || !tvCurrentAllCandles || tvTradeEntryIdx < 0) return;
  const margin = 40;
  const tailMargin = Math.max(15, Math.round(margin / 3));
  const start = Math.max(0, Math.min(tvTradeEntryIdx, tvTradeExitIdx >= 0 ? tvTradeExitIdx : tvTradeEntryIdx) - margin);
  const end = Math.min(tvCurrentAllCandles.length - 1, Math.max(tvTradeEntryIdx, tvTradeExitIdx >= 0 ? tvTradeExitIdx : tvTradeEntryIdx) + tailMargin);
  tvChart.timeScale().setVisibleLogicalRange({{ from: start, to: end }});
}}
function tvFitAll() {{
  if (!tvChart) return;
  tvChart.timeScale().fitContent();
}}

function tvScreenshot() {{
  if (!tvChart) return;
  const baseCanvas = tvChart.takeScreenshot();
  const out = document.createElement('canvas');
  out.width = baseCanvas.width;
  out.height = baseCanvas.height;
  const ctx = out.getContext('2d');
  ctx.drawImage(baseCanvas, 0, 0);
  if (tvDrawCanvas) {{
    ctx.drawImage(tvDrawCanvas, 0, 0, out.width, out.height);
  }}
  const link = document.createElement('a');
  const sel = document.getElementById('tvSelect');
  const tradeName = sel && sel.selectedIndex >= 0
    ? sel.options[sel.selectedIndex].text.replace(/[^a-zA-Z0-9_-]/g, '_')
    : 'trade';
  link.download = 'ArpaBox_' + tradeName + '.png';
  link.href = out.toDataURL('image/png');
  link.click();
}}

// --- Pine indicator toggle ---
function tvTogglePine() {{
  tvPineVisible = !tvPineVisible;
  const btn = document.getElementById('tvPineToggle');
  if (btn) {{ btn.classList.toggle('tv-pine-off', !tvPineVisible); btn.textContent = tvPineVisible ? '🔵 Pine' : '⚫ Pine'; }}
  // Re-render current trade to attach/detach primitives
  if (tvCurrentIdx >= 0) tvShowTrade(tvCurrentIdx);
}}

// --- Pine Settings Modal ---
function tvOpenPineSettings() {{
  const overlay = document.getElementById('pineModalOverlay');
  if (!overlay) return;
  const title = document.getElementById('pineModalTitle');
  if (title) title.textContent = (tvPineSettings.indicator || 'Pine') + ' — Settings';
  tvPineTab('inputs', document.querySelector('.pine-tab'));
  overlay.classList.add('open');
}}

function tvClosePineSettings(evt) {{
  if (evt && evt.target !== evt.currentTarget) return;
  const overlay = document.getElementById('pineModalOverlay');
  if (overlay) overlay.classList.remove('open');
}}

function tvPineTab(tab, btnEl) {{
  document.querySelectorAll('.pine-tab').forEach(t => t.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  const body = document.getElementById('pineModalBody');
  if (!body) return;

  if (tab === 'inputs') {{
    const inputs = tvPineSettings.inputs || [];
    if (!inputs.length) {{ body.innerHTML = '<div style="color:#666;padding:20px;text-align:center;">No inputs defined</div>'; return; }}
    // Agrupar por group
    const groups = {{}};
    inputs.forEach(inp => {{
      const g = inp.group || 'General';
      if (!groups[g]) groups[g] = [];
      groups[g].push(inp);
    }});
    let html = '';
    for (const [gname, items] of Object.entries(groups)) {{
      html += '<div class="pine-group"><div class="pine-group-title">' + tvEscHtml(gname) + '</div>';
      items.forEach(inp => {{
        html += '<div class="pine-row"><span class="pine-row-label">' + tvEscHtml(inp.title || inp.var) + '</span><span class="pine-row-value">';
        if (inp.type === 'bool') {{
          html += '<input type="checkbox"' + (inp.value ? ' checked' : '') + ' disabled>';
        }} else if (inp.type === 'int' || inp.type === 'float') {{
          html += '<input type="number" value="' + inp.value + '"' + (inp.min != null ? ' min="'+inp.min+'"' : '') + (inp.max != null ? ' max="'+inp.max+'"' : '') + (inp.step != null ? ' step="'+inp.step+'"' : '') + ' readonly>';
        }} else if (inp.type === 'string') {{
          html += '<input type="text" value="' + tvEscHtml(String(inp.value)) + '" readonly>';
        }} else {{
          html += tvEscHtml(String(inp.value));
        }}
        html += '</span></div>';
      }});
      html += '</div>';
    }}
    body.innerHTML = html;
  }} else {{
    // Styles tab
    const styles = tvPineSettings.styles || [];
    if (!styles.length) {{ body.innerHTML = '<div style="color:#666;padding:20px;text-align:center;">No styles defined</div>'; return; }}
    let html = '<div class="pine-group"><div class="pine-group-title">Styles</div>';
    styles.forEach(st => {{
      html += '<div class="pine-row"><span class="pine-row-label">' + tvEscHtml(st.name || st.key) + '</span><span class="pine-row-value">';
      if (st.type === 'color') {{
        html += '<span class="pine-color-swatch" style="background:' + tvEscHtml(st.value) + ';"></span><span class="pine-color-hex">' + tvEscHtml(st.value) + '</span>';
      }} else {{
        html += tvEscHtml(String(st.value));
      }}
      html += '</span></div>';
    }});
    html += '</div>';
    body.innerHTML = html;
  }}
}}

function tvEscHtml(s) {{ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }}

// --- Magnet: snap cursor a OHLC de la vela más cercana ---
function tvSnapToCandle(time, cursorPrice) {{
  if (!tvCurrentAllCandles || !tvCurrentAllCandles.length) return null;
  // Buscar la vela cuyo time coincide (el chart ya resuelve el time a la vela más cercana)
  var bar = null;
  for (var i = 0; i < tvCurrentAllCandles.length; i++) {{
    if (tvCurrentAllCandles[i].time === time) {{ bar = tvCurrentAllCandles[i]; break; }}
  }}
  if (!bar) return null;
  // Elegir el nivel OHLC más cercano al cursor
  var levels = [
    {{ price: bar.open, label: 'O' }},
    {{ price: bar.high, label: 'H' }},
    {{ price: bar.low, label: 'L' }},
    {{ price: bar.close, label: 'C' }},
  ];
  var best = levels[0];
  var bestDist = Math.abs(cursorPrice - best.price);
  for (var k = 1; k < levels.length; k++) {{
    var dist = Math.abs(cursorPrice - levels[k].price);
    if (dist < bestDist) {{ bestDist = dist; best = levels[k]; }}
  }}
  return {{ time: time, price: best.price, label: best.label }};
}}

// --- Keyboard shortcuts ---
document.addEventListener('keydown', function(e) {{
  if (e.key === 'Control') {{ tvMagnetActive = true; tvScheduleRedraw(); return; }}
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
  if (e.ctrlKey && e.shiftKey && e.key === 'Z') {{ e.preventDefault(); tvRedoDrawing(); return; }}
  if (e.ctrlKey && e.key === 'z') {{ e.preventDefault(); tvUndoDrawing(); return; }}
  if (e.key === 'Delete' && tvSelectedId) {{ e.preventDefault(); tvDeleteDrawing(tvSelectedId); return; }}
  if (e.key === 'ArrowLeft') {{ e.preventDefault(); tvPrevTrade(); }}
  else if (e.key === 'ArrowRight') {{ e.preventDefault(); tvNextTrade(); }}
  else if (e.key === 'Escape') {{
    if (tvSelectedId) {{ tvDeselectAll(); }}
    else {{ tvSetDrawTool(null); }}
  }}
}});
document.addEventListener('keyup', function(e) {{
  if (e.key === 'Control') {{ tvMagnetActive = false; tvMagnetSnap = null; tvScheduleRedraw(); }}
}});

// --- OHLCV legend ---
function tvUpdateOhlcLegend(param) {{
  const el = document.getElementById('tvOhlcLegend');
  if (!el || !tvCurrentAllCandles) return;
  let bar = null;
  if (param && param.time) {{
    // Buscar la vela exacta
    for (let i = 0; i < tvCurrentAllCandles.length; i++) {{
      if (tvCurrentAllCandles[i].time === param.time) {{ bar = tvCurrentAllCandles[i]; break; }}
    }}
  }}
  if (!bar && tvCurrentAllCandles.length > 0) {{
    bar = tvCurrentAllCandles[tvCurrentAllCandles.length - 1];
  }}
  if (!bar) {{ el.innerHTML = ''; return; }}
  const up = bar.close >= bar.open;
  const cls = up ? 'positive' : 'negative';
  const prec = bar.open > 100 ? 2 : 5;
  let timeStr = '';
  if (tvCurrentIntraday && typeof bar.time === 'number') {{
    const d = new Date(bar.time * 1000);
    timeStr = d.toISOString().substring(0, 16).replace('T', ' ');
  }} else {{
    timeStr = bar.time;
  }}
  el.innerHTML =
    '<span class="tv-ohlc-time">' + timeStr + '</span>' +
    ' <span class="tv-ohlc-label">O</span><span class="' + cls + '">' + bar.open.toFixed(prec) + '</span>' +
    ' <span class="tv-ohlc-label">H</span><span class="' + cls + '">' + bar.high.toFixed(prec) + '</span>' +
    ' <span class="tv-ohlc-label">L</span><span class="' + cls + '">' + bar.low.toFixed(prec) + '</span>' +
    ' <span class="tv-ohlc-label">C</span><span class="' + cls + '">' + bar.close.toFixed(prec) + '</span>';
}}

// ─── ArpaBox Primitive: dibuja cajas como rectángulos rellenos en el canvas ───
class ArpaBoxPaneRenderer {{
  constructor(data) {{ this._data = data; }}
  draw(target) {{
    target.useBitmapCoordinateSpace(scope => {{
      const d = this._data;
      if (d.x1 == null || d.x2 == null || d.y1 == null || d.y2 == null) return;
      const ctx = scope.context;
      const hr = scope.horizontalPixelRatio;
      const vr = scope.verticalPixelRatio;
      const lx = Math.round(Math.min(d.x1, d.x2) * hr);
      const rx = Math.round(Math.max(d.x1, d.x2) * hr);
      const ty = Math.round(Math.min(d.y1, d.y2) * vr);
      const by = Math.round(Math.max(d.y1, d.y2) * vr);
      const w = rx - lx;
      const h = by - ty;
      if (w <= 0 || h <= 0) return;
      // Relleno sutil (opacidad baja para que no se acumule en cajas solapadas)
      ctx.fillStyle = d.fillColor;
      ctx.fillRect(lx, ty, w, h);
      // Borde superior e inferior (líneas horizontales prominentes)
      ctx.strokeStyle = d.borderColor;
      ctx.lineWidth = Math.max(1, Math.round(1.5 * hr));
      if (d.dashed) ctx.setLineDash([6 * hr, 4 * hr]);
      else ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(lx, ty); ctx.lineTo(rx, ty);  // top
      ctx.moveTo(lx, by); ctx.lineTo(rx, by);  // bottom
      ctx.stroke();
      // Laterales más sutiles
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.moveTo(lx, ty); ctx.lineTo(lx, by);  // left
      ctx.moveTo(rx, ty); ctx.lineTo(rx, by);  // right
      ctx.stroke();
      ctx.globalAlpha = 1.0;
      ctx.setLineDash([]);
      // Línea 50% (mid) — solo CONFIRMED
      if (d.midY != null) {{
        const my = Math.round(d.midY * vr);
        ctx.strokeStyle = d.midColor;
        ctx.lineWidth = Math.max(1, Math.round(1 * hr));
        ctx.setLineDash([4 * hr, 3 * hr]);
        ctx.beginPath();
        ctx.moveTo(lx, my);
        ctx.lineTo(rx, my);
        ctx.stroke();
        ctx.setLineDash([]);
      }}
      // Label fase (esquina superior izquierda, solo si hay espacio)
      if (d.label && w > 60 * hr) {{
        ctx.font = 'bold ' + Math.round(9 * vr) + 'px sans-serif';
        ctx.fillStyle = d.borderColor;
        ctx.globalAlpha = 0.8;
        ctx.textBaseline = 'top';
        ctx.fillText(d.label, lx + 4 * hr, ty + 3 * vr);
        ctx.globalAlpha = 1.0;
      }}
    }});
  }}
}}

class ArpaBoxPaneView {{
  constructor(source) {{ this._source = source; this._data = {{}}; }}
  update() {{
    const s = this._source;
    const ts = s._series ? (s._chart ? s._chart.timeScale() : null) : null;
    if (!ts || !s._series) return;
    const x1 = ts.timeToCoordinate(s._t1);
    const x2 = ts.timeToCoordinate(s._t2);
    const y1 = s._series.priceToCoordinate(s._top);
    const y2 = s._series.priceToCoordinate(s._bottom);
    const midY = (s._phase === 'CONFIRMED' && s._mid50 > 0) ? s._series.priceToCoordinate(s._mid50) : null;
    this._data = {{
      x1, x2, y1, y2, midY,
      fillColor: s._fillColor,
      borderColor: s._borderColor,
      midColor: s._midColor,
      dashed: s._dashed,
      label: s._label,
    }};
  }}
  renderer() {{ return new ArpaBoxPaneRenderer(this._data); }}
  zOrder() {{ return 'bottom'; }}
}}

class ArpaBoxPrimitive {{
  constructor(t1, t2, top, bottom, phase, mid50, dir) {{
    this._t1 = t1;
    this._t2 = t2;
    this._top = top;
    this._bottom = bottom;
    this._phase = phase;
    this._mid50 = mid50;
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
    this._paneViews = [new ArpaBoxPaneView(this)];
    // Colores según fase — fill muy sutil, borde prominente
    if (phase === 'BUILDING') {{
      this._fillColor = 'rgba(168,85,247,0.04)';
      this._borderColor = 'rgba(168,85,247,0.7)';
      this._dashed = true;
    }} else if (phase === 'CONFIRMED') {{
      this._fillColor = 'rgba(59,130,246,0.06)';
      this._borderColor = 'rgba(59,130,246,0.9)';
      this._dashed = false;
    }} else {{
      this._fillColor = 'rgba(100,100,100,0.03)';
      this._borderColor = 'rgba(100,100,100,0.4)';
      this._dashed = false;
    }}
    this._midColor = 'rgba(250,204,21,0.6)';
    this._label = phase === 'BUILDING' ? '▫ BUILDING' : phase === 'CONFIRMED' ? '■ CONFIRMED' : '';
    if (dir) this._label += (dir === 'BULLISH' ? ' ▲' : dir === 'BEARISH' ? ' ▼' : '');
  }}
  attached(param) {{
    this._chart = param.chart;
    this._series = param.series;
    this._requestUpdate = param.requestUpdate;
  }}
  detached() {{
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
  }}
  updateAllViews() {{
    this._paneViews.forEach(v => v.update());
  }}
  paneViews() {{
    return this._paneViews;
  }}
}}

// ─── Pine Indicator Primitives (dibuja artefactos del PineEngine) ────────────
class PineBoxRenderer {{
  constructor(data) {{ this._data = data; }}
  draw(target) {{
    target.useBitmapCoordinateSpace(scope => {{
      const ctx = scope.context;
      const hr = scope.horizontalPixelRatio;
      const vr = scope.verticalPixelRatio;
      for (const bx of this._data.items) {{
        const lx = Math.round(Math.min(bx.x1, bx.x2) * hr);
        const rx = Math.round(Math.max(bx.x1, bx.x2) * hr);
        const ty = Math.round(Math.min(bx.y1, bx.y2) * vr);
        const by = Math.round(Math.max(bx.y1, bx.y2) * vr);
        if (rx - lx <= 0 || by - ty <= 0) continue;
        ctx.fillStyle = bx.bgColor;
        ctx.fillRect(lx, ty, rx - lx, by - ty);
        ctx.strokeStyle = bx.borderColor;
        ctx.lineWidth = Math.max(1, Math.round(bx.borderWidth * hr));
        ctx.setLineDash([]);
        ctx.strokeRect(lx, ty, rx - lx, by - ty);
      }}
    }});
  }}
}}

class PineBoxView {{
  constructor(source) {{ this._source = source; this._data = {{ items: [] }}; }}
  update() {{
    const ts = this._source._chart?.timeScale();
    const s = this._source._series;
    if (!ts || !s) return;
    this._data.items = this._source._items.map(bx => ({{
      x1: ts.timeToCoordinate(bx.t1) || 0,
      x2: ts.timeToCoordinate(bx.t2) || 0,
      y1: s.priceToCoordinate(bx.top) || 0,
      y2: s.priceToCoordinate(bx.bottom) || 0,
      bgColor: bx.bgColor,
      borderColor: bx.borderColor,
      borderWidth: bx.borderWidth || 1,
    }})).filter(b => b.x1 !== 0 || b.x2 !== 0);
  }}
  renderer() {{ return new PineBoxRenderer(this._data); }}
  zOrder() {{ return 'bottom'; }}
}}

class PineBoxPrimitive {{
  constructor(items) {{
    this._items = items;
    this._chart = null; this._series = null;
    this._paneViews = [new PineBoxView(this)];
  }}
  attached(p) {{ this._chart = p.chart; this._series = p.series; }}
  detached() {{ this._chart = null; this._series = null; }}
  updateAllViews() {{ this._paneViews.forEach(v => v.update()); }}
  paneViews() {{ return this._paneViews; }}
}}

class PineLineRenderer {{
  constructor(data) {{ this._data = data; }}
  draw(target) {{
    target.useBitmapCoordinateSpace(scope => {{
      const ctx = scope.context;
      const hr = scope.horizontalPixelRatio;
      const vr = scope.verticalPixelRatio;
      for (const ln of this._data.items) {{
        ctx.beginPath();
        ctx.strokeStyle = ln.color;
        ctx.lineWidth = Math.max(1, Math.round(ln.width * hr));
        if (ln.style === 'dashed') ctx.setLineDash([6 * hr, 3 * hr]);
        else if (ln.style === 'dotted') ctx.setLineDash([2 * hr, 2 * hr]);
        else ctx.setLineDash([]);
        ctx.moveTo(Math.round(ln.x1 * hr), Math.round(ln.y1 * vr));
        ctx.lineTo(Math.round(ln.x2 * hr), Math.round(ln.y2 * vr));
        ctx.stroke();
      }}
      ctx.setLineDash([]);
    }});
  }}
}}

class PineLineView {{
  constructor(source) {{ this._source = source; this._data = {{ items: [] }}; }}
  update() {{
    const ts = this._source._chart?.timeScale();
    const s = this._source._series;
    if (!ts || !s) return;
    this._data.items = this._source._items.map(ln => ({{
      x1: ts.timeToCoordinate(ln.t1) || 0,
      y1: s.priceToCoordinate(ln.y1) || 0,
      x2: ts.timeToCoordinate(ln.t2) || 0,
      y2: s.priceToCoordinate(ln.y2) || 0,
      color: ln.color,
      style: ln.style,
      width: ln.width || 1,
    }})).filter(l => l.x1 !== 0 || l.x2 !== 0);
  }}
  renderer() {{ return new PineLineRenderer(this._data); }}
  zOrder() {{ return 'normal'; }}
}}

class PineLinePrimitive {{
  constructor(items) {{
    this._items = items;
    this._chart = null; this._series = null;
    this._paneViews = [new PineLineView(this)];
  }}
  attached(p) {{ this._chart = p.chart; this._series = p.series; }}
  detached() {{ this._chart = null; this._series = null; }}
  updateAllViews() {{ this._paneViews.forEach(v => v.update()); }}
  paneViews() {{ return this._paneViews; }}
}}

class PineLabelRenderer {{
  constructor(data) {{ this._data = data; }}
  draw(target) {{
    target.useBitmapCoordinateSpace(scope => {{
      const ctx = scope.context;
      const hr = scope.horizontalPixelRatio;
      const vr = scope.verticalPixelRatio;
      ctx.textAlign = 'center';
      for (const lb of this._data.items) {{
        if (lb.x === 0) continue;
        const x = Math.round(lb.x * hr);
        const y = Math.round(lb.y * vr);
        const yOff = Math.round((lb.style === 'label_up' ? 12 : -6) * vr);
        ctx.font = 'bold ' + Math.round(9 * vr) + 'px sans-serif';
        ctx.fillStyle = lb.textcolor;
        ctx.fillText(lb.text, x, y + yOff);
        ctx.beginPath();
        ctx.arc(x, y, Math.round(2 * hr), 0, Math.PI * 2);
        ctx.fillStyle = lb.color;
        ctx.fill();
      }}
    }});
  }}
}}

class PineLabelView {{
  constructor(source) {{ this._source = source; this._data = {{ items: [] }}; }}
  update() {{
    const ts = this._source._chart?.timeScale();
    const s = this._source._series;
    if (!ts || !s) return;
    this._data.items = this._source._items.map(lb => ({{
      x: ts.timeToCoordinate(lb.t) || 0,
      y: s.priceToCoordinate(lb.y) || 0,
      text: lb.text,
      color: lb.color,
      textcolor: lb.textcolor,
      style: lb.style,
    }})).filter(l => l.x !== 0);
  }}
  renderer() {{ return new PineLabelRenderer(this._data); }}
  zOrder() {{ return 'top'; }}
}}

class PineLabelPrimitive {{
  constructor(items) {{
    this._items = items;
    this._chart = null; this._series = null;
    this._paneViews = [new PineLabelView(this)];
  }}
  attached(p) {{ this._chart = p.chart; this._series = p.series; }}
  detached() {{ this._chart = null; this._series = null; }}
  updateAllViews() {{ this._paneViews.forEach(v => v.update()); }}
  paneViews() {{ return this._paneViews; }}
}}

function tvShowTrade(idx) {{
  idx = parseInt(idx);
  tvCurrentIdx = idx;
  const container = document.getElementById('tradeViewerChart');
  const infoEl = document.getElementById('tvInfo');
  const ohlcEl = document.getElementById('tvOhlcLegend');

  if (idx < 0 || idx >= tvTrades.length) {{
    if (tvChart) {{ tvChart.remove(); tvChart = null; tvSeries = null; tvVolSeries = null; tvMaSeries = null; }}
    if (tvResizeObs) {{ tvResizeObs.disconnect(); tvResizeObs = null; }}
    tvDrawTool = null; tvDrawStart = null; tvSelectedId = null;
    tvCurrentAllCandles = null; tvTradeEntryIdx = -1; tvTradeExitIdx = -1;
    container.innerHTML = '<div class="tv-empty">Select a trade from the dropdown to view its candlestick chart.</div>';
    infoEl.innerHTML = '';
    if (ohlcEl) ohlcEl.innerHTML = '';
    var ntb = document.getElementById('tvNavToolbar'); if (ntb) ntb.style.display = 'none';
    var lr = document.getElementById('tvLeftRail'); if (lr) lr.style.display = 'none';
    var op = document.getElementById('tvObjectsPanel'); if (op) op.style.display = 'none';
    return;
  }}

  const trade = tvTrades[idx];
  const allCandles = tvCandlesSorted[trade.symbol];
  const allVolume = tvVolBySym[trade.symbol];
  if (!allCandles || !allCandles.length) {{
    container.innerHTML = '<div class="tv-empty">No candle data available for ' + trade.symbol + '.</div>';
    return;
  }}

  // Guardar refs para navegación
  const intraday = tvSymIntraday[trade.symbol] || false;
  tvCurrentAllCandles = allCandles;
  tvCurrentIntraday = intraday;

  // Encontrar posiciones de entry y exit
  const entryIdx = tvFindBarIndex(allCandles, trade.entry_time, intraday);
  const exitIdx = tvFindBarIndex(allCandles, trade.exit_time, intraday);
  tvTradeEntryIdx = entryIdx;
  tvTradeExitIdx = exitIdx;
  if (entryIdx < 0 && exitIdx < 0) {{
    container.innerHTML = '<div class="tv-empty">Could not locate trade candles for ' + trade.symbol + '.</div>';
    return;
  }}

  const tradeStart = Math.min(entryIdx >= 0 ? entryIdx : exitIdx, exitIdx >= 0 ? exitIdx : entryIdx);
  const tradeEnd = Math.max(entryIdx >= 0 ? entryIdx : exitIdx, exitIdx >= 0 ? exitIdx : entryIdx);

  // Mostrar info del trade
  const dirBadge = trade.direction === 'BULLISH'
    ? '<span class="badge badge-long">LONG</span>'
    : '<span class="badge badge-short">SHORT</span>';
  const pnlCls = trade.pnl > 0 ? 'positive' : trade.pnl < 0 ? 'negative' : 'neutral';
  const prec = trade.entry > 100 ? 2 : 5;
  infoEl.innerHTML =
    dirBadge +
    ' <span class="tv-tag">Entry: ' + trade.entry.toFixed(prec) + '</span>' +
    ' <span class="tv-tag">SL: ' + trade.sl.toFixed(prec) + '</span>' +
    ' <span class="tv-tag">Exit: ' + trade.exit.toFixed(prec) + '</span>' +
    ' <span class="tv-tag ' + pnlCls + '">P&L: ' + trade.pnl.toFixed(2) + '</span>' +
    ' <span class="tv-tag">R: ' + trade.r_multiple.toFixed(2) + '</span>' +
    ' <span class="tv-tag">Bars: ' + (tradeEnd - tradeStart) + '</span>' +
    ' <span class="tv-tag" style="color:#666">' + allCandles.length + ' candles</span>';

  // Crear/recrear chart
  if (tvChart) {{ tvChart.remove(); tvChart = null; tvSeries = null; tvVolSeries = null; tvMaSeries = null; }}
  if (tvResizeObs) {{ tvResizeObs.disconnect(); tvResizeObs = null; }}
  Object.keys(tvDrawingsByTrade).forEach(function(k) {{
    tvDrawingsByTrade[k].forEach(function(d) {{ if (d.runtime) d.runtime.priceLine = null; }});
  }});
  tvDrawTool = null; tvDrawStart = null;
  document.querySelectorAll('.tv-tool-btn[data-tool]').forEach(function(b) {{ b.classList.toggle('active', !b.dataset.tool); }});
  container.innerHTML = '';

  tvChart = LightweightCharts.createChart(container, {{
    autoSize: true,
    layout: {{ background: {{ color: '#0a0a0a' }}, textColor: '#999999', fontSize: 11 }},
    grid: {{ vertLines: {{ color: '#1a1a1a' }}, horzLines: {{ color: '#1a1a1a' }} }},
    crosshair: {{
      mode: LightweightCharts.CrosshairMode.Normal,
      vertLine: {{ labelBackgroundColor: '#333333' }},
      horzLine: {{ labelBackgroundColor: '#333333' }},
    }},
    timeScale: {{
      borderColor: '#333333',
      timeVisible: intraday,
      secondsVisible: false,
      rightOffset: 5,
      minBarSpacing: 1,
    }},
    rightPriceScale: {{ borderColor: '#333333' }},
  }});

  // Candlestick series (B&W style)
  tvSeries = tvChart.addCandlestickSeries({{
    upColor: '#ffffff',
    downColor: '#000000',
    borderDownColor: '#ffffff',
    borderUpColor: '#ffffff',
    wickDownColor: '#ffffff',
    wickUpColor: '#ffffff',
  }});
  tvSeries.setData(allCandles);

  // Volume series (histogram debajo)
  const hasVolume = allVolume && allVolume.some(v => v.value > 0);
  if (hasVolume) {{
    tvVolSeries = tvChart.addHistogramSeries({{
      priceFormat: {{ type: 'volume' }},
      priceScaleId: 'vol',
    }});
    tvChart.priceScale('vol').applyOptions({{
      scaleMargins: {{ top: 0.85, bottom: 0 }},
    }});
    tvVolSeries.setData(allVolume);
  }}

  // MA500 line overlay
  const symMA = tvMA500[trade.symbol];
  if (symMA && symMA.length > 0) {{
    tvMaSeries = tvChart.addLineSeries({{
      color: '#f59e0b',
      lineWidth: 2,
      lineStyle: 0,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    }});
    const maLineData = [];
    for (let mi = 0; mi < allCandles.length; mi++) {{
      if (symMA[mi] != null) {{
        maLineData.push({{ time: allCandles[mi].time, value: symMA[mi] }});
      }}
    }}
    tvMaSeries.setData(maLineData);
  }}

  // Pine indicator overlays (boxes, lines, labels del PineEngine)
  tvPinePrimitives = [];
  const symPine = tvPine[trade.symbol];
  const hasPine = !!symPine;
  // Mostrar/ocultar botones Pine
  document.querySelectorAll('.tv-pine-only').forEach(el => el.style.display = hasPine ? 'inline-block' : 'none');
  if (hasPine) {{
    const btnTgl = document.getElementById('tvPineToggle');
    if (btnTgl) {{ btnTgl.classList.toggle('tv-pine-off', !tvPineVisible); btnTgl.textContent = tvPineVisible ? '🔵 Pine' : '⚫ Pine'; }}
  }}
  if (symPine && tvPineVisible) {{
    if (symPine.boxes && symPine.boxes.length > 0) {{
      const pineBoxData = symPine.boxes.map(bx => ({{
        t1: isoToChartTime(bx.t1, intraday),
        t2: isoToChartTime(bx.t2, intraday),
        top: bx.top, bottom: bx.bottom,
        bgColor: bx.bgColor, borderColor: bx.borderColor,
        borderWidth: bx.borderWidth || 1,
      }})).filter(bx => bx.t1 != null && bx.t2 != null);
      if (pineBoxData.length > 0) {{ const p = new PineBoxPrimitive(pineBoxData); tvSeries.attachPrimitive(p); tvPinePrimitives.push(p); }}
    }}
    if (symPine.lines && symPine.lines.length > 0) {{
      const pineLineData = symPine.lines.map(ln => ({{
        t1: isoToChartTime(ln.t1, intraday),
        t2: isoToChartTime(ln.t2, intraday),
        y1: ln.y1, y2: ln.y2,
        color: ln.color, style: ln.style, width: ln.width || 1,
      }})).filter(ln => ln.t1 != null && ln.t2 != null);
      if (pineLineData.length > 0) {{ const p = new PineLinePrimitive(pineLineData); tvSeries.attachPrimitive(p); tvPinePrimitives.push(p); }}
    }}
    if (symPine.labels && symPine.labels.length > 0) {{
      const pineLabelData = symPine.labels.map(lb => ({{
        t: isoToChartTime(lb.t, intraday),
        y: lb.y, text: lb.text,
        color: lb.color, textcolor: lb.textcolor, style: lb.style,
      }})).filter(lb => lb.t != null);
      if (pineLabelData.length > 0) {{ const p = new PineLabelPrimitive(pineLabelData); tvSeries.attachPrimitive(p); tvPinePrimitives.push(p); }}
    }}
  }} else if (!symPine) {{
    // Fallback: ArpaBox boxes (legacy) si no hay Pine artifacts
    const symBoxes = tvBoxes[trade.symbol];
    if (symBoxes && symBoxes.length > 0) {{
      for (let bi = 0; bi < symBoxes.length; bi++) {{
        const bx = symBoxes[bi];
        const bxStart = bx.start;
        const bxEnd = bx.end >= 0 ? bx.end : allCandles.length - 1;
        if (bxEnd < 0 || bxStart >= allCandles.length) continue;
        const s = Math.max(0, bxStart);
        const e = Math.min(allCandles.length - 1, bxEnd);
        if (s > e) continue;
        const t1 = allCandles[s].time;
        const t2 = allCandles[e].time;
        const prim = new ArpaBoxPrimitive(t1, t2, bx.top, bx.bottom, bx.phase, bx.mid50 || 0, bx.dir || '');
        tvSeries.attachPrimitive(prim);
      }}
    }}
  }}

  // Líneas horizontales: SL, SL final
  if (trade.sl > 0) {{
    tvSeries.createPriceLine({{ price: trade.sl, color: '#ef4444', lineWidth: 1, lineStyle: 2, title: 'SL', axisLabelVisible: true }});
  }}
  if (trade.sl_final > 0 && Math.abs(trade.sl_final - trade.sl) > 1e-6) {{
    tvSeries.createPriceLine({{ price: trade.sl_final, color: '#ff8800', lineWidth: 1, lineStyle: 2, title: 'SL final', axisLabelVisible: true }});
  }}

  // Marcadores de entrada y salida
  const entryTime = isoToChartTime(trade.entry_time, intraday);
  const exitTime = isoToChartTime(trade.exit_time, intraday);
  const markers = [];
  if (entryTime != null) {{
    markers.push({{
      time: entryTime,
      position: trade.direction === 'BULLISH' ? 'belowBar' : 'aboveBar',
      color: '#3b82f6',
      shape: trade.direction === 'BULLISH' ? 'arrowUp' : 'arrowDown',
      text: 'Entry ' + trade.entry.toFixed(prec),
    }});
  }}
  if (exitTime != null) {{
    const exitColor = trade.pnl > 0 ? '#22c55e' : trade.pnl < 0 ? '#ef4444' : '#666666';
    markers.push({{
      time: exitTime,
      position: trade.direction === 'BULLISH' ? 'aboveBar' : 'belowBar',
      color: exitColor,
      shape: trade.direction === 'BULLISH' ? 'arrowDown' : 'arrowUp',
      text: 'Exit ' + trade.exit.toFixed(prec),
    }});
  }}
  markers.sort((a, b) => a.time < b.time ? -1 : a.time > b.time ? 1 : 0);
  tvSeries.setMarkers(markers);

  // Zoom al área del trade — con retry por si autoSize lo resetea
  const margin = 40;
  const tailMargin = Math.max(15, Math.round(margin / 3));
  const visStart = Math.max(0, tradeStart - margin);
  const visEnd = Math.min(allCandles.length - 1, tradeEnd + tailMargin);
  function applyTradeZoom() {{
    if (tvChart) tvChart.timeScale().setVisibleLogicalRange({{ from: visStart, to: visEnd }});
  }}
  requestAnimationFrame(() => {{ applyTradeZoom(); setTimeout(applyTradeZoom, 250); }});

  // OHLCV legend: suscribirse al crosshair
  tvChart.subscribeCrosshairMove(tvUpdateOhlcLegend);
  tvUpdateOhlcLegend(null);

  // Responsive
  tvResizeObs = new ResizeObserver(() => {{
    tvRedrawAll();
  }});
  tvResizeObs.observe(container);

  // Show toolbars
  document.getElementById('tvNavToolbar').style.display = 'flex';
  document.getElementById('tvLeftRail').style.display = 'flex';
  document.getElementById('tvObjectsPanel').style.display = 'flex';

  // Init drawing tools
  tvInitDrawTools();

  // Restore drawings for this trade
  tvSyncPriceLines();
  tvRedrawAll();
  tvRenderObjectsPanel();
}}

// --- Drawing Tools ---
let tvDrawTool = null;
let tvDrawCanvas = null;
let tvDrawCtx = null;
let tvDrawStart = null;
let tvDrawPreview = null;
let tvRightClickBound = false;
let tvAnimFrameId = null;
let tvInteracting = false;
let tvPointerBound = false;

// --- Drawing Object Model ---
let tvDrawingIdSeq = 1;
let tvDrawingsByTrade = {{}};
let tvObjPanelBound = false;

// --- Selection & Drag ---
let tvSelectedId = null;
let tvDragHandle = null; // 'p1','p2','price','body'
let tvDragging = false;
let tvDragJustEnded = false;
let tvDragOrigin = null; // para body drag: offset inicial

// --- Magnet (Ctrl) ---
let tvMagnetActive = false;
let tvMagnetSnap = null; // snap point object for magnet preview

// --- Undo / Redo stacks ---
let tvUndoStacks = {{}}; // por trade: tvUndoStacks[tradeIdx] = [snapshot, ...]
let tvRedoStacks = {{}}; // por trade: tvRedoStacks[tradeIdx] = [snapshot, ...]
var TV_UNDO_MAX = 50;

function tvUndoSnapshot() {{
  // Guardar copia del estado actual de drawings antes de una acción
  var drawings = tvGetCurrentDrawings();
  if (tvCurrentIdx < 0) return;
  if (!tvUndoStacks[tvCurrentIdx]) tvUndoStacks[tvCurrentIdx] = [];
  var stack = tvUndoStacks[tvCurrentIdx];
  // Deep copy sin runtime (no serializable)
  var snap = drawings.map(function(d) {{
    return {{
      id: d.id, type: d.type, name: d.name,
      visible: d.visible, locked: d.locked, selected: d.selected,
      tradeIndex: d.tradeIndex,
      points: JSON.parse(JSON.stringify(d.points)),
      style: JSON.parse(JSON.stringify(d.style)),
    }};
  }});
  stack.push(snap);
  if (stack.length > TV_UNDO_MAX) stack.shift();
  // Nueva acción invalida el redo
  tvRedoStacks[tvCurrentIdx] = [];
}}

function tvUndoPop() {{
  if (tvCurrentIdx < 0) return;
  var stack = tvUndoStacks[tvCurrentIdx];
  if (!stack || !stack.length) return;
  // Guardar estado actual en redo antes de restaurar
  var curDrawings = tvGetCurrentDrawings();
  if (!tvRedoStacks[tvCurrentIdx]) tvRedoStacks[tvCurrentIdx] = [];
  tvRedoStacks[tvCurrentIdx].push(curDrawings.map(function(d) {{
    return {{
      id: d.id, type: d.type, name: d.name,
      visible: d.visible, locked: d.locked, selected: d.selected,
      tradeIndex: d.tradeIndex,
      points: JSON.parse(JSON.stringify(d.points)),
      style: JSON.parse(JSON.stringify(d.style)),
    }};
  }}));
  if (tvRedoStacks[tvCurrentIdx].length > TV_UNDO_MAX) tvRedoStacks[tvCurrentIdx].shift();
  var snap = stack.pop();
  // Limpiar priceLines actuales
  var drawings = tvGetCurrentDrawings();
  for (var i = 0; i < drawings.length; i++) {{
    var d = drawings[i];
    if (d.type === 'hline' && d.runtime && d.runtime.priceLine && tvSeries) {{
      try {{ tvSeries.removePriceLine(d.runtime.priceLine); }} catch(e) {{}}
    }}
  }}
  // Restaurar drawings con runtime vacío
  var restored = snap.map(function(d) {{
    var r = JSON.parse(JSON.stringify(d));
    r.runtime = {{}};
    return r;
  }});
  tvDrawingsByTrade[tvCurrentIdx] = restored;
  tvSelectedId = null;
  // Recrear priceLines para hlines
  tvSyncPriceLines();
  tvRedrawAll();
  tvRenderObjectsPanel();
}}

function tvGetCurrentDrawings() {{
  if (tvCurrentIdx < 0) return [];
  if (!tvDrawingsByTrade[tvCurrentIdx]) tvDrawingsByTrade[tvCurrentIdx] = [];
  return tvDrawingsByTrade[tvCurrentIdx];
}}

function tvIconForType(type) {{
  switch (type) {{
    case 'hline': return '―';
    case 'box': return '▭';
    case 'trendline': return '／';
    case 'metric': return '📐';
    default: return '•';
  }}
}}

// --- Hit-testing & Selection ---
function tvDeselectAll() {{
  tvSelectedId = null;
  tvDragHandle = null;
  tvDragging = false;
  tvDragOrigin = null;
  var container = document.getElementById('tradeViewerChart');
  if (container && !tvDrawTool) container.style.cursor = '';
  tvScheduleRedraw();
  tvRenderObjectsPanel();
}}

function tvSelectDrawing(id) {{
  tvSelectedId = id;
  tvScheduleRedraw();
  tvRenderObjectsPanel();
}}

// Calcula el intervalo entre barras (en segundos de timestamp)
function tvBarInterval() {{
  if (!tvCurrentAllCandles || tvCurrentAllCandles.length < 2) return 86400; // fallback 1 día
  var last = tvCurrentAllCandles[tvCurrentAllCandles.length - 1].time;
  var prev = tvCurrentAllCandles[tvCurrentAllCandles.length - 2].time;
  return last - prev;
}}

// Convierte coordenada X del chart a tiempo, extrapolando más allá de los datos
function tvCoordToTime(x) {{
  var ts = tvChart.timeScale();
  var t = ts.coordinateToTime ? ts.coordinateToTime(x) : null;
  if (t != null) return t;
  if (!tvCurrentAllCandles || !tvCurrentAllCandles.length) return null;
  var logical = ts.coordinateToLogical(x);
  if (logical == null) return null;
  var idx = Math.round(logical);
  // Dentro del rango: devolver tiempo de la vela
  if (idx >= 0 && idx < tvCurrentAllCandles.length) {{
    return tvCurrentAllCandles[idx].time;
  }}
  // Extrapolar: usar intervalo entre barras
  var interval = tvBarInterval();
  if (idx >= tvCurrentAllCandles.length) {{
    return tvCurrentAllCandles[tvCurrentAllCandles.length - 1].time + (idx - tvCurrentAllCandles.length + 1) * interval;
  }}
  return tvCurrentAllCandles[0].time + idx * interval;
}}

// Convierte tiempo a coordenada X, soportando tiempos extrapolados fuera de los datos
function tvTimeToCoord(time) {{
  var ts = tvChart.timeScale();
  var x = ts.timeToCoordinate(time);
  if (x != null) return x;
  // Extrapolar usando logical coordinates
  if (!tvCurrentAllCandles || !tvCurrentAllCandles.length) return null;
  var lastTime = tvCurrentAllCandles[tvCurrentAllCandles.length - 1].time;
  var firstTime = tvCurrentAllCandles[0].time;
  var interval = tvBarInterval();
  var logicalIdx;
  if (time > lastTime) {{
    logicalIdx = tvCurrentAllCandles.length - 1 + (time - lastTime) / interval;
  }} else if (time < firstTime) {{
    logicalIdx = (time - firstTime) / interval;
  }} else {{
    return null;
  }}
  var coord = ts.logicalToCoordinate(logicalIdx);
  if (coord != null) return coord;
  // Fallback: extrapolar linealmente desde dos puntos de referencia conocidos
  var refIdx1 = tvCurrentAllCandles.length - 1;
  var refIdx2 = Math.max(0, tvCurrentAllCandles.length - 2);
  var c1 = ts.logicalToCoordinate(refIdx1);
  var c2 = ts.logicalToCoordinate(refIdx2);
  if (c1 != null && c2 != null && refIdx1 !== refIdx2) {{
    var pxPerBar = (c1 - c2) / (refIdx1 - refIdx2);
    return c1 + (logicalIdx - refIdx1) * pxPerBar;
  }}
  return null;
}}

function tvGetSelectedDrawing() {{
  if (!tvSelectedId) return null;
  var drawings = tvGetCurrentDrawings();
  return drawings.find(function(d) {{ return d.id === tvSelectedId; }}) || null;
}}

// Distancia de un punto a un segmento de línea (en píxels)
function tvPointToSegmentDist(px, py, x1, y1, x2, y2) {{
  var dx = x2 - x1, dy = y2 - y1;
  var lenSq = dx*dx + dy*dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  var t = Math.max(0, Math.min(1, ((px-x1)*dx + (py-y1)*dy) / lenSq));
  var projX = x1 + t*dx, projY = y1 + t*dy;
  return Math.hypot(px - projX, py - projY);
}}

// Hit-test: devuelve el drawing más cercano al punto (x,y) en píxels, o null
function tvHitTest(clickX, clickY) {{
  var drawings = tvGetCurrentDrawings();
  var best = null;
  var bestDist = 10; // umbral en píxels
  for (var i = drawings.length - 1; i >= 0; i--) {{
    var d = drawings[i];
    if (d.visible === false) continue;
    var dist = Infinity;
    if (d.type === 'trendline') {{
      var x1 = tvTimeToCoord(d.points.time1);
      var y1 = tvSeries.priceToCoordinate(d.points.price1);
      var x2 = tvTimeToCoord(d.points.time2);
      var y2 = tvSeries.priceToCoordinate(d.points.price2);
      if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
      dist = tvPointToSegmentDist(clickX, clickY, x1, y1, x2, y2);
    }} else if (d.type === 'box' || d.type === 'metric') {{
      var x1 = tvTimeToCoord(d.points.time1);
      var y1 = tvSeries.priceToCoordinate(d.points.price1);
      var x2 = tvTimeToCoord(d.points.time2);
      var y2 = tvSeries.priceToCoordinate(d.points.price2);
      if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
      var left = Math.min(x1,x2), right = Math.max(x1,x2);
      var top = Math.min(y1,y2), bottom = Math.max(y1,y2);
      // Distancia al borde del rectángulo
      if (clickX >= left && clickX <= right && clickY >= top && clickY <= bottom) {{
        dist = 0; // dentro del box
      }} else {{
        // Distancia al segmento más cercano de los 4 lados
        var d1 = tvPointToSegmentDist(clickX, clickY, left, top, right, top);
        var d2 = tvPointToSegmentDist(clickX, clickY, right, top, right, bottom);
        var d3 = tvPointToSegmentDist(clickX, clickY, right, bottom, left, bottom);
        var d4 = tvPointToSegmentDist(clickX, clickY, left, bottom, left, top);
        dist = Math.min(d1, d2, d3, d4);
      }}
    }} else if (d.type === 'hline') {{
      var hy = tvSeries.priceToCoordinate(d.points.price);
      if (hy == null) continue;
      dist = Math.abs(clickY - hy);
    }}
    if (dist < bestDist) {{
      bestDist = dist;
      best = d;
    }}
  }}
  return best;
}}

// Hit-test handles del drawing seleccionado: 'p1','p2','price','body' o null
function tvHitTestHandle(clickX, clickY) {{
  var d = tvGetSelectedDrawing();
  if (!d) return null;
  var HANDLE_R = 7;
  if (d.type === 'trendline') {{
    var x1 = tvTimeToCoord(d.points.time1);
    var y1 = tvSeries.priceToCoordinate(d.points.price1);
    var x2 = tvTimeToCoord(d.points.time2);
    var y2 = tvSeries.priceToCoordinate(d.points.price2);
    if (x1 != null && y1 != null && Math.hypot(clickX-x1, clickY-y1) <= HANDLE_R) return 'p1';
    if (x2 != null && y2 != null && Math.hypot(clickX-x2, clickY-y2) <= HANDLE_R) return 'p2';
    // Body: cerca de la línea
    if (x1 != null && y1 != null && x2 != null && y2 != null) {{
      if (tvPointToSegmentDist(clickX, clickY, x1, y1, x2, y2) <= 8) return 'body';
    }}
  }} else if (d.type === 'box' || d.type === 'metric') {{
    var x1 = tvTimeToCoord(d.points.time1);
    var y1 = tvSeries.priceToCoordinate(d.points.price1);
    var x2 = tvTimeToCoord(d.points.time2);
    var y2 = tvSeries.priceToCoordinate(d.points.price2);
    if (x1 == null || y1 == null || x2 == null || y2 == null) return null;
    // 4 esquinas
    if (Math.hypot(clickX-x1, clickY-y1) <= HANDLE_R) return 'p1';
    if (Math.hypot(clickX-x2, clickY-y2) <= HANDLE_R) return 'p2';
    if (Math.hypot(clickX-x1, clickY-y2) <= HANDLE_R) return 'c3';
    if (Math.hypot(clickX-x2, clickY-y1) <= HANDLE_R) return 'c4';
    // 4 puntos medios de aristas
    var mx = (x1+x2)/2, my = (y1+y2)/2;
    if (Math.hypot(clickX-x1, clickY-my) <= HANDLE_R) return 'mt1';
    if (Math.hypot(clickX-x2, clickY-my) <= HANDLE_R) return 'mt2';
    if (Math.hypot(clickX-mx, clickY-y1) <= HANDLE_R) return 'mp1';
    if (Math.hypot(clickX-mx, clickY-y2) <= HANDLE_R) return 'mp2';
    // Body: dentro del box
    var left = Math.min(x1,x2), right = Math.max(x1,x2);
    var top = Math.min(y1,y2), bottom = Math.max(y1,y2);
    if (clickX >= left && clickX <= right && clickY >= top && clickY <= bottom) return 'body';
  }} else if (d.type === 'hline') {{
    var hy = tvSeries.priceToCoordinate(d.points.price);
    if (hy != null && Math.abs(clickY - hy) <= HANDLE_R) return 'price';
  }}
  return null;
}}

// Cursor apropiado según lo que hay bajo el mouse
function tvGetCursorForHandle(handle) {{
  if (!handle) return '';
  if (handle === 'body') return 'grab';
  if (handle === 'mt1' || handle === 'mt2') return 'ew-resize';
  if (handle === 'mp1' || handle === 'mp2') return 'ns-resize';
  return 'crosshair';
}}

function tvSyncPriceLines() {{
  var drawings = tvGetCurrentDrawings();
  for (var i = 0; i < drawings.length; i++) {{
    var d = drawings[i];
    if (d.type === 'hline' && d.runtime && d.runtime.priceLine && tvSeries) {{
      try {{ tvSeries.removePriceLine(d.runtime.priceLine); }} catch(e) {{}}
      d.runtime.priceLine = null;
    }}
  }}
  for (var i = 0; i < drawings.length; i++) {{
    var d = drawings[i];
    if (d.type === 'hline' && d.visible !== false && tvSeries) {{
      d.runtime.priceLine = tvSeries.createPriceLine({{
        price: d.points.price,
        color: d.style.color,
        lineWidth: d.style.lineWidth || 1,
        lineStyle: 2,
        title: d.points.price.toFixed(5),
        axisLabelVisible: true,
      }});
    }}
  }}
}}

function tvInitDrawTools() {{
  const container = document.getElementById('tradeViewerChart');
  const oldCanvas = document.getElementById('tvDrawCanvas');
  if (oldCanvas) oldCanvas.remove();

  tvDrawCanvas = document.createElement('canvas');
  tvDrawCanvas.id = 'tvDrawCanvas';
  container.appendChild(tvDrawCanvas);

  tvSizeDrawCanvas();
  tvDrawCtx = tvDrawCanvas.getContext('2d');

  tvChart.subscribeClick(tvHandleDrawClick);
  tvChart.subscribeCrosshairMove(function(param) {{
    tvHandleDrawMove(param);
    tvScheduleRedraw();
  }});
  tvChart.timeScale().subscribeVisibleLogicalRangeChange(function() {{ tvScheduleRedraw(); }});

  // Pointer events para capturar drag de la escala de precio (eje Y) y arrastre de handles
  if (!tvPointerBound) {{
    container.addEventListener('pointerdown', function(e) {{
      tvInteracting = true;
      function interactLoop() {{
        if (!tvInteracting) return;
        tvScheduleRedraw();
        requestAnimationFrame(interactLoop);
      }}
      requestAnimationFrame(interactLoop);

      // Drag: detectar handle/body del drawing seleccionado, o seleccionar+drag otro
      if (!tvDrawTool) {{
        var rect = container.getBoundingClientRect();
        var mx = e.clientX - rect.left;
        var my = e.clientY - rect.top;
        var foundHandle = null;

        // 1) Probar handles del drawing seleccionado
        if (tvSelectedId) {{
          foundHandle = tvHitTestHandle(mx, my);
        }}

        // 2) Si no hay handle, buscar cualquier drawing bajo el cursor y seleccionarlo
        if (!foundHandle) {{
          var hit = tvHitTest(mx, my);
          if (hit) {{
            tvSelectDrawing(hit.id);
            foundHandle = tvHitTestHandle(mx, my);
          }} else if (tvSelectedId) {{
            // Clic en vacío: deseleccionar (lo hará subscribeClick)
          }}
        }}

        // 3) Iniciar drag si encontramos un handle/body
        if (foundHandle) {{
          tvUndoSnapshot();
          tvDragHandle = foundHandle;
          tvDragging = true;
          container.style.cursor = tvGetCursorForHandle(foundHandle);
          if (foundHandle === 'body') container.style.cursor = 'grabbing';
          tvChart.applyOptions({{ handleScroll: false, handleScale: false }});
          if (foundHandle === 'body') {{
            var d = tvGetSelectedDrawing();
            if (d && d.type === 'hline') {{
              tvDragOrigin = {{ price: d.points.price, cursorPrice: tvSeries.coordinateToPrice(my) }};
            }} else if (d) {{
              tvDragOrigin = {{
                time1: d.points.time1, price1: d.points.price1,
                time2: d.points.time2, price2: d.points.price2,
                cursorTime: null, cursorPrice: tvSeries.coordinateToPrice(my),
              }};
            }}
          }}
          e.preventDefault();
        }}
      }}
    }});
    document.addEventListener('pointerup', function() {{
      tvInteracting = false;
      if (tvDragging) {{
        tvDragging = false;
        tvDragHandle = null;
        tvDragOrigin = null;
        tvDragJustEnded = true;
        tvChart.applyOptions({{ handleScroll: true, handleScale: true }});
        container.style.cursor = '';
        // Sincronizar price lines si era un hline
        var sel = tvGetSelectedDrawing();
        if (sel && sel.type === 'hline') tvSyncPriceLines();
      }}
      tvScheduleRedraw();
    }});

    // Drag movement + cursor feedback al mover sobre drawings
    container.addEventListener('pointermove', function(e) {{
      var rect = container.getBoundingClientRect();
      var mx = e.clientX - rect.left;
      var my = e.clientY - rect.top;

      // Drag activo: actualizar posición del drawing desde DOM (no depender de subscribeCrosshairMove)
      if (tvDragging && tvDragHandle && tvSelectedId) {{
        var price = tvSeries.coordinateToPrice(my);
        var time = tvCoordToTime(mx);
        if (price == null) return;
        var fakeParam = {{ point: {{ x: mx, y: my }}, time: time }};
        tvHandleDrawMove(fakeParam);
        tvScheduleRedraw();
        return;
      }}

      if (tvDrawTool) return;
      if (tvSelectedId) {{
        var handle = tvHitTestHandle(mx, my);
        if (handle) {{
          container.style.cursor = tvGetCursorForHandle(handle);
          return;
        }}
      }}
      var hit = tvHitTest(mx, my);
      container.style.cursor = hit ? 'pointer' : '';
    }});
    tvPointerBound = true;
  }}

  if (!tvRightClickBound) {{
    container.addEventListener('contextmenu', function(e) {{
      if (tvDrawTool) {{
        e.preventDefault();
        if (tvDrawStart) {{
          tvDrawStart = null;
          tvDrawPreview = null;
          tvChart.applyOptions({{ handleScroll: true, handleScale: true }});
          tvRedrawAll();
        }} else {{
          tvSetDrawTool(null);
        }}
      }}
    }});
    tvRightClickBound = true;
  }}

  if (!tvObjPanelBound) {{
    var objList = document.getElementById('tvObjectsList');
    if (objList) {{
      objList.addEventListener('click', function(e) {{
        var btn = e.target.closest('[data-action]');
        var row = e.target.closest('.tv-obj-row');
        if (!row) return;
        var id = row.dataset.id;
        if (btn) {{
          if (btn.dataset.action === 'toggle') tvToggleDrawingVisibility(id);
          else if (btn.dataset.action === 'delete') tvDeleteDrawing(id);
        }} else {{
          // Clic en la fila (no en un botón) → seleccionar
          tvSelectDrawing(tvSelectedId === id ? null : id);
        }}
      }});
      tvObjPanelBound = true;
    }}
  }}
}}

function tvSizeDrawCanvas() {{
  if (!tvDrawCanvas) return;
  const container = document.getElementById('tradeViewerChart');
  const rect = container.getBoundingClientRect();
  tvDrawCanvas.width = rect.width * devicePixelRatio;
  tvDrawCanvas.height = rect.height * devicePixelRatio;
  tvDrawCanvas.style.width = rect.width + 'px';
  tvDrawCanvas.style.height = rect.height + 'px';
  if (tvDrawCtx) {{
    tvDrawCtx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  }}
}}

function tvSetDrawTool(tool) {{
  tvDrawTool = tvDrawTool === tool ? null : tool;
  tvDrawStart = null;
  tvDrawPreview = null;
  // Al activar una herramienta de dibujo, deseleccionar
  if (tvDrawTool) {{
    tvSelectedId = null;
    tvDragHandle = null;
    tvDragging = false;
  }}
  document.querySelectorAll('.tv-tool-btn[data-tool]').forEach(function(b) {{
    var isActive = tvDrawTool ? (b.dataset.tool === tvDrawTool) : (!b.dataset.tool);
    b.classList.toggle('active', isActive);
  }});
  var container = document.getElementById('tradeViewerChart');
  container.style.cursor = tvDrawTool ? 'crosshair' : '';
  if (tvChart) {{
    tvChart.applyOptions({{ handleScroll: true, handleScale: true }});
  }}
  tvRedrawAll();
  tvRenderObjectsPanel();
}}

function tvHandleDrawClick(param) {{
  if (!param.point) return;
  var clickPrice = tvSeries.coordinateToPrice(param.point.y);
  if (clickPrice == null) return;
  var clickTime = param.time || tvCoordToTime(param.point.x);
  if (!clickTime) return;

  // Magnet: snap a OHLC si Ctrl está presionado
  if (tvMagnetActive && tvDrawTool) {{
    var snap = tvSnapToCandle(clickTime, clickPrice);
    if (snap) {{ clickPrice = snap.price; clickTime = snap.time; }}
  }}

  // Si acabamos de soltar un drag, ignorar este click
  if (tvDragJustEnded) {{
    tvDragJustEnded = false;
    return;
  }}

  // SELECT mode: hit-test para seleccionar
  if (!tvDrawTool) {{
    var hit = tvHitTest(param.point.x, param.point.y);
    if (hit) {{
      tvSelectDrawing(hit.id);
    }} else {{
      tvDeselectAll();
    }}
    return;
  }}

  var drawings = tvGetCurrentDrawings();

  if (tvDrawTool === 'hline') {{
    var obj = {{
      id: 'obj_' + (tvDrawingIdSeq++),
      type: 'hline',
      name: 'H-Line ' + tvDrawingIdSeq,
      visible: true,
      locked: false,
      selected: false,
      tradeIndex: tvCurrentIdx,
      points: {{ price: clickPrice }},
      style: {{ color: '#f59e0b', lineWidth: 1, lineStyle: 'dashed' }},
      runtime: {{ priceLine: null }},
    }};
    obj.runtime.priceLine = tvSeries.createPriceLine({{
      price: clickPrice,
      color: '#f59e0b',
      lineWidth: 1,
      lineStyle: 2,
      title: clickPrice.toFixed(5),
      axisLabelVisible: true,
    }});
    tvUndoSnapshot();
    drawings.push(obj);
    tvSetDrawTool(null);
    tvSelectDrawing(obj.id);
    tvRenderObjectsPanel();
  }} else if (tvDrawTool === 'box' || tvDrawTool === 'trendline' || tvDrawTool === 'metric') {{
    if (!tvDrawStart) {{
      tvDrawStart = {{ time: clickTime, price: clickPrice }};
      tvChart.applyOptions({{ handleScroll: false, handleScale: false }});
    }} else {{
      var toolColor = tvDrawTool === 'box' ? '#3b82f6' : (tvDrawTool === 'metric' ? (clickPrice >= tvDrawStart.price ? '#ef4444' : '#3b82f6') : '#f59e0b');
      var toolName = tvDrawTool === 'box' ? 'Box ' : (tvDrawTool === 'metric' ? 'Measure ' : 'Trendline ');
      var obj = {{
        id: 'obj_' + (tvDrawingIdSeq++),
        type: tvDrawTool,
        name: toolName + tvDrawingIdSeq,
        visible: true,
        locked: false,
        selected: false,
        tradeIndex: tvCurrentIdx,
        points: {{
          time1: tvDrawStart.time, price1: tvDrawStart.price,
          time2: clickTime, price2: clickPrice,
        }},
        style: {{
          color: toolColor,
          lineWidth: tvDrawTool === 'box' ? 1.5 : 2,
          lineStyle: 'solid',
        }},
        runtime: {{}},
      }};
      tvUndoSnapshot();
      drawings.push(obj);
      tvDrawStart = null;
      tvDrawPreview = null;
      tvChart.applyOptions({{ handleScroll: true, handleScale: true }});
      tvSetDrawTool(null);
      tvSelectDrawing(obj.id);
      tvRedrawAll();
      tvRenderObjectsPanel();
    }}
  }}
}}

function tvHandleDrawMove(param) {{
  // Drag de handle o body: actualizar posición
  if (tvDragging && tvDragHandle && tvSelectedId) {{
    var d = tvGetSelectedDrawing();
    if (!d || !param.point) return;
    var price = tvSeries.coordinateToPrice(param.point.y);
    if (price == null) return;
    var time = param.time;

    // Magnet: snap a OHLC si Ctrl presionado (excepto body drag)
    if (tvMagnetActive && tvDragHandle !== 'body' && time) {{
      var snap = tvSnapToCandle(time, price);
      if (snap) {{
        var sx = tvTimeToCoord(snap.time);
        var sy = tvSeries.priceToCoordinate(snap.price);
        tvMagnetSnap = {{ time: snap.time, price: snap.price, x: sx, y: sy, label: snap.label }};
        price = snap.price;
        time = snap.time;
      }} else {{
        tvMagnetSnap = null;
      }}
    }} else if (!tvMagnetActive) {{
      tvMagnetSnap = null;
    }}

    if (tvDragHandle === 'body') {{
      // Body drag: mover todo el drawing
      if (!tvDragOrigin) return;
      var priceDelta = price - tvDragOrigin.cursorPrice;
      if (d.type === 'hline') {{
        d.points.price = tvDragOrigin.price + priceDelta;
      }} else {{
        // Para body drag necesitamos el delta de tiempo
        // Usamos la diferencia en coordenadas de pantalla para calcular tiempos
        d.points.price1 = tvDragOrigin.price1 + priceDelta;
        d.points.price2 = tvDragOrigin.price2 + priceDelta;
        // El time se mueve con param.time vs cursor origin
        // Calculamos offset basado en el punto medio original
        if (time) {{
          if (!tvDragOrigin.cursorTime) {{
            tvDragOrigin.cursorTime = time;
          }} else {{
            // Buscar índice actual y original en la serie para offset
            var ts = tvChart.timeScale();
            var origLogical = ts.coordinateToLogical(tvTimeToCoord(tvDragOrigin.cursorTime));
            var curLogical = ts.coordinateToLogical(tvTimeToCoord(time));
            if (origLogical != null && curLogical != null) {{
              var logDelta = curLogical - origLogical;
              var t1Logical = ts.coordinateToLogical(tvTimeToCoord(tvDragOrigin.time1));
              var t2Logical = ts.coordinateToLogical(tvTimeToCoord(tvDragOrigin.time2));
              if (t1Logical != null && t2Logical != null) {{
                var newT1 = tvCoordToTime(ts.logicalToCoordinate(t1Logical + logDelta));
                var newT2 = tvCoordToTime(ts.logicalToCoordinate(t2Logical + logDelta));
                if (newT1 != null) d.points.time1 = newT1;
                if (newT2 != null) d.points.time2 = newT2;
              }}
            }}
          }}
        }}
      }}
    }} else if (d.type === 'hline' && tvDragHandle === 'price') {{
      d.points.price = price;
    }} else if (d.type === 'trendline') {{
      if (tvDragHandle === 'p1') {{
        if (time) d.points.time1 = time;
        d.points.price1 = price;
      }} else if (tvDragHandle === 'p2') {{
        if (time) d.points.time2 = time;
        d.points.price2 = price;
      }}
    }} else if (d.type === 'box' || d.type === 'metric') {{
      if (tvDragHandle === 'p1') {{
        if (time) d.points.time1 = time; d.points.price1 = price;
      }} else if (tvDragHandle === 'p2') {{
        if (time) d.points.time2 = time; d.points.price2 = price;
      }} else if (tvDragHandle === 'c3') {{
        if (time) d.points.time1 = time; d.points.price2 = price;
      }} else if (tvDragHandle === 'c4') {{
        if (time) d.points.time2 = time; d.points.price1 = price;
      }} else if (tvDragHandle === 'mt1') {{
        if (time) d.points.time1 = time;
      }} else if (tvDragHandle === 'mt2') {{
        if (time) d.points.time2 = time;
      }} else if (tvDragHandle === 'mp1') {{
        d.points.price1 = price;
      }} else if (tvDragHandle === 'mp2') {{
        d.points.price2 = price;
      }}
    }}
    tvScheduleRedraw();
    return;
  }}

  // Preview de dibujo en curso
  if (!tvDrawTool || !param.point) return;
  var previewTime = param.time || tvCoordToTime(param.point.x);
  var price = tvSeries.coordinateToPrice(param.point.y);
  if (price == null || previewTime == null) return;

  // Magnet preview (funciona antes y después del primer click)
  if (tvMagnetActive && param.time) {{
    var snap = tvSnapToCandle(param.time, price);
    if (snap) {{
      var sx = tvTimeToCoord(snap.time);
      var sy = tvSeries.priceToCoordinate(snap.price);
      tvMagnetSnap = {{ time: snap.time, price: snap.price, x: sx, y: sy, label: snap.label }};
      if (tvDrawStart) {{
        tvDrawPreview = {{ time: snap.time, price: snap.price }};
      }}
    }} else {{
      tvMagnetSnap = null;
      if (tvDrawStart) tvDrawPreview = {{ time: previewTime, price: price }};
    }}
  }} else {{
    tvMagnetSnap = null;
    if (tvDrawStart) tvDrawPreview = {{ time: previewTime, price: price }};
  }}
  tvScheduleRedraw();
}}

// requestAnimationFrame coalescing — una sola repintada por frame
function tvScheduleRedraw() {{
  if (tvAnimFrameId) return;
  tvAnimFrameId = requestAnimationFrame(function() {{
    tvAnimFrameId = null;
    tvFastRedraw();
  }});
}}

// Repintado rápido (sin resize de canvas)
function tvFastRedraw() {{
  if (!tvDrawCtx || !tvDrawCanvas || !tvChart || !tvSeries) return;
  var w = tvDrawCanvas.width / devicePixelRatio;
  var h = tvDrawCanvas.height / devicePixelRatio;
  tvDrawCtx.clearRect(0, 0, w, h);

  var drawings = tvGetCurrentDrawings();
  for (var i = 0; i < drawings.length; i++) {{
    var d = drawings[i];
    if (d.visible === false) continue;
    var isSel = (d.id === tvSelectedId);
    if (d.type === 'box') tvDrawBox(d.points.time1, d.points.price1, d.points.time2, d.points.price2, false, isSel);
    else if (d.type === 'metric') tvDrawMetric(d.points.time1, d.points.price1, d.points.time2, d.points.price2, false, isSel);
    else if (d.type === 'trendline') tvDrawLine(d.points.time1, d.points.price1, d.points.time2, d.points.price2, false, isSel);
    // hline con selección: dibujar línea punteada en canvas para highlight y handles
    if (d.type === 'hline' && isSel) {{
      var hy = tvSeries.priceToCoordinate(d.points.price);
      if (hy != null) {{
        tvDrawCtx.save();
        tvDrawCtx.strokeStyle = '#ffffff';
        tvDrawCtx.lineWidth = 1;
        tvDrawCtx.setLineDash([4,4]);
        tvDrawCtx.beginPath();
        tvDrawCtx.moveTo(0, hy);
        tvDrawCtx.lineTo(w, hy);
        tvDrawCtx.stroke();
        tvDrawCtx.restore();
        tvDrawHandle(w / 2, hy);
        tvDrawHandle(40, hy);
      }}
    }}
  }}

  if (tvDrawStart && tvDrawPreview) {{
    if (tvDrawTool === 'box') tvDrawBox(tvDrawStart.time, tvDrawStart.price, tvDrawPreview.time, tvDrawPreview.price, true, false);
    else if (tvDrawTool === 'metric') tvDrawMetric(tvDrawStart.time, tvDrawStart.price, tvDrawPreview.time, tvDrawPreview.price, true, false);
    else if (tvDrawTool === 'trendline') tvDrawLine(tvDrawStart.time, tvDrawStart.price, tvDrawPreview.time, tvDrawPreview.price, true, false);
  }}

  // Magnet snap indicator
  if (tvMagnetActive && tvMagnetSnap && (tvDrawTool || tvDragging)) {{
    var sx = tvMagnetSnap.x, sy = tvMagnetSnap.y;
    if (sx != null && sy != null) {{
      tvDrawCtx.save();
      var w = tvDrawCanvas.width / devicePixelRatio;
      var h = tvDrawCanvas.height / devicePixelRatio;

      // Crosshair punteado
      tvDrawCtx.strokeStyle = 'rgba(34,197,94,0.5)';
      tvDrawCtx.lineWidth = 1;
      tvDrawCtx.setLineDash([4, 4]);
      tvDrawCtx.beginPath();
      tvDrawCtx.moveTo(sx, 0); tvDrawCtx.lineTo(sx, h);
      tvDrawCtx.stroke();
      tvDrawCtx.beginPath();
      tvDrawCtx.moveTo(0, sy); tvDrawCtx.lineTo(w, sy);
      tvDrawCtx.stroke();
      tvDrawCtx.setLineDash([]);

      // Punto central
      tvDrawCtx.fillStyle = '#22c55e';
      tvDrawCtx.beginPath();
      tvDrawCtx.arc(sx, sy, 5, 0, Math.PI * 2);
      tvDrawCtx.fill();
      tvDrawCtx.strokeStyle = '#22c55e';
      tvDrawCtx.lineWidth = 2;
      tvDrawCtx.beginPath();
      tvDrawCtx.arc(sx, sy, 10, 0, Math.PI * 2);
      tvDrawCtx.stroke();

      // Label con tipo OHLC + precio
      var labelText = (tvMagnetSnap.label || '') + ' ' + tvMagnetSnap.price.toFixed(tvMagnetSnap.price < 10 ? 5 : 2);
      tvDrawCtx.font = 'bold 11px monospace';
      var tm = tvDrawCtx.measureText(labelText);
      var lw = tm.width + 10;
      var lh = 18;
      var lx = sx + 14;
      var ly = sy - lh - 4;
      if (lx + lw > w) lx = sx - lw - 14;
      if (ly < 0) ly = sy + 8;
      tvDrawCtx.fillStyle = 'rgba(34,197,94,0.9)';
      tvDrawCtx.beginPath();
      tvDrawCtx.roundRect(lx, ly, lw, lh, 3);
      tvDrawCtx.fill();
      tvDrawCtx.fillStyle = '#000';
      tvDrawCtx.textBaseline = 'middle';
      tvDrawCtx.fillText(labelText, lx + 5, ly + lh / 2);

      tvDrawCtx.restore();
    }}
  }}
}}

// Repintado completo (resize canvas + redraw) — solo para ResizeObserver y cambios de layout
function tvRedrawAll() {{
  if (!tvDrawCtx || !tvDrawCanvas || !tvChart || !tvSeries) return;
  tvSizeDrawCanvas();
  tvFastRedraw();
}}

// Herramienta de métrica: rectángulo coloreado con estadísticas (precio, %, barras, tiempo)
function tvDrawMetric(t1, p1, t2, p2, preview, selected) {{
  var x1 = tvTimeToCoord(t1);
  var y1 = tvSeries.priceToCoordinate(p1);
  var x2 = tvTimeToCoord(t2);
  var y2 = tvSeries.priceToCoordinate(p2);
  if (x1 == null || y1 == null || x2 == null || y2 == null) return;
  var ctx = tvDrawCtx;
  // p1 = inicio (primer click), p2 = destino (segundo click)
  // Si p2 > p1 → subida → azul; si p2 < p1 → bajada → rojo
  var isUp = p2 >= p1;
  var baseColor = isUp ? '59,130,246' : '239,68,68';
  var solidColor = isUp ? '#3b82f6' : '#ef4444';
  ctx.save();
  ctx.fillStyle = preview ? 'rgba(' + baseColor + ',0.12)' : 'rgba(' + baseColor + ',0.18)';
  ctx.fillRect(Math.min(x1,x2), Math.min(y1,y2), Math.abs(x2-x1), Math.abs(y2-y1));
  ctx.strokeStyle = preview ? 'rgba(' + baseColor + ',0.5)' : (selected ? '#ffffff' : solidColor);
  ctx.lineWidth = preview ? 1 : (selected ? 2 : 1.5);
  if (preview) ctx.setLineDash([4,4]);
  ctx.strokeRect(Math.min(x1,x2), Math.min(y1,y2), Math.abs(x2-x1), Math.abs(y2-y1));
  ctx.restore();

  // Línea horizontal centrada dentro de la caja
  var midY = (y1 + y2) / 2;
  var leftX = Math.min(x1, x2);
  var rightX = Math.max(x1, x2);
  ctx.save();
  ctx.strokeStyle = solidColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(leftX, midY);
  ctx.lineTo(rightX, midY);
  ctx.stroke();
  ctx.restore();

  // Flecha diagonal de esquina a esquina
  ctx.save();
  ctx.strokeStyle = solidColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  // Punta de flecha
  var angle = Math.atan2(y2 - y1, x2 - x1);
  var arrowLen = 10;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - arrowLen * Math.cos(angle - 0.4), y2 - arrowLen * Math.sin(angle - 0.4));
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - arrowLen * Math.cos(angle + 0.4), y2 - arrowLen * Math.sin(angle + 0.4));
  ctx.stroke();
  ctx.restore();

  // Calcular estadísticas
  var priceDiff = p2 - p1;
  var pctChange = p1 !== 0 ? ((p2 - p1) / p1 * 100) : 0;
  var absDiff = Math.abs(priceDiff);
  var absPct = Math.abs(pctChange);

  // Contar barras entre t1 y t2 y calcular duración
  var bars = 0;
  var timeDiffSec = 0;
  if (tvCurrentAllCandles && tvCurrentAllCandles.length > 0) {{
    // Comparar con >= <= funciona tanto para strings ("2024-07-01") como para números (epoch)
    var tMin = t1 < t2 ? t1 : t2;
    var tMax = t1 < t2 ? t2 : t1;
    for (var i = 0; i < tvCurrentAllCandles.length; i++) {{
      var ct = tvCurrentAllCandles[i].time;
      if (ct >= tMin && ct <= tMax) bars++;
    }}
    // Calcular diferencia de tiempo en segundos
    if (typeof t1 === 'number') {{
      timeDiffSec = Math.abs(t2 - t1);
    }} else {{
      // Tiempos son strings ISO "YYYY-MM-DD" — convertir a epoch para calcular duración
      var d1 = new Date(t1 + 'T00:00:00Z');
      var d2 = new Date(t2 + 'T00:00:00Z');
      timeDiffSec = Math.abs(d2.getTime() - d1.getTime()) / 1000;
    }}
  }}

  // Formatear duración adaptativa
  var durStr = '';
  if (timeDiffSec > 0) {{
    var totalSec = timeDiffSec;
    var years = Math.floor(totalSec / (365.25 * 86400));
    totalSec -= years * 365.25 * 86400;
    var months = Math.floor(totalSec / (30.44 * 86400));
    totalSec -= months * 30.44 * 86400;
    var days = Math.floor(totalSec / 86400);
    totalSec -= days * 86400;
    var hrs = Math.floor(totalSec / 3600);
    totalSec -= hrs * 3600;
    var mins = Math.floor(totalSec / 60);
    var secs = Math.floor(totalSec - mins * 60);
    var parts = [];
    if (years > 0) parts.push(years + 'y');
    if (months > 0) parts.push(months + 'mo');
    if (days > 0) parts.push(days + 'd');
    if (hrs > 0) parts.push(hrs + 'h');
    if (mins > 0) parts.push(mins + 'm');
    if (secs > 0 && years === 0 && months === 0 && days === 0) parts.push(secs + 's');
    durStr = parts.join(' ');
  }}

  // Label con estadísticas
  var sign = priceDiff >= 0 ? '+' : '';
  var label1 = sign + absDiff.toFixed(priceDiff >= 1 ? 2 : 5) + ' (' + (priceDiff >= 0 ? '+' : '-') + absPct.toFixed(2) + '%)';
  var label2 = bars + ' bars' + (durStr ? ', ' + durStr : '');

  // Posicionar etiqueta FUERA del rectángulo para no tapar las velas
  var cx = (x1 + x2) / 2;
  var topEdge = Math.min(y1, y2);
  var bottomEdge = Math.max(y1, y2);
  var labelH = 36;
  var labelPad = 6;
  ctx.save();
  ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';

  var tw1 = ctx.measureText(label1).width;
  ctx.font = '10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  var tw2 = ctx.measureText(label2).width;
  var maxW = Math.max(tw1, tw2) + 14;

  // Intentar arriba del rectángulo; si no cabe, abajo
  var ly;
  if (topEdge - labelH - labelPad > 0) {{
    ly = topEdge - labelH - labelPad;
  }} else {{
    ly = bottomEdge + labelPad;
  }}

  var lx = cx - maxW / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.8)';
  ctx.beginPath();
  ctx.roundRect(lx, ly, maxW, labelH, 4);
  ctx.fill();
  // Borde sutil del color de la métrica
  ctx.strokeStyle = solidColor;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillStyle = solidColor;
  ctx.fillText(label1, cx, ly + 5);
  ctx.fillStyle = '#aaaaaa';
  ctx.font = '10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(label2, cx, ly + 20);
  ctx.restore();

  if (selected && !preview) {{
    var mx = (x1+x2)/2, my = (y1+y2)/2;
    tvDrawHandle(x1, y1);
    tvDrawHandle(x2, y2);
    tvDrawHandle(x1, y2);
    tvDrawHandle(x2, y1);
    tvDrawHandle(x1, my);
    tvDrawHandle(x2, my);
    tvDrawHandle(mx, y1);
    tvDrawHandle(mx, y2);
  }}
}}

function tvDrawBox(t1, p1, t2, p2, preview, selected) {{
  var x1 = tvTimeToCoord(t1);
  var y1 = tvSeries.priceToCoordinate(p1);
  var x2 = tvTimeToCoord(t2);
  var y2 = tvSeries.priceToCoordinate(p2);
  if (x1 == null || y1 == null || x2 == null || y2 == null) return;
  var ctx = tvDrawCtx;
  ctx.save();
  ctx.fillStyle = preview ? 'rgba(59,130,246,0.1)' : 'rgba(59,130,246,0.15)';
  ctx.fillRect(Math.min(x1,x2), Math.min(y1,y2), Math.abs(x2-x1), Math.abs(y2-y1));
  ctx.strokeStyle = preview ? 'rgba(59,130,246,0.5)' : (selected ? '#ffffff' : '#3b82f6');
  ctx.lineWidth = preview ? 1 : (selected ? 2 : 1.5);
  if (preview) ctx.setLineDash([4,4]);
  ctx.strokeRect(Math.min(x1,x2), Math.min(y1,y2), Math.abs(x2-x1), Math.abs(y2-y1));
  ctx.restore();
  if (selected && !preview) {{
    var mx = (x1+x2)/2, my = (y1+y2)/2;
    // 4 esquinas
    tvDrawHandle(x1, y1);
    tvDrawHandle(x2, y2);
    tvDrawHandle(x1, y2);
    tvDrawHandle(x2, y1);
    // 4 puntos medios de aristas
    tvDrawHandle(x1, my);
    tvDrawHandle(x2, my);
    tvDrawHandle(mx, y1);
    tvDrawHandle(mx, y2);
  }}
}}

function tvDrawLine(t1, p1, t2, p2, preview, selected) {{
  var x1 = tvTimeToCoord(t1);
  var y1 = tvSeries.priceToCoordinate(p1);
  var x2 = tvTimeToCoord(t2);
  var y2 = tvSeries.priceToCoordinate(p2);
  if (x1 == null || y1 == null || x2 == null || y2 == null) return;
  var ctx = tvDrawCtx;
  ctx.save();
  ctx.strokeStyle = preview ? 'rgba(245,158,11,0.6)' : (selected ? '#ffffff' : '#f59e0b');
  ctx.lineWidth = preview ? 1 : (selected ? 2.5 : 2);
  if (preview) ctx.setLineDash([6,4]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  if (!preview) {{
    ctx.fillStyle = selected ? '#ffffff' : '#f59e0b';
    ctx.beginPath(); ctx.arc(x1, y1, selected ? 5 : 3, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(x2, y2, selected ? 5 : 3, 0, Math.PI*2); ctx.fill();
  }}
  ctx.restore();
  if (selected && !preview) {{
    tvDrawHandle(x1, y1);
    tvDrawHandle(x2, y2);
  }}
}}

// Dibuja un handle circular (punto de arrastre)
function tvDrawHandle(x, y) {{
  var ctx = tvDrawCtx;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}}

function tvRedoDrawing() {{
  if (tvCurrentIdx < 0) return;
  var redoStack = tvRedoStacks[tvCurrentIdx];
  if (!redoStack || !redoStack.length) return;
  // Guardar estado actual en undo
  var curDrawings = tvGetCurrentDrawings();
  if (!tvUndoStacks[tvCurrentIdx]) tvUndoStacks[tvCurrentIdx] = [];
  tvUndoStacks[tvCurrentIdx].push(curDrawings.map(function(d) {{
    return {{
      id: d.id, type: d.type, name: d.name,
      visible: d.visible, locked: d.locked, selected: d.selected,
      tradeIndex: d.tradeIndex,
      points: JSON.parse(JSON.stringify(d.points)),
      style: JSON.parse(JSON.stringify(d.style)),
    }};
  }}));
  // Restaurar desde redo
  var snap = redoStack.pop();
  var drawings = tvGetCurrentDrawings();
  for (var i = 0; i < drawings.length; i++) {{
    var d = drawings[i];
    if (d.type === 'hline' && d.runtime && d.runtime.priceLine && tvSeries) {{
      try {{ tvSeries.removePriceLine(d.runtime.priceLine); }} catch(e) {{}}
    }}
  }}
  var restored = snap.map(function(d) {{
    var r = JSON.parse(JSON.stringify(d));
    r.runtime = {{}};
    return r;
  }});
  tvDrawingsByTrade[tvCurrentIdx] = restored;
  tvSelectedId = null;
  tvSyncPriceLines();
  tvRedrawAll();
  tvRenderObjectsPanel();
}}

function tvUndoDrawing() {{
  // Usar el stack de undo si hay historial
  if (tvUndoStacks[tvCurrentIdx] && tvUndoStacks[tvCurrentIdx].length) {{
    tvUndoPop();
    return;
  }}
  // Fallback: eliminar último drawing (sin historial previo)
  var drawings = tvGetCurrentDrawings();
  if (!drawings.length) return;
  var last = drawings.pop();
  if (last.type === 'hline' && last.runtime && last.runtime.priceLine && tvSeries) {{
    try {{ tvSeries.removePriceLine(last.runtime.priceLine); }} catch(e) {{}}
  }}
  if (tvSelectedId === last.id) tvSelectedId = null;
  tvRedrawAll();
  tvRenderObjectsPanel();
}}

function tvClearDrawings() {{
  tvUndoSnapshot();
  var drawings = tvGetCurrentDrawings();
  for (var i = 0; i < drawings.length; i++) {{
    var d = drawings[i];
    if (d.type === 'hline' && d.runtime && d.runtime.priceLine && tvSeries) {{
      try {{ tvSeries.removePriceLine(d.runtime.priceLine); }} catch(e) {{}}
    }}
  }}
  if (tvCurrentIdx >= 0) tvDrawingsByTrade[tvCurrentIdx] = [];
  tvSelectedId = null;
  tvRedrawAll();
  tvRenderObjectsPanel();
}}

function tvToggleDrawingVisibility(id) {{
  var drawings = tvGetCurrentDrawings();
  var d = drawings.find(function(x) {{ return x.id === id; }});
  if (!d) return;
  d.visible = !d.visible;
  tvSyncPriceLines();
  tvRedrawAll();
  tvRenderObjectsPanel();
}}

function tvDeleteDrawing(id) {{
  tvUndoSnapshot();
  var drawings = tvGetCurrentDrawings();
  var idx = drawings.findIndex(function(x) {{ return x.id === id; }});
  if (idx < 0) return;
  var d = drawings[idx];
  if (d.type === 'hline' && d.runtime && d.runtime.priceLine && tvSeries) {{
    try {{ tvSeries.removePriceLine(d.runtime.priceLine); }} catch(e) {{}}
  }}
  if (tvSelectedId === id) tvSelectedId = null;
  drawings.splice(idx, 1);
  tvRedrawAll();
  tvRenderObjectsPanel();
}}

function tvToggleAllDrawings() {{
  var drawings = tvGetCurrentDrawings();
  if (!drawings.length) return;
  var anyVisible = drawings.some(function(d) {{ return d.visible !== false; }});
  drawings.forEach(function(d) {{ d.visible = !anyVisible; }});
  tvSyncPriceLines();
  tvRedrawAll();
  tvRenderObjectsPanel();
}}

function tvRenderObjectsPanel() {{
  var host = document.getElementById('tvObjectsList');
  if (!host) return;
  var drawings = tvGetCurrentDrawings();
  if (!drawings.length) {{
    host.innerHTML = '<div class="tv-obj-empty">No drawings yet</div>';
    return;
  }}
  host.innerHTML = drawings.map(function(d) {{
    var selClass = (d.id === tvSelectedId) ? ' tv-obj-selected' : '';
    return '<div class="tv-obj-row' + selClass + '" data-id="' + d.id + '">' +
      '<span class="tv-obj-type">' + tvIconForType(d.type) + '</span>' +
      '<span class="tv-obj-name">' + d.name + '</span>' +
      '<button class="tv-obj-btn" data-action="toggle" title="Toggle visibility">' + (d.visible !== false ? '👁' : '🚫') + '</button>' +
      '<button class="tv-obj-btn tv-obj-del" data-action="delete" title="Delete">🗑</button>' +
    '</div>';
  }}).join('');
}}

// Auto-mostrar el primer trade al cargar
if (tvTrades.length > 0) {{
  var tvSel = document.getElementById('tvSelect');
  if (tvSel) {{ tvSel.value = 0; }}
  tvShowTrade(0);
}}
"""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ArpaBox Backtest — {run_name}</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4"></script>
<script src="https://cdn.jsdelivr.net/npm/chartjs-adapter-date-fns@3/dist/chartjs-adapter-date-fns.bundle.min.js"></script>
<script src="https://unpkg.com/lightweight-charts@4.2.2/dist/lightweight-charts.standalone.production.js"></script>
<style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #000000; color: #ffffff; padding: 24px; }}
  h1 {{ font-size: 1.6rem; margin-bottom: 4px; color: #ffffff; }}
  .subtitle {{ color: #cccccc; margin-bottom: 24px; font-size: 0.9rem; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(350px, 1fr)); gap: 20px; margin-bottom: 24px; }}
  .card {{ background: #0a0a0a; border-radius: 12px; padding: 20px; border: 1px solid #333333; }}
  .card h2 {{ font-size: 1rem; color: #ffffff; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em; }}
  .stats {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin-bottom: 24px; }}
  .stat {{ background: #0a0a0a; border-radius: 10px; padding: 16px; border: 1px solid #333333; text-align: center; }}
  .stat .value {{ font-size: 1.5rem; font-weight: 700; color: #ffffff; }}
  .stat .label {{ font-size: 0.75rem; color: #cccccc; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.05em; }}
  .positive {{ color: #22c55e !important; }}
  .negative {{ color: #ef4444 !important; }}
  .neutral {{ color: #888888 !important; }}
  .card canvas {{ max-height: 320px; }}
  .wide {{ grid-column: 1 / -1; }}
  .trade-table {{ width: 100%; border-collapse: collapse; font-size: 0.8rem; }}
  .trade-table th {{ text-align: left; padding: 10px 8px; color: #ffffff; border-bottom: 2px solid #ffffff; font-weight: 600; text-transform: uppercase; font-size: 0.68rem; position: sticky; top: 0; background: #0a0a0a; z-index: 5; }}
  .trade-table td {{ padding: 8px; border-bottom: 1px solid #222222; }}
  .trade-table tbody tr:nth-child(even) {{ background: #111111; }}
  .trade-table tbody tr:hover {{ background: #1a1a1a; }}
  .trade-table .mono {{ font-family: 'SF Mono', 'Cascadia Code', 'Consolas', monospace; font-size: 0.74rem; }}
  .tip {{ position: relative; cursor: help; border-bottom: 1px dotted #666666; }}
  .tip::after {{ content: attr(data-tip); position: absolute; bottom: calc(100% + 6px); left: 50%; transform: translateX(-50%); background: #000000; border: 1px solid #ffffff; color: #ffffff; padding: 8px 12px; border-radius: 8px; font-size: 0.75rem; max-width: 320px; white-space: normal; pointer-events: none; opacity: 0; transition: opacity 0.15s; z-index: 100; font-weight: 400; text-transform: none; letter-spacing: normal; box-shadow: 0 4px 12px rgba(0,0,0,0.8); }}
  .tip:hover::after {{ opacity: 1; }}
  .badge {{ display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 0.68rem; font-weight: 600; }}
  .badge-long {{ background: #22c55e22; color: #22c55e; }}
  .badge-short {{ background: #ef444422; color: #ef4444; }}
  .badge-icon {{ font-size: 0.8rem; }}
  .time-col {{ font-size: 0.7rem; color: #cccccc; white-space: nowrap; }}
  .dur-col {{ font-weight: 600; color: #ffffff; white-space: nowrap; }}
  .gantt-scroll {{ max-height: 500px; overflow-y: auto; overflow-x: auto; }}
  .gantt-scroll canvas {{ max-height: none !important; }}
  .gantt-toolbar {{ display: flex; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }}
  .gantt-btn {{ background: #111111; color: #ffffff; border: 1px solid #333333; border-radius: 6px; padding: 6px 14px; font-size: 0.75rem; cursor: pointer; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; transition: background 0.15s, border-color 0.15s; }}
  .gantt-btn:hover {{ background: #222222; border-color: #ffffff; }}
  .gantt-btn.active {{ background: #ffffff; color: #000000; border-color: #ffffff; }}
  .gantt-sep {{ width: 1px; height: 20px; background: #333333; }}
  .gantt-legend {{ display: flex; gap: 12px; margin-left: auto; font-size: 0.72rem; color: #cccccc; }}
  .gantt-legend span::before {{ content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; vertical-align: middle; }}
  .gantt-legend .leg-win::before {{ background: #22c55e; }}
  .gantt-legend .leg-loss::before {{ background: #ef4444; }}
  .gantt-legend .leg-be::before {{ background: #666666; }}
  /* Trade Viewer */
  .tv-toolbar {{ display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }}
  .tv-select {{ background: #111111; color: #ffffff; border: 1px solid #333333; border-radius: 6px; padding: 8px 14px; font-size: 0.82rem; cursor: pointer; min-width: 280px; }}
  .tv-select:focus {{ outline: none; border-color: #ffffff; }}
  .tv-info {{ display: flex; gap: 16px; font-size: 0.78rem; color: #cccccc; flex-wrap: wrap; }}
  .tv-info span {{ white-space: nowrap; }}
  .tv-info .tv-tag {{ background: #111111; border: 1px solid #333333; border-radius: 4px; padding: 2px 8px; }}
  /* Workspace layout */
  .tv-workspace {{ display: flex; height: 600px; border-radius: 8px; overflow: hidden; }}
  .tv-left-rail {{ display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 4px; background: #0f0f0f; border-right: 1px solid #222222; width: 40px; min-width: 40px; }}
  .tv-tool-btn {{ background: none; border: none; color: #888888; font-size: 1rem; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: 4px; cursor: pointer; transition: all 0.15s; }}
  .tv-tool-btn:hover {{ background: #1a1a1a; color: #ffffff; }}
  .tv-tool-btn.active {{ background: #3b82f6; color: #ffffff; }}
  .tv-tool-danger {{ color: #ef4444 !important; }}
  .tv-tool-danger:hover {{ background: #2a1010; }}
  .tv-rail-sep {{ width: 24px; height: 1px; background: #333333; margin: 4px 0; }}
  .tv-main-area {{ flex: 1; position: relative; min-width: 0; height: 100%; }}
  #tradeViewerChart {{ width: 100%; height: 100%; position: relative; box-sizing: content-box !important; }}
  #tradeViewerChart * {{ box-sizing: content-box !important; }}
  #tradeViewerChart canvas {{ max-height: none !important; }}
  #tvDrawCanvas {{ box-sizing: border-box !important; position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 5; pointer-events: none; }}
  .tv-empty {{ color: #666666; text-align: center; padding: 60px 0; font-size: 0.9rem; }}
  /* Object Hierarchy Panel */
  .tv-objects-panel {{ display: flex; flex-direction: column; width: 200px; min-width: 200px; background: #0f0f0f; border-left: 1px solid #222222; overflow-y: auto; }}
  .tv-objects-header {{ display: flex; align-items: center; justify-content: space-between; padding: 8px 10px; border-bottom: 1px solid #222222; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #888888; }}
  .tv-objects-actions {{ display: flex; gap: 4px; }}
  .tv-objects-actions button {{ background: none; border: none; cursor: pointer; font-size: 0.8rem; padding: 2px 4px; border-radius: 3px; }}
  .tv-objects-actions button:hover {{ background: #1a1a1a; }}
  .tv-objects-list {{ flex: 1; padding: 4px 0; }}
  .tv-obj-row {{ display: flex; align-items: center; gap: 6px; padding: 4px 10px; font-size: 0.72rem; transition: background 0.1s; cursor: default; }}
  .tv-obj-row:hover {{ background: #1a1a1a; }}
  .tv-obj-row.tv-obj-selected {{ background: #1a2a3a; border-left: 2px solid #3b82f6; }}
  .tv-obj-row.tv-obj-selected .tv-obj-name {{ color: #ffffff; }}
  .tv-obj-type {{ color: #666666; width: 16px; text-align: center; }}
  .tv-obj-name {{ flex: 1; color: #cccccc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }}
  .tv-obj-btn {{ background: none; border: none; cursor: pointer; font-size: 0.72rem; padding: 2px; border-radius: 3px; opacity: 0.6; }}
  .tv-obj-btn:hover {{ opacity: 1; background: #222222; }}
  .tv-obj-del:hover {{ background: #2a1010; }}
  .tv-obj-empty {{ color: #444444; font-size: 0.72rem; text-align: center; padding: 20px 10px; }}
  /* Navigation buttons */
  .tv-draw-btn {{ background: #111111; color: #cccccc; border: 1px solid #333333; border-radius: 4px; padding: 4px 10px; font-size: 0.72rem; cursor: pointer; transition: all 0.15s; font-weight: 600; }}
  .tv-draw-btn:hover {{ background: #222222; border-color: #888888; color: #ffffff; }}
  .tv-draw-sep {{ width: 1px; height: 16px; background: #333333; margin: 0 4px; }}
  /* OHLCV legend */
  .tv-ohlc-legend {{ font-family: 'SF Mono', 'Cascadia Code', 'Consolas', monospace; font-size: 0.78rem; color: #999999; padding: 4px 0 8px 0; letter-spacing: 0.02em; }}
  .tv-ohlc-legend .tv-ohlc-label {{ color: #666666; margin-left: 8px; margin-right: 2px; }}
  .tv-ohlc-legend .tv-ohlc-time {{ color: #666666; margin-right: 4px; }}
  .tv-nav-toolbar {{ display: flex; align-items: center; gap: 4px; }}
  /* Pine toggle */
  .tv-pine-toggle.tv-pine-off {{ opacity: 0.4; }}
  /* Pine Settings Modal */
  .pine-modal-overlay {{ display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.6); z-index: 9999; justify-content: center; align-items: center; }}
  .pine-modal-overlay.open {{ display: flex; }}
  .pine-modal {{ background: #1a1a1a; border: 1px solid #333; border-radius: 10px; width: 480px; max-height: 80vh; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,0.5); }}
  .pine-modal-header {{ display: flex; align-items: center; justify-content: space-between; padding: 14px 18px; border-bottom: 1px solid #333; }}
  .pine-modal-title {{ font-weight: 700; font-size: 0.9rem; color: #fff; }}
  .pine-modal-close {{ background: none; border: none; color: #888; font-size: 1.3rem; cursor: pointer; padding: 0 4px; line-height: 1; }}
  .pine-modal-close:hover {{ color: #fff; }}
  .pine-modal-tabs {{ display: flex; border-bottom: 1px solid #333; }}
  .pine-tab {{ flex: 1; background: none; border: none; color: #888; font-size: 0.78rem; font-weight: 600; padding: 10px 0; cursor: pointer; text-transform: uppercase; letter-spacing: 0.05em; transition: all 0.15s; border-bottom: 2px solid transparent; }}
  .pine-tab:hover {{ color: #ccc; }}
  .pine-tab.active {{ color: #3b82f6; border-bottom-color: #3b82f6; }}
  .pine-modal-body {{ flex: 1; overflow-y: auto; padding: 12px 18px; }}
  .pine-modal-footer {{ padding: 10px 18px; border-top: 1px solid #333; }}
  .pine-modal-hint {{ color: #666; font-size: 0.7rem; font-style: italic; }}
  .pine-group {{ margin-bottom: 12px; }}
  .pine-group-title {{ color: #888; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; padding: 6px 0 4px; border-bottom: 1px solid #222; margin-bottom: 6px; }}
  .pine-row {{ display: flex; align-items: center; justify-content: space-between; padding: 5px 0; font-size: 0.78rem; }}
  .pine-row-label {{ color: #ccc; flex: 1; }}
  .pine-row-value {{ color: #fff; font-family: 'SF Mono', 'Cascadia Code', 'Consolas', monospace; font-size: 0.75rem; }}
  .pine-row-value input[type="number"],
  .pine-row-value input[type="text"] {{ background: #111; border: 1px solid #333; border-radius: 4px; color: #fff; padding: 3px 8px; font-size: 0.75rem; width: 90px; font-family: inherit; pointer-events: none; }}
  .pine-row-value input[type="checkbox"] {{ pointer-events: none; }}
  .pine-color-swatch {{ display: inline-block; width: 20px; height: 20px; border-radius: 4px; border: 1px solid #444; vertical-align: middle; margin-right: 6px; }}
  .pine-color-hex {{ color: #999; font-family: 'SF Mono', 'Cascadia Code', 'Consolas', monospace; font-size: 0.72rem; }}
</style>
</head>
<body>

<h1>ArpaBox Backtest Report</h1>
<p class="subtitle">{run_name} &nbsp;|&nbsp; {summary.get('period', '')} &nbsp;|&nbsp; {summary.get('candles', '')} candles &nbsp;|&nbsp; {len(trades)} trades</p>

<!-- Stats Cards -->
<div class="stats">
  <div class="stat">
    <div class="value">{m.get('total_trades', len(trades))}</div>
    <div class="label"><span class="tip" data-tip="Number of completed trades">Total Trades</span></div>
  </div>
  <div class="stat">
    <div class="value {'positive' if m.get('win_rate', 0) >= 0.5 else 'negative'}">{m.get('win_rate', 0):.1%}</div>
    <div class="label"><span class="tip" data-tip="Percentage of trades that ended in profit">Win Rate</span></div>
  </div>
  <div class="stat">
    <div class="value {'positive' if m.get('net_pnl', 0) > 0 else 'negative' if m.get('net_pnl', 0) < 0 else 'neutral'}">{m.get('net_pnl', 0):+,.2f}</div>
    <div class="label"><span class="tip" data-tip="Total profit or loss across all trades">Net P&amp;L</span></div>
  </div>
  <div class="stat">
    <div class="value">{_fmt_pf(m.get('profit_factor', 0))}</div>
    <div class="label"><span class="tip" data-tip="Gross profit / Gross loss. Above 1.0 = profitable">Profit Factor</span></div>
  </div>
  <div class="stat">
    <div class="value {'positive' if m.get('expectancy', 0) > 0 else 'negative'}">{m.get('expectancy', 0):+,.2f}</div>
    <div class="label"><span class="tip" data-tip="Average expected P&amp;L per trade">Expectancy</span></div>
  </div>
  <div class="stat">
    <div class="value">{m.get('kelly_fraction', 0):.3f}</div>
    <div class="label"><span class="tip" data-tip="Kelly Criterion: optimal fraction of capital to risk per trade">Kelly</span></div>
  </div>
  <div class="stat">
    <div class="value negative">{m.get('worst_instrument_drawdown_pct', 0):.1%}</div>
    <div class="label"><span class="tip" data-tip="Largest peak-to-trough decline across instruments">Worst DD</span></div>
  </div>
  <div class="stat">
    <div class="value">{m.get('avg_sharpe_ratio', 0):.2f}</div>
    <div class="label"><span class="tip" data-tip="Risk-adjusted return. Above 1.0 good, above 2.0 excellent">Avg Sharpe</span></div>
  </div>
  <div class="stat">
    <div class="value {'positive' if avg_r > 0 else 'negative' if avg_r < 0 else 'neutral'}">{avg_r:+.2f}R</div>
    <div class="label"><span class="tip" data-tip="Average P&amp;L per trade in units of initial risk">Avg R</span></div>
  </div>
  <div class="stat">
    <div class="value">{avg_bars}</div>
    <div class="label"><span class="tip" data-tip="Average candles each trade was held open">Avg Bars</span></div>
  </div>
  <div class="stat">
    <div class="value">{be_count}</div>
    <div class="label"><span class="tip" data-tip="Times the SL was moved to entry price (breakeven)">SL &rarr; BE</span></div>
  </div>
  <div class="stat">
    <div class="value">{trail_count}</div>
    <div class="label"><span class="tip" data-tip="Times the SL was trailed forward with new boxes">SL Trailed</span></div>
  </div>
</div>

<!-- Charts -->
<div class="grid">

  <!-- Equity Curve -->
  <div class="card wide">
    <h2>Equity Curve</h2>
    <canvas id="equityChart"></canvas>
  </div>

  <!-- P&L per Trade -->
  <div class="card wide">
    <h2>P&L per Trade</h2>
    <canvas id="pnlChart"></canvas>
  </div>

  <!-- P&L by Symbol -->
  <div class="card">
    <h2>P&L by Symbol</h2>
    <canvas id="symPnlChart"></canvas>
  </div>

  <!-- Win/Loss Distribution -->
  <div class="card">
    <h2>Win / Loss / Breakeven</h2>
    <canvas id="winLossChart"></canvas>
  </div>

  <!-- Wins/Losses by Symbol -->
  <div class="card">
    <h2>Wins & Losses by Symbol</h2>
    <canvas id="symWLChart"></canvas>
  </div>

  <!-- Trade Duration -->
  <div class="card">
    <h2><span class="tip" data-tip="Number of candles each trade was held open">Trade Duration (bars)</span></h2>
    <canvas id="durationChart"></canvas>
  </div>

  <!-- R-Multiple per Trade -->
  <div class="card wide">
    <h2><span class="tip" data-tip="P&amp;L in multiples of initial risk. -1R = lost your risk, +2R = gained 2x risk">R-Multiple per Trade</span></h2>
    <canvas id="rMultChart"></canvas>
  </div>

  <!-- MAE vs MFE -->
  <div class="card wide">
    <h2><span class="tip" data-tip="MAE (red, downward) = worst unrealized loss during the trade. MFE (green, upward) = best unrealized profit.">MAE &amp; MFE per Trade</span></h2>
    <canvas id="maeMfeChart"></canvas>
  </div>

  <!-- MAE vs MFE Scatter (experimental) -->
  <div class="card wide">
    <h2><span class="tip" data-tip="Each dot is a trade. X = MAE (how much it went against you). Y = MFE (how much it went in your favor). Dots above the diagonal = good R:R.">Risk / Reward Scatter (MAE vs MFE)</span></h2>
    <canvas id="maeVsMfeScatter" style="max-height: 400px;"></canvas>
  </div>

</div>

{trade_viewer_html}

<!-- Gantt Timeline -->
<div class="card wide" style="margin-bottom:24px;">
  <h2><span class="tip" data-tip="When each trade was open. Green = win, Red = loss, Gray = breakeven">Trade Timeline</span></h2>
  <div class="gantt-toolbar">
    <button class="gantt-btn active" data-unit="auto" onclick="ganttSetUnit(this)">Auto</button>
    <button class="gantt-btn" data-unit="hour" onclick="ganttSetUnit(this)">Hours</button>
    <button class="gantt-btn" data-unit="day" onclick="ganttSetUnit(this)">Days</button>
    <button class="gantt-btn" data-unit="week" onclick="ganttSetUnit(this)">Weeks</button>
    <button class="gantt-btn" data-unit="month" onclick="ganttSetUnit(this)">Months</button>
    <div class="gantt-sep"></div>
    <button class="gantt-btn" onclick="ganttZoom(-0.3)" title="Zoom In">&#x2795; Zoom</button>
    <button class="gantt-btn" onclick="ganttZoom(0.3)" title="Zoom Out">&#x2796; Zoom</button>
    <button class="gantt-btn" onclick="ganttReset()" title="Reset view">Reset</button>
    <div class="gantt-legend">
      <span class="leg-win">Win</span>
      <span class="leg-loss">Loss</span>
      <span class="leg-be">BE</span>
    </div>
  </div>
  <div class="gantt-scroll">
    <canvas id="ganttChart" style="height:{gantt_height}px;"></canvas>
  </div>
</div>

<!-- Trade Table -->
<div class="card wide" style="margin-bottom:24px; overflow-x:auto; max-height:600px; overflow-y:auto;">
  <h2>All Trades</h2>
  <table class="trade-table">
    <thead>
      <tr><th>#</th><th>Symbol</th><th>Dir</th><th>Entry</th><th>SL</th><th>Exit</th><th>Lot</th><th><span class="tip" data-tip="Profit or loss in currency">P&amp;L</span></th><th><span class="tip" data-tip="P&amp;L in units of initial risk">R</span></th><th>Bars</th><th><span class="tip" data-tip="Time elapsed between entry and exit">Duration</span></th><th><span class="tip" data-tip="Max Adverse Excursion: worst unrealized P&amp;L during the trade">MAE</span></th><th><span class="tip" data-tip="Max Favorable Excursion: best unrealized P&amp;L during the trade">MFE</span></th><th><span class="tip" data-tip="SL moved to breakeven">BE</span></th><th><span class="tip" data-tip="SL trailed with new boxes">Trail</span></th><th>Time</th><th>Reason</th></tr>
    </thead>
    <tbody>
      {_build_trade_rows(trades)}
    </tbody>
  </table>
</div>

<script>
const chartFont = {{ family: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", size: 11 }};
const gridColor = '#333333';
const tickColor = '#ffffff';

Chart.defaults.color = tickColor;
Chart.defaults.font = chartFont;

// Equity Curve
new Chart(document.getElementById('equityChart'), {{
  type: 'line',
  data: {{
    labels: {json.dumps(list(range(len(equity))))},
    datasets: [{{
      label: 'Equity',
      data: {json.dumps(equity)},
      borderColor: '#ffffff',
      backgroundColor: 'rgba(255,255,255,0.05)',
      fill: true,
      tension: 0.3,
      pointRadius: 3,
      pointBackgroundColor: {json.dumps(["#22c55e" if i > 0 and equity[i] > equity[i-1] else "#ef4444" if i > 0 and equity[i] < equity[i-1] else "#ffffff" for i in range(len(equity))])},
    }}]
  }},
  options: {{
    responsive: true,
    plugins: {{ legend: {{ display: false }} }},
    scales: {{
      x: {{ title: {{ display: true, text: 'Trade #' }}, grid: {{ color: gridColor }} }},
      y: {{ title: {{ display: true, text: 'Equity' }}, grid: {{ color: gridColor }} }}
    }}
  }}
}});

// P&L per Trade
new Chart(document.getElementById('pnlChart'), {{
  type: 'bar',
  data: {{
    labels: {json.dumps(trade_labels)},
    datasets: [{{
      label: 'P&L',
      data: {json.dumps(pnl_values)},
      backgroundColor: {json.dumps(pnl_colors)},
      borderRadius: 4,
    }}]
  }},
  options: {{
    responsive: true,
    plugins: {{ legend: {{ display: false }} }},
    scales: {{
      x: {{ grid: {{ display: false }} }},
      y: {{ title: {{ display: true, text: 'P&L' }}, grid: {{ color: gridColor }} }}
    }}
  }}
}});

// P&L by Symbol
new Chart(document.getElementById('symPnlChart'), {{
  type: 'bar',
  data: {{
    labels: {json.dumps(symbols)},
    datasets: [{{
      label: 'Net P&L',
      data: {json.dumps(sym_pnl_values)},
      backgroundColor: {json.dumps(sym_pnl_colors)},
      borderRadius: 4,
    }}]
  }},
  options: {{
    responsive: true,
    indexAxis: 'y',
    plugins: {{ legend: {{ display: false }} }},
    scales: {{
      x: {{ grid: {{ color: gridColor }} }},
      y: {{ grid: {{ display: false }} }}
    }}
  }}
}});

// Win/Loss Doughnut
new Chart(document.getElementById('winLossChart'), {{
  type: 'doughnut',
  data: {{
    labels: ['Wins ({total_wins})', 'Losses ({total_losses})', 'Breakeven ({total_be})'],
    datasets: [{{
      data: [{total_wins}, {total_losses}, {total_be}],
      backgroundColor: ['#22c55e', '#ef4444', '#666666'],
      borderWidth: 0,
    }}]
  }},
  options: {{
    responsive: true,
    cutout: '65%',
    plugins: {{
      legend: {{ position: 'bottom', labels: {{ padding: 16 }} }}
    }}
  }}
}});

// Wins & Losses by Symbol (stacked)
new Chart(document.getElementById('symWLChart'), {{
  type: 'bar',
  data: {{
    labels: {json.dumps(symbols)},
    datasets: [
      {{ label: 'Wins', data: {json.dumps(sym_win_values)}, backgroundColor: '#22c55e', borderRadius: 4 }},
      {{ label: 'Losses', data: {json.dumps(sym_loss_values)}, backgroundColor: '#ef4444', borderRadius: 4 }},
    ]
  }},
  options: {{
    responsive: true,
    plugins: {{ legend: {{ position: 'bottom' }} }},
    scales: {{
      x: {{ stacked: true, grid: {{ display: false }} }},
      y: {{ stacked: true, grid: {{ color: gridColor }}, ticks: {{ stepSize: 1 }} }}
    }}
  }}
}});

// Duration
new Chart(document.getElementById('durationChart'), {{
  type: 'bar',
  data: {{
    labels: {json.dumps(trade_labels)},
    datasets: [{{
      label: 'Bars held',
      data: {json.dumps(durations)},
      backgroundColor: {json.dumps(dur_colors)},
      borderRadius: 4,
    }}]
  }},
  options: {{
    responsive: true,
    plugins: {{ legend: {{ display: false }} }},
    scales: {{
      x: {{ grid: {{ display: false }} }},
      y: {{ title: {{ display: true, text: 'Bars' }}, grid: {{ color: gridColor }} }}
    }}
  }}
}});

// R-Multiple per Trade
new Chart(document.getElementById('rMultChart'), {{
  type: 'bar',
  data: {{
    labels: {json.dumps(trade_labels)},
    datasets: [{{
      label: 'R-Multiple',
      data: {json.dumps(r_values)},
      backgroundColor: {json.dumps(r_colors)},
      borderRadius: 4,
    }}]
  }},
  options: {{
    responsive: true,
    plugins: {{ legend: {{ display: false }} }},
    scales: {{
      x: {{ grid: {{ display: false }} }},
      y: {{ title: {{ display: true, text: 'R' }}, grid: {{ color: gridColor }} }}
    }}
  }}
}});

// MAE & MFE per Trade
new Chart(document.getElementById('maeMfeChart'), {{
  type: 'bar',
  data: {{
    labels: {json.dumps(trade_labels)},
    datasets: [
      {{ label: 'MFE (best unrealized profit)', data: {json.dumps(mfe_values)}, backgroundColor: 'rgba(34,197,94,0.7)', borderRadius: 4 }},
      {{ label: 'MAE (worst unrealized loss)', data: {json.dumps(mae_values)}, backgroundColor: 'rgba(239,68,68,0.7)', borderRadius: 4 }},
    ]
  }},
  options: {{
    responsive: true,
    plugins: {{ legend: {{ position: 'bottom' }} }},
    scales: {{
      x: {{ grid: {{ display: false }} }},
      y: {{ title: {{ display: true, text: 'P&L Excursion' }}, grid: {{ color: gridColor }} }}
    }}
  }}
}});

// MAE vs MFE Scatter (experimental)
(function() {{
  const sd = {json.dumps(scatter_data)};
  if (!sd.length) return;
  const points = sd.map(d => ({{ x: d.x, y: d.y }}));
  const colors = sd.map(d => d.color);
  const labels = sd.map(d => d.label);
  const maxVal = Math.max(...sd.map(d => Math.max(d.x, d.y)), 1);
  new Chart(document.getElementById('maeVsMfeScatter'), {{
    type: 'scatter',
    data: {{
      datasets: [{{
        label: 'Trades',
        data: points,
        backgroundColor: colors,
        pointRadius: 7,
        pointHoverRadius: 10,
      }},
      {{
        label: '1:1 line',
        data: [{{ x: 0, y: 0 }}, {{ x: maxVal * 1.1, y: maxVal * 1.1 }}],
        type: 'line',
        borderColor: 'rgba(255,255,255,0.15)',
        borderDash: [6, 4],
        borderWidth: 1,
        pointRadius: 0,
        fill: false,
      }}]
    }},
    options: {{
      responsive: true,
      plugins: {{
        legend: {{ display: false }},
        tooltip: {{
          callbacks: {{
            label: function(ctx) {{
              if (ctx.datasetIndex !== 0) return null;
              const d = sd[ctx.dataIndex];
              return d.label + ' — MAE: ' + d.x + ', MFE: ' + d.y;
            }}
          }}
        }}
      }},
      scales: {{
        x: {{ title: {{ display: true, text: 'MAE (risk taken)' }}, grid: {{ color: gridColor }}, min: 0 }},
        y: {{ title: {{ display: true, text: 'MFE (reward reached)' }}, grid: {{ color: gridColor }}, min: 0 }}
      }}
    }}
  }});
}})();

// Gantt Timeline
let ganttChart = null;
let ganttOrigMin = null;
let ganttOrigMax = null;
let ganttUnit = null; // null = auto
(function() {{
  const gd = {json.dumps(gantt_entries)};
  if (!gd.length) return;
  const labels = gd.map(d => d.label);
  const bars = gd.map(d => {{
    const e = new Date(d.entry).getTime(), x = new Date(d.exit).getTime();
    return [Math.min(e, x), Math.max(e, x)];
  }});
  const colors = gd.map(d => d.pnl > 0 ? '#22c55e' : d.pnl < 0 ? '#ef4444' : '#666666');

  // Compute tight min/max with 5% padding
  const allTimes = bars.flat();
  const rawMin = Math.min(...allTimes);
  const rawMax = Math.max(...allTimes);
  const pad = Math.max((rawMax - rawMin) * 0.05, 3600000); // at least 1h padding
  ganttOrigMin = rawMin - pad;
  ganttOrigMax = rawMax + pad;

  ganttChart = new Chart(document.getElementById('ganttChart'), {{
    type: 'bar',
    data: {{ labels, datasets: [{{ data: bars, backgroundColor: colors, borderRadius: 6, barPercentage: 0.55 }}] }},
    options: {{
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: {{
        legend: {{ display: false }},
        tooltip: {{ callbacks: {{
          label: function(ctx) {{
            const d = gd[ctx.dataIndex];
            const fmt = (ms) => {{
              const dt = new Date(ms);
              return dt.toLocaleDateString('en-US', {{ month: 'short', day: 'numeric' }}) + ' ' + dt.toLocaleTimeString('en-US', {{ hour: '2-digit', minute: '2-digit', hour12: false }});
            }};
            return d.label + ' | ' + fmt(ctx.raw[0]) + ' → ' + fmt(ctx.raw[1]) + ' | P&L: ' + d.pnl + ' | ' + d.duration;
          }}
        }} }}
      }},
      scales: {{
        x: {{
          type: 'time',
          min: ganttOrigMin,
          max: ganttOrigMax,
          time: {{ tooltipFormat: 'MMM dd HH:mm' }},
          grid: {{ color: gridColor }}
        }},
        y: {{ grid: {{ display: false }} }}
      }}
    }}
  }});
}})();

function ganttSetUnit(btn) {{
  document.querySelectorAll('.gantt-toolbar .gantt-btn[data-unit]').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const unit = btn.dataset.unit;
  if (!ganttChart) return;
  const xScale = ganttChart.options.scales.x;
  if (unit === 'auto') {{
    ganttUnit = null;
    delete xScale.time.unit;
  }} else {{
    ganttUnit = unit;
    xScale.time.unit = unit;
  }}
  // Reset zoom when changing unit
  xScale.min = ganttOrigMin;
  xScale.max = ganttOrigMax;
  ganttChart.update();
}}

function ganttZoom(factor) {{
  if (!ganttChart) return;
  const xScale = ganttChart.options.scales.x;
  const curMin = xScale.min || ganttOrigMin;
  const curMax = xScale.max || ganttOrigMax;
  const range = curMax - curMin;
  const center = (curMin + curMax) / 2;
  const newRange = range * (1 + factor);
  if (newRange < 60000) return; // don't zoom below 1 minute
  xScale.min = center - newRange / 2;
  xScale.max = center + newRange / 2;
  ganttChart.update();
}}

function ganttReset() {{
  if (!ganttChart) return;
  const xScale = ganttChart.options.scales.x;
  xScale.min = ganttOrigMin;
  xScale.max = ganttOrigMax;
  ganttUnit = null;
  delete xScale.time.unit;
  document.querySelectorAll('.gantt-toolbar .gantt-btn[data-unit]').forEach(b => b.classList.remove('active'));
  document.querySelector('.gantt-toolbar .gantt-btn[data-unit="auto"]').classList.add('active');
  ganttChart.update();
}}

{trade_viewer_js}
</script>
</body>
</html>"""


def _parse_time(iso: str) -> datetime | None:
    if not iso:
        return None
    try:
        return datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except (ValueError, TypeError):
        return None


def _fmt_duration(entry_iso: str, exit_iso: str) -> str:
    e, x = _parse_time(entry_iso), _parse_time(exit_iso)
    if not e or not x:
        return "-"
    total_mins = int(abs((x - e).total_seconds()) // 60)
    if total_mins < 60:
        return f"{total_mins}m"
    hours, mins = divmod(total_mins, 60)
    if hours < 24:
        return f"{hours}h {mins}m" if mins else f"{hours}h"
    days, hours = divmod(hours, 24)
    return f"{days}d {hours}h" if hours else f"{days}d"


def _fmt_time_short(iso: str) -> str:
    dt = _parse_time(iso)
    if not dt:
        return "-"
    return dt.strftime("%b %d %H:%M")


def _fmt_pf(pf: Any) -> str:
    if pf == "Infinity" or pf == float("inf") or (isinstance(pf, (int, float)) and pf > 1e9):
        return "∞"
    return f"{pf:.2f}" if isinstance(pf, (int, float)) else str(pf)


def _build_trade_rows(trades: list[dict[str, Any]]) -> str:
    rows = []
    for i, t in enumerate(trades, 1):
        pnl = t["pnl"]
        cls = "positive" if pnl > 0 else "negative" if pnl < 0 else "neutral"
        sl = t.get("sl", t.get("sl_final", 0))
        bars = t.get("exit_bar", 0) - t.get("entry_bar", 0)
        r_mult = t.get("r_multiple", 0)
        r_cls = "positive" if r_mult > 0 else "negative" if r_mult < 0 else "neutral"
        mae = t.get("mae", 0)
        mfe = t.get("mfe", 0)
        be_icon = '<span class="badge-icon" title="SL moved to breakeven">&#9670;</span>' if t.get("sl_moved_be") else ""
        trail_icon = '<span class="badge-icon" title="SL trailed">&#8599;</span>' if t.get("sl_trailed") else ""
        et = t.get("entry_time", "")
        xt = t.get("exit_time", "")
        duration = _fmt_duration(et, xt)
        time_str = f"{_fmt_time_short(et)} &rarr; {_fmt_time_short(xt)}"
        dir_cls = "badge-long" if t["direction"] == "BULLISH" else "badge-short"
        dir_label = "LONG" if t["direction"] == "BULLISH" else "SHORT"
        rows.append(
            f'<tr>'
            f'<td class="mono">{i}</td>'
            f'<td><b>{t["symbol"]}</b></td>'
            f'<td><span class="badge {dir_cls}">{dir_label}</span></td>'
            f'<td class="mono">{t["entry"]:.5f}</td>'
            f'<td class="mono">{sl:.5f}</td>'
            f'<td class="mono">{t["exit"]:.5f}</td>'
            f'<td class="mono">{t["lot"]}</td>'
            f'<td class="mono {cls}">{pnl:+.2f}</td>'
            f'<td class="mono {r_cls}">{r_mult:+.2f}</td>'
            f'<td class="mono">{bars}</td>'
            f'<td class="dur-col">{duration}</td>'
            f'<td class="mono negative">{mae:.2f}</td>'
            f'<td class="mono positive">{mfe:.2f}</td>'
            f'<td>{be_icon}</td>'
            f'<td>{trail_icon}</td>'
            f'<td class="time-col">{time_str}</td>'
            f'<td>{t["exit_reason"]}</td>'
            f'</tr>'
        )
    return "\n      ".join(rows)
