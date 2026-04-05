"""Standalone backtester using Yahoo Finance data.

Wraps Etoro's BacktestEngine + metrics + Monte Carlo with Yahoo data feed.
No eToro account needed.
"""

from __future__ import annotations

import subprocess
import shutil
from pathlib import Path
from datetime import datetime

from arpabox.strategy.box_engine import BoxConfig
from arpabox.backtest.engine import BacktestEngine, BacktestResult
from arpabox.backtest.metrics import Metrics, compute_metrics
from arpabox.backtest.monte_carlo import MonteCarloResult, monte_carlo_equity
from arpabox.backtest.report import generate_report, generate_consolidated_report

from .config import ToolsConfig, load_config, resolve_ticker, get_point_value
from .data import fetch_candles, fetch_candles_range

_LOGS_ROOT = Path(__file__).resolve().parent.parent.parent.parent / "Logs" / "TradingView" / "backtest"


def run_backtest(
    symbol: str,
    period: str = "5y",
    start: str | None = None,
    end: str | None = None,
    cfg: ToolsConfig | None = None,
    output_dir: Path | None = None,
) -> tuple[BacktestResult, Metrics, MonteCarloResult, Path | None]:
    """Run a full ArpaBox backtest on Yahoo Finance data.

    Parameters
    ----------
    symbol : instrument (e.g. "GOLD", "BTC", "EURUSD")
    period : lookback if start/end not given (default "5y")
    start, end : date range "YYYY-MM-DD" (overrides period)
    output_dir : where to write report for this symbol

    Returns
    -------
    (result, metrics, monte_carlo, report_path)
    """
    cfg = cfg or load_config()
    ticker = resolve_ticker(symbol)
    point_value = get_point_value(ticker)

    # Fetch data
    if start and end:
        candles = fetch_candles_range(ticker, start, end, interval="1d")
    else:
        candles = fetch_candles(ticker, period=period, interval="1d")

    if not candles:
        raise ValueError(f"No data for {symbol} ({ticker})")

    # Build engine
    box_cfg = BoxConfig(
        swing_lookback=cfg.strategy.swing_lookback,
        confirm_ratio=cfg.strategy.confirm_ratio,
        breakout_buffer_points=cfg.strategy.breakout_buffer_points,
        max_build_bars=cfg.strategy.max_build_bars,
        min_box_height_points=cfg.strategy.min_box_height_points,
    )

    engine = BacktestEngine(
        capital=cfg.backtest.initial_capital,
        risk_pct=cfg.strategy.risk_pct,
        point_value=point_value,
        box_cfg=box_cfg,
        ma_period=cfg.ma_period,
    )

    # Run
    result = engine.run(candles)

    # Metrics
    pnls = [t.pnl for t in result.trades]
    metrics = compute_metrics(pnls, result.equity_curve, cfg.backtest.initial_capital)
    mc = monte_carlo_equity(pnls, cfg.backtest.initial_capital, cfg.backtest.monte_carlo_iterations)

    # Report
    report_path = None
    if output_dir is not None:
        try:
            report_path = generate_report(result, output_dir, cfg.backtest.monte_carlo_iterations)
        except Exception:
            pass

    return result, metrics, mc, report_path


def backtest_comparison(
    symbols: list[str],
    period: str = "5y",
    cfg: ToolsConfig | None = None,
) -> str:
    """Run backtest on multiple symbols, save per-symbol reports, and generate REPORT.md."""
    cfg = cfg or load_config()

    ts = datetime.now().strftime("%Y-%m-%d_%H%M")
    run_dir = _LOGS_ROOT / ts

    rows: list[dict] = []

    for sym in symbols:
        sym_dir = run_dir / sym
        try:
            _, m, mc, _ = run_backtest(sym, period=period, cfg=cfg, output_dir=sym_dir)
            rows.append({
                "symbol": sym,
                "trades": m.total_trades,
                "win_rate": m.win_rate,
                "net_pnl": m.net_pnl,
                "sharpe": m.sharpe_ratio,
                "max_dd": m.max_drawdown_pct,
                "profit_factor": m.profit_factor,
                "expectancy": m.expectancy,
                "kelly": m.kelly_fraction,
                "mc_median": mc.median_final_equity,
                "mc_ruin": mc.prob_ruin,
            })
            print(f"  [{sym}] {m.total_trades} trades, P&L: {m.net_pnl:+.2f}")
        except Exception as e:
            rows.append({"symbol": sym, "error": str(e)})
            print(f"  [{sym}] ERROR: {e}")

    # Consolidated REPORT.md
    report_path = None
    try:
        report_path = generate_consolidated_report(run_dir, period, 0)
    except Exception:
        pass

    # Auto-open report in VS Code
    if report_path and report_path.exists() and shutil.which("code"):
        subprocess.Popen(["code", str(report_path)])

    # Format table
    lines = [
        "=" * 78,
        f"  ArpaBox Backtest Comparison  |  {ts}  |  Period: {period}",
        "=" * 78,
        f"  {'Symbol':<10} {'Trades':>6}  {'WinRate':>7}  {'Net P&L':>9}  {'Sharpe':>6}  {'Max DD':>6}  {'PF':>8}  {'MC Ruin':>8}",
        "-" * 78,
    ]

    for r in rows:
        if "error" in r:
            lines.append(f"  {r['symbol']:<10} ERROR: {r['error']}")
        else:
            pf = "inf" if r['profit_factor'] > 1e9 else f"{r['profit_factor']:.2f}"
            lines.append(
                f"  {r['symbol']:<10} {r['trades']:>6}  {r['win_rate']:>6.1%}  "
                f"{r['net_pnl']:>+9.2f}  {r['sharpe']:>6.2f}  {r['max_dd']:>5.1%}  "
                f"{pf:>8}  {r['mc_ruin']:>7.2%}"
            )

    lines.append("=" * 78)
    if report_path:
        lines.append(f"\n  Report: {report_path}")

    return "\n".join(lines)
