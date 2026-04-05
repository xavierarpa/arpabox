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
            risk_pts = abs(t.entry_price - t.original_sl_price) if t.original_sl_price else 0
            pnl_pts = (t.exit_price - t.entry_price) * (1 if t.direction.value == "BULLISH" else -1) if t.exit_price else 0
            r_multiple = pnl_pts / risk_pts if risk_pts > 0 else 0.0
            box_height = t.box_top - t.box_bottom if t.box_top else 0
            row = {
                "type": t.signal.type.value,
                "direction": t.direction.value,
                "entry": t.entry_price,
                "sl": t.original_sl_price if t.original_sl_price else t.sl_price,
                "sl_final": t.sl_price,
                "exit": t.exit_price,
                "lot": t.lot,
                "pnl": round(t.pnl, 2),
                "r_multiple": round(r_multiple, 2),
                "entry_bar": t.entry_bar,
                "exit_bar": t.exit_bar,
                "bars_held": (t.exit_bar - t.entry_bar) if t.exit_bar is not None else 0,
                "entry_time": t.entry_time,
                "exit_time": t.exit_time,
                "exit_reason": t.exit_reason,
                "sl_moved_be": t.sl_moved_be,
                "sl_trailed": t.sl_trailed,
                "box_top": round(t.box_top, 5),
                "box_bottom": round(t.box_bottom, 5),
                "box_height": round(box_height, 5),
                "mae": round(t.mae, 2),
                "mfe": round(t.mfe, 2),
            }
            f.write(json.dumps(row) + "\n")

    # Summary JSON
    # Derived trade stats
    bars_held = [(t.exit_bar - t.entry_bar) for t in result.trades if t.exit_bar is not None]
    be_count = sum(1 for t in result.trades if t.sl_moved_be)
    trail_count = sum(1 for t in result.trades if t.sl_trailed)
    r_multiples = []
    for t in result.trades:
        risk = abs(t.entry_price - t.original_sl_price) if t.original_sl_price else 0
        if risk > 0 and t.exit_price is not None:
            pts = (t.exit_price - t.entry_price) * (1 if t.direction.value == "BULLISH" else -1)
            r_multiples.append(pts / risk)

    summary_path = output_dir / "summary.json"
    summary = {
        "metrics": asdict(metrics),
        "monte_carlo": asdict(mc),
        "initial_capital": result.initial_capital,
        "final_equity": result.equity_curve[-1] if result.equity_curve else result.initial_capital,
        "trade_stats": {
            "avg_bars_held": round(sum(bars_held) / len(bars_held), 1) if bars_held else 0,
            "min_bars_held": min(bars_held) if bars_held else 0,
            "max_bars_held": max(bars_held) if bars_held else 0,
            "sl_moved_to_be": be_count,
            "sl_trailed": trail_count,
            "avg_r_multiple": round(sum(r_multiples) / len(r_multiples), 2) if r_multiples else 0,
            "best_r": round(max(r_multiples), 2) if r_multiples else 0,
            "worst_r": round(min(r_multiples), 2) if r_multiples else 0,
            "avg_mae": round(sum(t.mae for t in result.trades) / len(result.trades), 2) if result.trades else 0,
            "avg_mfe": round(sum(t.mfe for t in result.trades) / len(result.trades), 2) if result.trades else 0,
        },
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


def _aggregate_trade_stats(
    all_trades: list[dict], summaries: list[tuple[str, dict]]
) -> dict:
    """Build aggregated trade_stats from per-instrument summaries & trades."""
    bars = [t.get("bars_held", t.get("exit_bar", 0) - t.get("entry_bar", 0)) for t in all_trades]
    r_vals = [t.get("r_multiple", 0) for t in all_trades if t.get("r_multiple") is not None]
    mae_vals = [t.get("mae", 0) for t in all_trades]
    mfe_vals = [t.get("mfe", 0) for t in all_trades]
    be_count = sum(s.get("trade_stats", {}).get("sl_moved_to_be", 0) for _, s in summaries)
    trail_count = sum(s.get("trade_stats", {}).get("sl_trailed", 0) for _, s in summaries)
    return {
        "avg_bars_held": round(sum(bars) / len(bars), 1) if bars else 0,
        "min_bars_held": min(bars) if bars else 0,
        "max_bars_held": max(bars) if bars else 0,
        "sl_moved_to_be": be_count,
        "sl_trailed": trail_count,
        "avg_r_multiple": round(sum(r_vals) / len(r_vals), 2) if r_vals else 0,
        "best_r": round(max(r_vals), 2) if r_vals else 0,
        "worst_r": round(min(r_vals), 2) if r_vals else 0,
        "avg_mae": round(sum(mae_vals) / len(mae_vals), 2) if mae_vals else 0,
        "avg_mfe": round(sum(mfe_vals) / len(mfe_vals), 2) if mfe_vals else 0,
    }


def generate_consolidated_report(run_dir: Path, period: str, count: int) -> Path:
    """Read each instrument's summary.json and produce a single overview report.

    Also writes consolidated ``summary.json`` and ``trades.jsonl`` at the run
    root so every artefact that exists per-instrument also exists globally.
    """
    summaries: list[tuple[str, dict[str, Any]]] = []
    for child in sorted(run_dir.iterdir()):
        summary_file = child / "summary.json"
        if child.is_dir() and summary_file.exists():
            with open(summary_file) as f:
                summaries.append((child.name, json.load(f)))

    if not summaries:
        return run_dir / "REPORT.md"

    # ------------------------------------------------------------------
    # Consolidated trades.jsonl  (all trades, with symbol field)
    # ------------------------------------------------------------------
    all_trades: list[dict] = []
    for sym, _ in summaries:
        trades_file = run_dir / sym / "trades.jsonl"
        if trades_file.exists():
            with open(trades_file) as f:
                for line in f:
                    line = line.strip()
                    if line:
                        trade = json.loads(line)
                        trade["symbol"] = sym
                        all_trades.append(trade)

    all_trades.sort(key=lambda t: t.get("entry_bar", 0))

    with open(run_dir / "trades.jsonl", "w") as f:
        for t in all_trades:
            f.write(json.dumps(t) + "\n")

    # ------------------------------------------------------------------
    # Aggregate metrics
    # ------------------------------------------------------------------
    total_trades = sum(s["metrics"]["total_trades"] for _, s in summaries)
    total_wins = sum(s["metrics"]["wins"] for _, s in summaries)
    total_losses = sum(s["metrics"]["losses"] for _, s in summaries)
    total_pnl = sum(s["metrics"]["net_pnl"] for _, s in summaries)
    overall_wr = total_wins / total_trades if total_trades else 0.0
    capital = summaries[0][1]["initial_capital"]
    total_capital = capital * len(summaries)
    total_final_equity = sum(s["final_equity"] for _, s in summaries)

    all_pnls = [t["pnl"] for t in all_trades]
    win_pnls = [p for p in all_pnls if p > 0]
    loss_pnls = [p for p in all_pnls if p <= 0]
    avg_win = sum(win_pnls) / len(win_pnls) if win_pnls else 0.0
    avg_loss = sum(loss_pnls) / len(loss_pnls) if loss_pnls else 0.0
    gross_profit = sum(win_pnls)
    gross_loss = abs(sum(loss_pnls))
    profit_factor = gross_profit / gross_loss if gross_loss > 0 else float("inf")
    expectancy = (overall_wr * avg_win) + ((1 - overall_wr) * avg_loss) if total_trades else 0.0

    kelly = 0.0
    if avg_loss != 0:
        wl_ratio = avg_win / abs(avg_loss)
        kelly = overall_wr - (1 - overall_wr) / wl_ratio if wl_ratio > 0 else 0.0
    kelly = max(0.0, kelly)

    max_dd_pcts = [s["metrics"]["max_drawdown_pct"] for _, s in summaries if s["metrics"]["total_trades"] > 0]
    worst_dd = max(max_dd_pcts) if max_dd_pcts else 0.0

    sharpe_vals = [s["metrics"]["sharpe_ratio"] for _, s in summaries if s["metrics"]["total_trades"] > 0]
    avg_sharpe = sum(sharpe_vals) / len(sharpe_vals) if sharpe_vals else 0.0

    # ------------------------------------------------------------------
    # Consolidated summary.json
    # ------------------------------------------------------------------
    consolidated_summary = {
        "instruments": len(summaries),
        "period": period,
        "candles": count,
        "initial_capital_per_instrument": capital,
        "total_initial_capital": total_capital,
        "total_final_equity": round(total_final_equity, 2),
        "metrics": {
            "total_trades": total_trades,
            "wins": total_wins,
            "losses": total_losses,
            "win_rate": round(overall_wr, 4),
            "avg_win": round(avg_win, 2),
            "avg_loss": round(avg_loss, 2),
            "profit_factor": profit_factor if profit_factor != float("inf") else "Infinity",
            "expectancy": round(expectancy, 2),
            "kelly_fraction": round(kelly, 4),
            "net_pnl": round(total_pnl, 2),
            "worst_instrument_drawdown_pct": round(worst_dd, 4),
            "avg_sharpe_ratio": round(avg_sharpe, 2),
        },
        "trade_stats": _aggregate_trade_stats(all_trades, summaries),
        "per_instrument": {
            sym: s for sym, s in summaries
        },
    }
    with open(run_dir / "summary.json", "w") as f:
        json.dump(consolidated_summary, f, indent=2)

    # ------------------------------------------------------------------
    # Build REPORT.md
    # ------------------------------------------------------------------
    pf_str = "∞" if profit_factor == float("inf") or profit_factor > 1e9 else f"{profit_factor:.2f}"

    lines = [
        "# ArpaBox Consolidated Backtest Report",
        "",
        f"**Run:** `{run_dir.name}` &nbsp;|&nbsp; **Period:** {period} &nbsp;|&nbsp; **Candles:** {count}",
        "",
        "---",
        "",
        "## Portfolio Overview",
        "",
        "| Metric | Value |",
        "|--------|-------|",
        f"| Instruments | {len(summaries)} |",
        f"| Total trades | {total_trades} |",
        f"| Total wins / losses | {total_wins} / {total_losses} |",
        f"| Overall win rate | {overall_wr:.1%} |",
        f"| Avg win | {avg_win:+.2f} |",
        f"| Avg loss | {avg_loss:.2f} |",
        f"| Profit factor | {pf_str} |",
        f"| Expectancy | {expectancy:+.2f} |",
        f"| Kelly fraction | {kelly:.4f} |",
        f"| Combined net P&L | {total_pnl:+.2f} |",
        f"| Capital per instrument | {capital:,.2f} |",
        f"| Total capital deployed | {total_capital:,.2f} |",
        f"| Total final equity | {total_final_equity:,.2f} |",
        f"| Portfolio return | {(total_final_equity - total_capital) / total_capital:.2%} |",
        f"| Worst instrument DD | {worst_dd:.1%} |",
        f"| Avg Sharpe | {avg_sharpe:.2f} |",
        "",
        "---",
        "",
        "## Per-Instrument Summary",
        "",
        "| Symbol | Trades | W / L | Win Rate | Net P&L | Final Equity | Avg Win | Avg Loss | Expectancy | Max DD | Sharpe | PF | Kelly | Risk of Ruin |",
        "|--------|--------|-------|----------|---------|--------------|---------|----------|------------|--------|--------|----|-------|--------------|",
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
        aw = f"{m['avg_win']:+.2f}" if m['avg_win'] else "0.00"
        al = f"{m['avg_loss']:.2f}" if m['avg_loss'] else "0.00"
        exp = f"{m['expectancy']:+.2f}"
        k = f"{m['kelly_fraction']:.3f}"
        ror = f"{m['risk_of_ruin']:.2%}"

        lines.append(
            f"| {sym} | {m['total_trades']} | {m['wins']}/{m['losses']} | {wr} | {pnl_str} "
            f"| {final:.2f} | {aw} | {al} | {exp} | {dd} | {sharpe} | {pf} | {k} | {ror} |"
        )

        if pnl > best_pnl[1]:
            best_pnl = (sym, pnl)
        if pnl < worst_pnl[1]:
            worst_pnl = (sym, pnl)

    # Monte Carlo summary
    lines += [
        "",
        "---",
        "",
        "## Monte Carlo Summary",
        "",
        "| Symbol | Median Equity | P5 | P95 | P(Ruin) | Median Max DD |",
        "|--------|---------------|----|-----|---------|---------------|",
    ]
    for sym, s in summaries:
        mc = s["monte_carlo"]
        lines.append(
            f"| {sym} | {mc['median_final_equity']:.2f} | {mc['p5_equity']:.2f} "
            f"| {mc['p95_equity']:.2f} | {mc['prob_ruin']:.2%} | {mc['median_max_drawdown_pct']:.1%} |"
        )

    # Trade log
    if all_trades:
        lines += [
            "",
            "---",
            "",
            "## Trade Log",
            "",
            "| # | Symbol | Type | Dir | Entry | SL | Exit | Lot | P&L | Bars | Reason |",
            "|---|--------|------|-----|-------|----|------|-----|-----|------|--------|",
        ]
        for i, t in enumerate(all_trades, 1):
            sl = t.get("sl", t.get("sl_final", ""))
            lines.append(
                f"| {i} | {t['symbol']} | {t['type']} | {t['direction']} "
                f"| {t['entry']:.2f} | {sl:.2f} | {t['exit']:.2f} "
                f"| {t['lot']} | {t['pnl']:+.2f} | {t['exit_bar'] - t['entry_bar']} | {t['exit_reason']} |"
            )

    # Highlights
    lines += [
        "",
        "---",
        "",
        "## Highlights",
        "",
        f"- **Best performer:** {best_pnl[0]} ({best_pnl[1]:+.2f})",
        f"- **Worst performer:** {worst_pnl[0]} ({worst_pnl[1]:+.2f})",
        f"- **Instruments with 0 trades:** {', '.join(sym for sym, s in summaries if s['metrics']['total_trades'] == 0) or 'none'}",
        "",
    ]

    md_path = run_dir / "REPORT.md"
    with open(md_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    # Interactive HTML charts
    from .visualize import generate_visual_report
    generate_visual_report(run_dir)

    return md_path
