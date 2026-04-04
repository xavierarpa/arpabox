"""Generate backtest report as markdown + JSONL summary."""

from __future__ import annotations

import json
from dataclasses import asdict
from pathlib import Path
from typing import Any

from .engine import BacktestResult
from .metrics import Metrics, compute_metrics
from .monte_carlo import MonteCarloResult, monte_carlo_equity


def generate_report(
    result: BacktestResult,
    output_dir: Path,
    mc_iterations: int = 10_000,
) -> Path:
    """Compute metrics + Monte Carlo and write report files.

    Returns path to the markdown report.
    """
    output_dir.mkdir(parents=True, exist_ok=True)

    pnls = [t.pnl for t in result.trades]
    metrics = compute_metrics(pnls, result.equity_curve, result.initial_capital)
    mc = monte_carlo_equity(pnls, result.initial_capital, mc_iterations)

    # JSONL trade log
    trades_path = output_dir / "trades.jsonl"
    with open(trades_path, "w") as f:
        for t in result.trades:
            row = {
                "type": t.signal.type.value,
                "direction": t.direction.value,
                "entry": t.entry_price,
                "sl": t.original_sl_price if t.original_sl_price else t.sl_price,
                "sl_final": t.sl_price,
                "exit": t.exit_price,
                "lot": t.lot,
                "pnl": round(t.pnl, 2),
                "entry_bar": t.entry_bar,
                "exit_bar": t.exit_bar,
                "exit_reason": t.exit_reason,
            }
            f.write(json.dumps(row) + "\n")

    # Summary JSON
    summary_path = output_dir / "summary.json"
    summary = {
        "metrics": asdict(metrics),
        "monte_carlo": asdict(mc),
        "initial_capital": result.initial_capital,
        "final_equity": result.equity_curve[-1] if result.equity_curve else result.initial_capital,
    }
    with open(summary_path, "w") as f:
        json.dump(summary, f, indent=2)

    # Markdown report
    md_path = output_dir / "report.md"
    md = _build_markdown(metrics, mc, result)
    with open(md_path, "w") as f:
        f.write(md)

    return md_path


def _build_markdown(m: Metrics, mc: MonteCarloResult, r: BacktestResult) -> str:
    final = r.equity_curve[-1] if r.equity_curve else r.initial_capital
    return f"""# ArpaBox Backtest Report

## Performance Summary

| Metric | Value |
|--------|-------|
| Total trades | {m.total_trades} |
| Win rate | {m.win_rate:.1%} |
| Profit factor | {m.profit_factor:.2f} |
| Expectancy | {m.expectancy:.2f} |
| Net P&L | {m.net_pnl:.2f} |
| Max drawdown | {m.max_drawdown_pct:.1%} ({m.max_drawdown_abs:.2f}) |
| Sharpe ratio | {m.sharpe_ratio:.2f} |
| Kelly fraction | {m.kelly_fraction:.3f} |
| Final equity | {final:.2f} |

## Monte Carlo ({mc.iterations:,} iterations)

| Metric | Value |
|--------|-------|
| Median final equity | {mc.median_final_equity:.2f} |
| 5th percentile | {mc.p5_equity:.2f} |
| 95th percentile | {mc.p95_equity:.2f} |
| Probability of ruin (50% DD) | {mc.prob_ruin:.2%} |
| Median max drawdown | {mc.median_max_drawdown_pct:.1%} |

## Trade Distribution

- Wins: {m.wins} (avg {m.avg_win:.2f})
- Losses: {m.losses} (avg {m.avg_loss:.2f})
"""


# ---------------------------------------------------------------------------
# Consolidated report across all instruments
# ---------------------------------------------------------------------------


def generate_consolidated_report(run_dir: Path, period: str, count: int) -> Path:
    """Read each instrument's summary.json and produce a single overview report."""
    summaries: list[tuple[str, dict[str, Any]]] = []
    for child in sorted(run_dir.iterdir()):
        summary_file = child / "summary.json"
        if child.is_dir() and summary_file.exists():
            with open(summary_file) as f:
                summaries.append((child.name, json.load(f)))

    if not summaries:
        return run_dir / "REPORT.md"

    # Aggregate
    total_trades = sum(s["metrics"]["total_trades"] for _, s in summaries)
    total_wins = sum(s["metrics"]["wins"] for _, s in summaries)
    total_losses = sum(s["metrics"]["losses"] for _, s in summaries)
    total_pnl = sum(s["metrics"]["net_pnl"] for _, s in summaries)
    overall_wr = total_wins / total_trades if total_trades else 0.0
    capital = summaries[0][1]["initial_capital"]

    # Build markdown
    lines = [
        f"# ArpaBox Consolidated Backtest Report",
        f"",
        f"**Run:** `{run_dir.name}` &nbsp;|&nbsp; **Period:** {period} &nbsp;|&nbsp; **Candles:** {count}",
        f"",
        f"---",
        f"",
        f"## Portfolio Overview",
        f"",
        f"| Metric | Value |",
        f"|--------|-------|",
        f"| Instruments | {len(summaries)} |",
        f"| Total trades | {total_trades} |",
        f"| Total wins / losses | {total_wins} / {total_losses} |",
        f"| Overall win rate | {overall_wr:.1%} |",
        f"| Combined net P&L | {total_pnl:.2f} |",
        f"| Initial capital (per instrument) | {capital:.2f} |",
        f"",
        f"---",
        f"",
        f"## Per-Instrument Summary",
        f"",
        f"| Symbol | Trades | Win Rate | Net P&L | Final Equity | Max DD | Sharpe | Profit Factor |",
        f"|--------|--------|----------|---------|--------------|--------|--------|---------------|",
    ]

    best_pnl = ("", float("-inf"))
    worst_pnl = ("", float("inf"))

    for sym, s in summaries:
        m = s["metrics"]
        wr = f"{m['win_rate']:.0%}"
        pnl = m["net_pnl"]
        final = s["final_equity"]
        dd = f"{m['max_drawdown_pct']:.1%}"
        sharpe = f"{m['sharpe_ratio']:.2f}"
        pf_raw = m["profit_factor"]
        pf = "∞" if pf_raw == float("inf") or pf_raw > 1e9 else f"{pf_raw:.2f}"
        pnl_str = f"{pnl:+.2f}"

        lines.append(
            f"| {sym} | {m['total_trades']} | {wr} | {pnl_str} | {final:.2f} | {dd} | {sharpe} | {pf} |"
        )

        if pnl > best_pnl[1]:
            best_pnl = (sym, pnl)
        if pnl < worst_pnl[1]:
            worst_pnl = (sym, pnl)

    # Monte Carlo summary
    lines += [
        f"",
        f"---",
        f"",
        f"## Monte Carlo Summary",
        f"",
        f"| Symbol | Median Equity | P5 | P95 | P(Ruin) | Median Max DD |",
        f"|--------|---------------|----|-----|---------|---------------|",
    ]
    for sym, s in summaries:
        mc = s["monte_carlo"]
        lines.append(
            f"| {sym} | {mc['median_final_equity']:.2f} | {mc['p5_equity']:.2f} "
            f"| {mc['p95_equity']:.2f} | {mc['prob_ruin']:.2%} | {mc['median_max_drawdown_pct']:.1%} |"
        )

    # Highlights
    lines += [
        f"",
        f"---",
        f"",
        f"## Highlights",
        f"",
        f"- **Best performer:** {best_pnl[0]} ({best_pnl[1]:+.2f})",
        f"- **Worst performer:** {worst_pnl[0]} ({worst_pnl[1]:+.2f})",
        f"- **Instruments with 0 trades:** {', '.join(sym for sym, s in summaries if s['metrics']['total_trades'] == 0) or 'none'}",
        f"",
    ]

    md_path = run_dir / "REPORT.md"
    with open(md_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    return md_path
