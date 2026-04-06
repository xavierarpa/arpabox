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

    html = _build_html(trades, summary, run_dir.name)
    out = run_dir / "charts.html"
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)

    return out


def _build_html(
    trades: list[dict[str, Any]],
    summary: dict[str, Any],
    run_name: str,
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
    pnl_colors = ["#22c55e" if p > 0 else "#ef4444" if p < 0 else "#94a3b8" for p in pnl_values]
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
    sym_pnl_colors = ["#22c55e" if v > 0 else "#ef4444" if v < 0 else "#94a3b8" for v in sym_pnl_values]
    sym_win_values = [sym_wins.get(s, 0) for s in symbols]
    sym_loss_values = [sym_losses.get(s, 0) for s in symbols]

    # Win/Loss/BE counts
    total_wins = sum(1 for t in trades if t["pnl"] > 0)
    total_losses = sum(1 for t in trades if t["pnl"] < 0)
    total_be = sum(1 for t in trades if t["pnl"] == 0)

    # Trade durations (bars held)
    durations = [t.get("exit_bar", 0) - t.get("entry_bar", 0) for t in trades]
    dur_colors = ["#22c55e" if trades[i]["pnl"] > 0 else "#ef4444" if trades[i]["pnl"] < 0 else "#94a3b8" for i in range(len(trades))]

    # R-multiples
    r_values = [round(t.get("r_multiple", 0), 2) for t in trades]
    r_colors = ["#22c55e" if r > 0 else "#ef4444" if r < 0 else "#94a3b8" for r in r_values]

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

    # Average trade duration (human-readable)
    _durations_secs: list[float] = []
    for t in trades:
        _e, _x = _parse_time(t.get("entry_time", "")), _parse_time(t.get("exit_time", ""))
        if _e and _x:
            _durations_secs.append(abs((_x - _e).total_seconds()))
    avg_duration_str = _fmt_seconds(sum(_durations_secs) / len(_durations_secs)) if _durations_secs else "-"

    # Gantt adaptive time unit
    if gantt_entries:
        _all_times = []
        for g in gantt_entries:
            _et, _xt = _parse_time(g["entry"]), _parse_time(g["exit"])
            if _et: _all_times.append(_et)
            if _xt: _all_times.append(_xt)
        if _all_times:
            _span_secs = (max(_all_times) - min(_all_times)).total_seconds()
            if _span_secs < 7200:          # < 2h
                gantt_time_unit = 'minute'
                gantt_time_fmt = 'HH:mm'
            elif _span_secs < 172800:      # < 2d
                gantt_time_unit = 'hour'
                gantt_time_fmt = 'MMM dd HH:mm'
            elif _span_secs < 5184000:     # < 60d
                gantt_time_unit = 'day'
                gantt_time_fmt = 'MMM dd'
            elif _span_secs < 63072000:    # < 2y
                gantt_time_unit = 'month'
                gantt_time_fmt = 'MMM yyyy'
            else:
                gantt_time_unit = 'year'
                gantt_time_fmt = 'yyyy'
        else:
            gantt_time_unit = 'day'
            gantt_time_fmt = 'MMM dd HH:mm'
    else:
        gantt_time_unit = 'day'
        gantt_time_fmt = 'MMM dd HH:mm'

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ArpaBox Backtest — {run_name}</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4"></script>
<script src="https://cdn.jsdelivr.net/npm/chartjs-adapter-date-fns@3/dist/chartjs-adapter-date-fns.bundle.min.js"></script>
<style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0f172a; color: #e2e8f0; padding: 24px; }}
  h1 {{ font-size: 1.6rem; margin-bottom: 4px; color: #f8fafc; }}
  .subtitle {{ color: #94a3b8; margin-bottom: 24px; font-size: 0.9rem; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(350px, 1fr)); gap: 20px; margin-bottom: 24px; }}
  .card {{ background: #1e293b; border-radius: 12px; padding: 20px; border: 1px solid #334155; }}
  .card h2 {{ font-size: 1rem; color: #94a3b8; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em; }}
  .stats {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin-bottom: 24px; }}
  .stat {{ background: #1e293b; border-radius: 10px; padding: 16px; border: 1px solid #334155; text-align: center; }}
  .stat .value {{ font-size: 1.5rem; font-weight: 700; color: #f8fafc; }}
  .stat .label {{ font-size: 0.75rem; color: #64748b; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.05em; }}
  .positive {{ color: #22c55e !important; }}
  .negative {{ color: #ef4444 !important; }}
  .neutral {{ color: #94a3b8 !important; }}
  canvas {{ max-height: 320px; }}
  .wide {{ grid-column: 1 / -1; }}
  .trade-table {{ width: 100%; border-collapse: collapse; font-size: 0.8rem; }}
  .trade-table th {{ text-align: left; padding: 10px 8px; color: #94a3b8; border-bottom: 2px solid #334155; font-weight: 600; text-transform: uppercase; font-size: 0.68rem; position: sticky; top: 0; background: #1e293b; z-index: 5; cursor: pointer; user-select: none; white-space: nowrap; }}
  .trade-table th:hover {{ color: #e2e8f0; }}
  .trade-table th .sort-arrow {{ font-size: 0.6rem; margin-left: 4px; opacity: 0.4; }}
  .trade-table th.sort-asc .sort-arrow {{ opacity: 1; }}
  .trade-table th.sort-desc .sort-arrow {{ opacity: 1; }}
  .trade-table td {{ padding: 8px; border-bottom: 1px solid #1e293b44; }}
  .trade-table tbody tr:nth-child(even) {{ background: #1e293b88; }}
  .trade-table tbody tr:hover {{ background: #334155; }}
  .trade-table .mono {{ font-family: 'SF Mono', 'Cascadia Code', 'Consolas', monospace; font-size: 0.74rem; }}
  .tip {{ position: relative; cursor: help; border-bottom: 1px dotted #64748b; }}
  .tip::after {{ content: attr(data-tip); position: absolute; bottom: calc(100% + 6px); left: 50%; transform: translateX(-50%); background: #0f172a; border: 1px solid #475569; color: #cbd5e1; padding: 8px 12px; border-radius: 8px; font-size: 0.75rem; max-width: 320px; white-space: normal; pointer-events: none; opacity: 0; transition: opacity 0.15s; z-index: 100; font-weight: 400; text-transform: none; letter-spacing: normal; box-shadow: 0 4px 12px rgba(0,0,0,0.4); }}
  .tip:hover::after {{ opacity: 1; }}
  .badge {{ display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 0.68rem; font-weight: 600; }}
  .badge-long {{ background: #22c55e22; color: #22c55e; }}
  .badge-short {{ background: #ef444422; color: #ef4444; }}
  .badge-icon {{ font-size: 0.8rem; }}
  .time-col {{ font-size: 0.7rem; color: #94a3b8; white-space: nowrap; }}
  .dur-col {{ font-weight: 600; color: #e2e8f0; white-space: nowrap; }}
  .gantt-scroll {{ max-height: 500px; overflow-y: auto; overflow-x: auto; }}
  .gantt-scroll canvas {{ max-height: none !important; }}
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
    <div class="value">{avg_duration_str}</div>
    <div class="label"><span class="tip" data-tip="Average wall-clock time a trade was held open">Avg Duration</span></div>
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

<!-- Gantt Timeline -->
<div class="card wide" style="margin-bottom:24px;">
  <h2><span class="tip" data-tip="When each trade was open. Green = win, Red = loss, Gray = breakeven">Trade Timeline</span></h2>
  <div class="gantt-scroll">
    <canvas id="ganttChart" style="height:{gantt_height}px;"></canvas>
  </div>
</div>

<!-- Trade Table -->
<div class="card wide" style="margin-bottom:24px; overflow-x:auto; max-height:600px; overflow-y:auto;">
  <h2>All Trades</h2>
  <table class="trade-table">
    <thead>
      <tr><th data-col="0"># <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="1">Symbol <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="2">Dir <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="3">Entry <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="4">SL <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="5">Exit <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="6">Lot <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="7"><span class="tip" data-tip="Profit or loss in currency">P&amp;L</span> <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="8"><span class="tip" data-tip="P&amp;L in units of initial risk">R</span> <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="9">Bars <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="10"><span class="tip" data-tip="Time elapsed between entry and exit">Duration</span> <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="11"><span class="tip" data-tip="Max Adverse Excursion: worst unrealized P&amp;L during the trade">MAE</span> <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="12"><span class="tip" data-tip="Max Favorable Excursion: best unrealized P&amp;L during the trade">MFE</span> <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="13"><span class="tip" data-tip="SL moved to breakeven">BE</span> <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="14"><span class="tip" data-tip="SL trailed with new boxes">Trail</span> <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="15">Time <span class="sort-arrow">&#x25B2;&#x25BC;</span></th><th data-col="16">Reason <span class="sort-arrow">&#x25B2;&#x25BC;</span></th></tr>
    </thead>
    <tbody>
      {_build_trade_rows(trades)}
    </tbody>
  </table>
</div>

<script>
const chartFont = {{ family: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", size: 11 }};
const gridColor = '#334155';
const tickColor = '#64748b';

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
      borderColor: '#3b82f6',
      backgroundColor: 'rgba(59,130,246,0.1)',
      fill: true,
      tension: 0.3,
      pointRadius: 3,
      pointBackgroundColor: {json.dumps(["#22c55e" if i > 0 and equity[i] > equity[i-1] else "#ef4444" if i > 0 and equity[i] < equity[i-1] else "#3b82f6" for i in range(len(equity))])},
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
      backgroundColor: ['#22c55e', '#ef4444', '#94a3b8'],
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
(function() {{
  const gd = {json.dumps(gantt_entries)};
  if (!gd.length) return;
  const labels = gd.map(d => d.label);
  const bars = gd.map(d => {{
    const e = new Date(d.entry).getTime(), x = new Date(d.exit).getTime();
    return [Math.min(e, x), Math.max(e, x)];
  }});
  const colors = gd.map(d => d.pnl > 0 ? '#22c55e' : d.pnl < 0 ? '#ef4444' : '#64748b');
  const allTs = bars.flat();
  const pad = (Math.max(...allTs) - Math.min(...allTs)) * 0.03 || 3600000;
  const xMin = Math.min(...allTs) - pad;
  const xMax = Math.max(...allTs) + pad;
  new Chart(document.getElementById('ganttChart'), {{
    type: 'bar',
    data: {{ labels, datasets: [{{ data: bars, backgroundColor: colors, borderRadius: 6, barPercentage: 0.55 }}] }},
    options: {{
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: {{
        legend: {{ display: false }},
        tooltip: {{ callbacks: {{
          label: function(ctx) {{
            const d = gd[ctx.dataIndex];
            return d.label + ' | P&L: ' + d.pnl + ' | ' + d.duration;
          }}
        }} }}
      }},
      scales: {{
        x: {{ type: 'time', min: xMin, max: xMax, time: {{ unit: '{gantt_time_unit}', displayFormats: {{ '{gantt_time_unit}': '{gantt_time_fmt}' }}, tooltipFormat: 'MMM dd HH:mm' }}, grid: {{ color: gridColor }} }},
        y: {{ grid: {{ display: false }} }}
      }}
    }}
  }});
}})();

// Sortable table
(function() {{
  const table = document.querySelector('.trade-table');
  if (!table) return;
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');
  const ths = thead.querySelectorAll('th');
  const originalRows = Array.from(tbody.querySelectorAll('tr'));
  let sortCol = -1, sortDir = 0; // 0=none, 1=asc, 2=desc

  function parseCellValue(row, col) {{
    const cell = row.children[col];
    if (!cell) return '';
    const txt = cell.textContent.trim().replace(/[^\d.\-eE+]/g, '');
    const num = parseFloat(txt);
    return isNaN(num) ? cell.textContent.trim().toLowerCase() : num;
  }}

  ths.forEach(th => {{
    th.addEventListener('click', function() {{
      const col = parseInt(this.dataset.col);
      if (col === sortCol) {{
        sortDir = (sortDir + 1) % 3;
      }} else {{
        sortCol = col;
        sortDir = 1;
      }}
      ths.forEach(h => h.classList.remove('sort-asc', 'sort-desc'));
      if (sortDir === 1) this.classList.add('sort-asc');
      else if (sortDir === 2) this.classList.add('sort-desc');

      let rows;
      if (sortDir === 0) {{
        rows = originalRows.slice();
      }} else {{
        rows = originalRows.slice().sort((a, b) => {{
          const va = parseCellValue(a, col), vb = parseCellValue(b, col);
          let cmp = 0;
          if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
          else cmp = String(va).localeCompare(String(vb));
          return sortDir === 1 ? cmp : -cmp;
        }});
      }}
      tbody.innerHTML = '';
      rows.forEach(r => tbody.appendChild(r));
    }});
  }});
}})();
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


def _fmt_seconds(secs: float) -> str:
    total_mins = int(secs // 60)
    if total_mins < 1:
        return f"{int(secs)}s"
    if total_mins < 60:
        return f"{total_mins}m"
    hours, mins = divmod(total_mins, 60)
    if hours < 24:
        return f"{hours}h {mins}m" if mins else f"{hours}h"
    days, hours = divmod(hours, 24)
    return f"{days}d {hours}h" if hours else f"{days}d"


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
