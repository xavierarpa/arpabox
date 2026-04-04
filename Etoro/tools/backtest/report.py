"""Generate backtest report as markdown + JSONL summary."""

from __future__ import annotations

import json
from dataclasses import asdict
from pathlib import Path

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
                "sl": t.sl_price,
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
