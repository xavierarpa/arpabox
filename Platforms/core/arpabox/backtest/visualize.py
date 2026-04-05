"""Generate interactive HTML charts from backtest results.

Uses Chart.js via CDN — no Python dependencies needed.
Reads trades.jsonl + summary.json and produces a self-contained HTML file.
"""

from __future__ import annotations

import json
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

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ArpaBox Backtest — {run_name}</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4"></script>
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
  .trade-table th {{ text-align: left; padding: 8px 6px; color: #64748b; border-bottom: 1px solid #334155; font-weight: 600; text-transform: uppercase; font-size: 0.7rem; }}
  .trade-table td {{ padding: 6px; border-bottom: 1px solid #1e293b; }}
  .trade-table tr:hover {{ background: #334155; }}
</style>
</head>
<body>

<h1>ArpaBox Backtest Report</h1>
<p class="subtitle">{run_name} &nbsp;|&nbsp; {summary.get('period', '')} &nbsp;|&nbsp; {summary.get('candles', '')} candles &nbsp;|&nbsp; {len(trades)} trades</p>

<!-- Stats Cards -->
<div class="stats">
  <div class="stat">
    <div class="value">{m.get('total_trades', len(trades))}</div>
    <div class="label">Total Trades</div>
  </div>
  <div class="stat">
    <div class="value {'positive' if m.get('win_rate', 0) >= 0.5 else 'negative'}">{m.get('win_rate', 0):.1%}</div>
    <div class="label">Win Rate</div>
  </div>
  <div class="stat">
    <div class="value {'positive' if m.get('net_pnl', 0) > 0 else 'negative' if m.get('net_pnl', 0) < 0 else 'neutral'}">{m.get('net_pnl', 0):+,.2f}</div>
    <div class="label">Net P&L</div>
  </div>
  <div class="stat">
    <div class="value">{_fmt_pf(m.get('profit_factor', 0))}</div>
    <div class="label">Profit Factor</div>
  </div>
  <div class="stat">
    <div class="value {'positive' if m.get('expectancy', 0) > 0 else 'negative'}">{m.get('expectancy', 0):+,.2f}</div>
    <div class="label">Expectancy</div>
  </div>
  <div class="stat">
    <div class="value">{m.get('kelly_fraction', 0):.3f}</div>
    <div class="label">Kelly</div>
  </div>
  <div class="stat">
    <div class="value negative">{m.get('worst_instrument_drawdown_pct', 0):.1%}</div>
    <div class="label">Worst DD</div>
  </div>
  <div class="stat">
    <div class="value">{m.get('avg_sharpe_ratio', 0):.2f}</div>
    <div class="label">Avg Sharpe</div>
  </div>
  <div class="stat">
    <div class="value {'positive' if avg_r > 0 else 'negative' if avg_r < 0 else 'neutral'}">{avg_r:+.2f}R</div>
    <div class="label">Avg R-Multiple</div>
  </div>
  <div class="stat">
    <div class="value">{avg_bars}</div>
    <div class="label">Avg Bars Held</div>
  </div>
  <div class="stat">
    <div class="value">{be_count}</div>
    <div class="label">SL → BE Moves</div>
  </div>
  <div class="stat">
    <div class="value">{trail_count}</div>
    <div class="label">SL Trailed</div>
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
    <h2>Trade Duration (bars)</h2>
    <canvas id="durationChart"></canvas>
  </div>

  <!-- R-Multiple per Trade -->
  <div class="card wide">
    <h2>R-Multiple per Trade</h2>
    <canvas id="rMultChart"></canvas>
  </div>

  <!-- MAE vs MFE -->
  <div class="card wide">
    <h2>MAE &amp; MFE per Trade</h2>
    <canvas id="maeMfeChart"></canvas>
  </div>

</div>

<!-- Trade Table -->
<div class="card wide" style="margin-bottom:24px; overflow-x:auto;">
  <h2>All Trades</h2>
  <table class="trade-table">
    <thead>
      <tr><th>#</th><th>Symbol</th><th>Type</th><th>Dir</th><th>Entry</th><th>SL</th><th>Exit</th><th>Lot</th><th>P&L</th><th>R</th><th>Bars</th><th>MAE</th><th>MFE</th><th>BE</th><th>Trail</th><th>Entry Time</th><th>Exit Time</th><th>Reason</th></tr>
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
      {{ label: 'MFE (favorable)', data: {json.dumps(mfe_values)}, backgroundColor: 'rgba(34,197,94,0.7)', borderRadius: 4 }},
      {{ label: 'MAE (adverse)', data: {json.dumps([-v for v in mae_values])}, backgroundColor: 'rgba(239,68,68,0.7)', borderRadius: 4 }},
    ]
  }},
  options: {{
    responsive: true,
    plugins: {{ legend: {{ position: 'bottom' }} }},
    scales: {{
      x: {{ grid: {{ display: false }} }},
      y: {{ title: {{ display: true, text: 'Excursion' }}, grid: {{ color: gridColor }} }}
    }}
  }}
}});
</script>
</body>
</html>"""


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
        be = "✓" if t.get("sl_moved_be") else ""
        trail = "✓" if t.get("sl_trailed") else ""
        entry_time = t.get("entry_time", "")
        exit_time = t.get("exit_time", "")
        rows.append(
            f'<tr><td>{i}</td><td>{t["symbol"]}</td><td>{t["type"]}</td>'
            f'<td>{t["direction"]}</td><td>{t["entry"]:.2f}</td><td>{sl:.2f}</td>'
            f'<td>{t["exit"]:.2f}</td><td>{t["lot"]}</td>'
            f'<td class="{cls}">{pnl:+.2f}</td>'
            f'<td class="{r_cls}">{r_mult:+.2f}</td><td>{bars}</td>'
            f'<td class="negative">{mae:.2f}</td><td class="positive">{mfe:.2f}</td>'
            f'<td>{be}</td><td>{trail}</td>'
            f'<td>{entry_time}</td><td>{exit_time}</td>'
            f'<td>{t["exit_reason"]}</td></tr>'
        )
    return "\n      ".join(rows)
