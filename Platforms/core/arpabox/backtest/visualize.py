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
    for child in sorted(run_dir.iterdir()):
        if child.is_dir():
            candles_file = child / "candles.json"
            if candles_file.exists():
                with open(candles_file) as f:
                    candles_by_symbol[child.name] = json.load(f)

    html = _build_html(trades, summary, run_dir.name, candles_by_symbol)
    out = run_dir / "charts.html"
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)

    return out


def _build_html(
    trades: list[dict[str, Any]],
    summary: dict[str, Any],
    run_name: str,
    candles_by_symbol: dict[str, list[dict[str, Any]]] | None = None,
) -> str:
    """Build self-contained HTML with Chart.js charts."""

    # --- Prepare data series ---
    # Equity curve (cumulative P&L)
    initial = summary.get("total_initial_capital") or summary.get("initial_capital", 10_000)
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
        options_html = '<option value="-1">— Select a trade —</option>\n'
        for tv in tv_trades:
            pnl_cls = "positive" if tv["pnl"] > 0 else "negative" if tv["pnl"] < 0 else "neutral"
            options_html += f'      <option value="{tv["idx"]}">{tv["label"]}</option>\n'

        trade_viewer_html = f"""
<!-- Trade Viewer (Candlestick) -->
<div class="card wide" style="margin-bottom:24px;">
  <h2><span class="tip" data-tip="Select a trade to see the candlestick chart with entry, SL and exit markers">Trade Viewer</span></h2>
  <div class="tv-toolbar">
    <select class="tv-select" id="tvSelect" onchange="tvShowTrade(this.value)">
      {options_html}
    </select>
    <div class="tv-info" id="tvInfo"></div>
  </div>
  <div id="tradeViewerChart">
    <div class="tv-empty">Select a trade from the dropdown to view its candlestick chart.</div>
  </div>
</div>
"""
        trade_viewer_js = f"""
// --- Trade Viewer (lightweight-charts) ---
const tvCandles = {candles_json};
const tvTrades = {tv_trades_json};
let tvChart = null;
let tvSeries = null;

function isoToUnix(iso) {{
  if (!iso) return 0;
  return Math.floor(new Date(iso).getTime() / 1000);
}}

function tvShowTrade(idx) {{
  idx = parseInt(idx);
  const container = document.getElementById('tradeViewerChart');
  const infoEl = document.getElementById('tvInfo');

  if (idx < 0 || idx >= tvTrades.length) {{
    if (tvChart) {{ tvChart.remove(); tvChart = null; tvSeries = null; }}
    container.innerHTML = '<div class="tv-empty">Select a trade from the dropdown to view its candlestick chart.</div>';
    infoEl.innerHTML = '';
    return;
  }}

  const trade = tvTrades[idx];
  const candles = tvCandles[trade.symbol];
  if (!candles || !candles.length) {{
    container.innerHTML = '<div class="tv-empty">No candle data available for ' + trade.symbol + '.</div>';
    return;
  }}

  // Mostrar info del trade
  const dirBadge = trade.direction === 'BULLISH'
    ? '<span class="badge badge-long">LONG</span>'
    : '<span class="badge badge-short">SHORT</span>';
  const pnlCls = trade.pnl > 0 ? 'positive' : trade.pnl < 0 ? 'negative' : 'neutral';
  infoEl.innerHTML =
    dirBadge +
    ' <span class="tv-tag">Entry: ' + trade.entry.toFixed(2) + '</span>' +
    ' <span class="tv-tag">SL: ' + trade.sl.toFixed(2) + '</span>' +
    ' <span class="tv-tag">Exit: ' + trade.exit.toFixed(2) + '</span>' +
    ' <span class="tv-tag ' + pnlCls + '">P&L: ' + trade.pnl.toFixed(2) + '</span>' +
    ' <span class="tv-tag">R: ' + trade.r_multiple.toFixed(2) + '</span>' +
    ' <span class="tv-tag">Bars: ' + (trade.exit_bar - trade.entry_bar) + '</span>';

  // Preparar datos de velas
  const margin = 40;
  const start = Math.max(0, trade.entry_bar - margin);
  const end = Math.min(candles.length - 1, trade.exit_bar + Math.max(15, Math.round(margin / 3)));
  const sliceData = candles.slice(start, end + 1).map(c => ({{
    time: isoToUnix(c.t),
    open: c.o,
    high: c.h,
    low: c.l,
    close: c.c,
  }}));

  if (!sliceData.length) return;

  // Crear/recrear chart
  if (tvChart) {{ tvChart.remove(); tvChart = null; tvSeries = null; }}
  container.innerHTML = '';

  tvChart = LightweightCharts.createChart(container, {{
    width: container.clientWidth,
    height: 420,
    layout: {{ background: {{ color: '#0a0a0a' }}, textColor: '#cccccc' }},
    grid: {{ vertLines: {{ color: '#1a1a1a' }}, horzLines: {{ color: '#1a1a1a' }} }},
    crosshair: {{ mode: LightweightCharts.CrosshairMode.Normal }},
    timeScale: {{ borderColor: '#333333', timeVisible: true }},
    rightPriceScale: {{ borderColor: '#333333' }},
  }});

  tvSeries = tvChart.addCandlestickSeries({{
    upColor: '#22c55e',
    downColor: '#ef4444',
    borderDownColor: '#ef4444',
    borderUpColor: '#22c55e',
    wickDownColor: '#ef4444',
    wickUpColor: '#22c55e',
  }});

  tvSeries.setData(sliceData);

  // Líneas horizontales: SL, Box
  if (trade.sl > 0) {{
    tvSeries.createPriceLine({{ price: trade.sl, color: '#ef4444', lineWidth: 1, lineStyle: 2, title: 'SL', axisLabelVisible: true }});
  }}
  if (trade.sl_final > 0 && Math.abs(trade.sl_final - trade.sl) > 1e-6) {{
    tvSeries.createPriceLine({{ price: trade.sl_final, color: '#ff8800', lineWidth: 1, lineStyle: 2, title: 'SL final', axisLabelVisible: true }});
  }}
  if (trade.box_top > 0) {{
    tvSeries.createPriceLine({{ price: trade.box_top, color: '#3b82f6', lineWidth: 1, lineStyle: 1, title: 'Box Top' }});
    tvSeries.createPriceLine({{ price: trade.box_bottom, color: '#3b82f6', lineWidth: 1, lineStyle: 1, title: 'Box Bot' }});
  }}

  // Marcadores de entrada y salida
  const entryBar = trade.entry_bar - start;
  const exitBar = trade.exit_bar - start;
  const markers = [];
  if (entryBar >= 0 && entryBar < sliceData.length) {{
    markers.push({{
      time: sliceData[entryBar].time,
      position: trade.direction === 'BULLISH' ? 'belowBar' : 'aboveBar',
      color: '#3b82f6',
      shape: trade.direction === 'BULLISH' ? 'arrowUp' : 'arrowDown',
      text: 'Entry ' + trade.entry.toFixed(2),
    }});
  }}
  if (exitBar >= 0 && exitBar < sliceData.length) {{
    const exitColor = trade.pnl > 0 ? '#22c55e' : trade.pnl < 0 ? '#ef4444' : '#666666';
    markers.push({{
      time: sliceData[exitBar].time,
      position: trade.direction === 'BULLISH' ? 'aboveBar' : 'belowBar',
      color: exitColor,
      shape: trade.direction === 'BULLISH' ? 'arrowDown' : 'arrowUp',
      text: 'Exit ' + trade.exit.toFixed(2),
    }});
  }}
  markers.sort((a, b) => a.time - b.time);
  tvSeries.setMarkers(markers);

  // Ajustar vista al rango visible
  tvChart.timeScale().fitContent();

  // Responsive
  new ResizeObserver(() => {{
    if (tvChart) tvChart.applyOptions({{ width: container.clientWidth }});
  }}).observe(container);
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
  canvas {{ max-height: 320px; }}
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
  #tradeViewerChart {{ width: 100%; height: 420px; border-radius: 8px; overflow: hidden; }}
  .tv-empty {{ color: #666666; text-align: center; padding: 60px 0; font-size: 0.9rem; }}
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
            f'<td class="mono">{t["entry"]:.2f}</td>'
            f'<td class="mono">{sl:.2f}</td>'
            f'<td class="mono">{t["exit"]:.2f}</td>'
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
