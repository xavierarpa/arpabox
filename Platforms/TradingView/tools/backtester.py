"""Standalone backtester using Yahoo Finance data.

Wraps Etoro's BacktestEngine + metrics + Monte Carlo with Yahoo data feed.
No eToro account needed.
"""

from __future__ import annotations

import sys
from pathlib import Path
from datetime import datetime

_ETORO = Path(__file__).resolve().parent.parent.parent / "Etoro"
if str(_ETORO) not in sys.path:
    sys.path.insert(0, str(_ETORO))

from strategy.box_engine import BoxConfig
from backtest.engine import BacktestEngine, BacktestResult
from backtest.metrics import Metrics, compute_metrics
from backtest.monte_carlo import MonteCarloResult, monte_carlo_equity
from backtest.report import generate_report

from .config import ToolsConfig, load_config, resolve_ticker, get_point_value
from .data import fetch_candles, fetch_candles_range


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
    period : lookback if start/end not given (default "2y")
    start, end : date range "YYYY-MM-DD" (overrides period)
    output_dir : where to write report (default: logs/backtest/)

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
        swing_lookback=cfg.swing_lookback,
        confirm_ratio=cfg.confirm_ratio,
        breakout_buffer_points=cfg.breakout_buffer_points,
        max_build_bars=cfg.max_build_bars,
        min_box_height_points=cfg.min_box_height_points,
    )

    engine = BacktestEngine(
        capital=cfg.initial_capital,
        risk_pct=cfg.risk_pct,
        point_value=point_value,
        box_cfg=box_cfg,
        ma_period=cfg.ma_period,
    )

    # Run
    result = engine.run(candles)

    # Metrics
    pnls = [t.pnl for t in result.trades]
    metrics = compute_metrics(pnls, result.equity_curve, cfg.initial_capital)
    mc = monte_carlo_equity(pnls, cfg.initial_capital, cfg.mc_iterations)

    # Report
    report_path = None
    if output_dir is None:
        ts = datetime.now().strftime("%Y-%m-%d_%H%M")
        output_dir = Path(__file__).resolve().parent.parent.parent.parent / "Logs" / "TradingView" / "backtest" / f"{ts}_{symbol}"

    try:
        report_path = generate_report(result, output_dir, cfg.mc_iterations)
    except Exception:
        pass

    return result, metrics, mc, report_path


def backtest_comparison(
    symbols: list[str],
    period: str = "5y",
    cfg: ToolsConfig | None = None,
) -> str:
    """Run backtest on multiple symbols and return comparison table."""
    cfg = cfg or load_config()
    rows: list[dict] = []

    for sym in symbols:
        try:
            _, m, mc, _ = run_backtest(sym, period=period, cfg=cfg)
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
        except Exception as e:
            rows.append({"symbol": sym, "error": str(e)})

    # Format table
    lines = [
        "╔═══════════════════════════════════════════════════════════════════════════════════════╗",
        "║                          ArpaBox Backtest Comparison                                 ║",
        "╠═══════════╦════════╦═════════╦══════════╦════════╦════════╦══════════╦════════════════╣",
        "║ Symbol    ║ Trades ║ WinRate ║  Net P&L ║ Sharpe ║ Max DD ║ PF      ║ MC Ruin        ║",
        "╠═══════════╬════════╬═════════╬══════════╬════════╬════════╬══════════╬════════════════╣",
    ]

    for r in rows:
        if "error" in r:
            lines.append(f"║ {r['symbol']:<9} ║ ERROR: {r['error']:<68} ║")
        else:
            lines.append(
                f"║ {r['symbol']:<9} ║ {r['trades']:>6} ║ {r['win_rate']:>6.1%} ║ "
                f"{r['net_pnl']:>8.2f} ║ {r['sharpe']:>6.2f} ║ {r['max_dd']:>5.1%} ║ "
                f"{r['profit_factor']:>8.2f} ║ {r['mc_ruin']:>13.2%} ║"
            )

    lines.append("╚═══════════╩════════╩═════════╩══════════╩════════╩════════╩══════════╩════════════════╝")
    return "\n".join(lines)
