"""Shared backtest runner — platform-agnostic orchestration.

Platforms call ``run_backtest_pipeline()`` after fetching candles.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..config import BacktestParams, StrategyParams
from ..llm_bridge import LLMBridge
from ..strategy.types import Candle
from .types import BacktestResult, Trade
from .report import generate_report, generate_consolidated_report


def _trade_raw_pnl(t: Trade) -> float:
    """Directional price-based PnL (no lot sizing)."""
    if t.exit_price is None:
        return 0.0
    sign = 1.0 if t.direction == "LONG" else -1.0
    return (t.exit_price - t.entry_price) * sign


def _calc_max_dd(equity_curve: list[float]) -> str:
    if not equity_curve:
        return "N/A"
    peak = equity_curve[0]
    max_dd = 0.0
    for val in equity_curve:
        if val > peak:
            peak = val
        dd = (peak - val) / peak if peak > 0 else 0.0
        if dd > max_dd:
            max_dd = dd
    return f"{max_dd * 100:.1f}%"


def _save_candles_for_viz(candles: list[Candle], symbol_dir: Path) -> None:
    """Persist candle OHLCV data for frontend trade viewer."""
    symbol_dir.mkdir(parents=True, exist_ok=True)
    path = symbol_dir / "candles.json"
    data = [
        {
            "t": c.timestamp,
            "o": c.open,
            "h": c.high,
            "l": c.low,
            "c": c.close,
            "v": c.volume,
        }
        for c in candles
    ]
    with open(path, "w") as f:
        json.dump(data, f)


def ensure_pine_imports() -> bool:
    """Configure sys.path to import tools.pine2py / tools.lib. Returns True if OK."""
    import sys
    import types
    ws_root = Path(__file__).resolve().parent.parent.parent.parent.parent
    tools_dir = str(ws_root / "scripts" / "tools")

    if "tools" in sys.modules:
        # The platform already loaded its own 'tools' → extend __path__
        tools_mod = sys.modules["tools"]
        if hasattr(tools_mod, "__path__") and tools_dir not in tools_mod.__path__:
            tools_mod.__path__.insert(0, tools_dir)
    else:
        # Register a namespace package pointing to workspace tools/
        tools_ns = types.ModuleType("tools")
        tools_ns.__path__ = [tools_dir]
        tools_ns.__package__ = "tools"
        sys.modules["tools"] = tools_ns

    # Allow direct imports (from pine2py.runtime import …)
    if tools_dir not in sys.path:
        sys.path.insert(0, tools_dir)

    try:
        from tools.pine2py import pine_engine  # noqa: F401
        return True
    except ImportError:
        return False


def run_pine_strategy(
    candles: list[Candle],
    capital: float,
    point_value: float,
    risk_pct: float,
    overrides: dict[str, Any] | None = None,
    strategy_file: str = "ArpaBox_Strategy.py",
) -> BacktestResult:
    """Run ArpaBox_Strategy.py with the PineEngine position simulator.

    Returns a BacktestResult compatible with the existing report system.
    """
    from .types import SlMove

    if not ensure_pine_imports():
        raise ImportError("pine2py not available")

    from tools.pine2py.pine_engine import PineEngine

    ws_root = Path(__file__).resolve().parent.parent.parent.parent.parent
    strategy_path = ws_root / "scripts" / "pines" / "py" / strategy_file
    if not strategy_path.exists():
        raise FileNotFoundError(f"{strategy_file} not found in {strategy_path}")

    # Prepare overrides with risk_pct from config
    pine_overrides = dict(overrides) if overrides else {}
    pine_overrides.setdefault("▸ Risk Management::Riesgo % por trade", risk_pct * 100)

    engine = PineEngine(
        str(strategy_path),
        overrides=pine_overrides,
        strategy_mode=True,
        initial_capital=capital,
        point_value=point_value,
    )

    candle_dicts = [
        {"o": c.open, "h": c.high, "l": c.low, "c": c.close, "v": c.volume, "t": c.timestamp}
        for c in candles
    ]

    pine_result = engine.run(candle_dicts)

    # Convert StrategyTrade → Trade (source-only fields)
    trades: list[Trade] = []
    for st in pine_result.trades:
        initial_sl = st.original_sl if st.original_sl else st.sl_price
        entry_t = str(st.entry_time)
        sl_moves = [SlMove(t=entry_t, p=initial_sl)]
        # If final SL differs from initial, add it as a trail move
        if st.sl_price and abs(st.sl_price - initial_sl) > 1e-8:
            exit_t = str(st.exit_time) if st.exit_time else entry_t
            sl_moves.append(SlMove(t=exit_t, p=st.sl_price))

        trades.append(Trade(
            direction="LONG" if st.direction == 1 else "SHORT",
            entry_price=st.entry_price,
            exit_price=st.exit_price,
            entry_time=entry_t,
            exit_time=str(st.exit_time) if st.exit_time else "",
            exit_reason=st.exit_reason,
            sl=sl_moves,
            tp=[],
        ))

    return BacktestResult(
        trades=trades,
        equity_curve=pine_result.equity_curve,
        initial_capital=capital,
    )


async def run_backtest_pipeline(
    *,
    instruments_candles: dict[str, list[Candle]],
    instruments_config: dict[str, dict],
    strategy: StrategyParams,
    backtest: BacktestParams,
    run_dir: Path,
    period: str,
    count: int,
    llm: LLMBridge | None = None,
    strategy_file: str = "ArpaBox_Strategy.py",
) -> Path | None:
    """Run backtest engine on pre-fetched candles, generate reports.

    Parameters
    ----------
    instruments_candles : symbol → list of Candle
    instruments_config  : symbol → instrument dict (with point_value etc.)
    run_dir             : folder for this backtest run
    llm                 : optional LLM bridge for post-analysis

    Returns the path to the consolidated report (or *None*).
    """
    run_dir.mkdir(parents=True, exist_ok=True)

    mode_label = "agent" if llm else "bot"
    print(f"[RUN] {run_dir.name}  |  mode={mode_label}  engine=pine  period={period}  count={count}")

    all_results: dict[str, Any] = {}
    num_instruments = len(instruments_candles)
    capital_per_instrument = round(backtest.initial_capital / num_instruments, 2) if num_instruments else backtest.initial_capital
    for symbol, candles in instruments_candles.items():
        instr_cfg = instruments_config.get(symbol, {})
        pv = instr_cfg.get("point_value", 1.0)

        # Save candles for frontend visualization
        _save_candles_for_viz(candles, run_dir / symbol)

        print(f"[BACKTEST] {symbol} ...")

        result = run_pine_strategy(
            candles,
            capital=capital_per_instrument,
            point_value=pv,
            risk_pct=strategy.risk_pct,
            strategy_file=strategy_file,
        )

        all_results[symbol] = result
        out = run_dir / symbol
        report = generate_report(result, out, backtest.monte_carlo_iterations)
        print(f"  [{symbol}] {len(result.trades)} trades, P&L: {sum(_trade_raw_pnl(t) for t in result.trades):+.2f}")

    # Consolidated
    consolidated = generate_consolidated_report(run_dir, period, count)
    print(f"\n[DONE] Results in: {run_dir}")

    # LLM post-analysis
    if llm:
        print(f"\n{'=' * 60}")
        print("🤖 [LLM] Analyzing backtest results...")
        summary: dict[str, Any] = {}
        for sym, res in all_results.items():
            wins = [t for t in res.trades if _trade_raw_pnl(t) > 0]
            losses = [t for t in res.trades if _trade_raw_pnl(t) <= 0]
            summary[sym] = {
                "total_trades": len(res.trades),
                "wins": len(wins),
                "losses": len(losses),
                "win_rate": f"{len(wins) / len(res.trades) * 100:.1f}%" if res.trades else "N/A",
                "total_pnl": round(sum(_trade_raw_pnl(t) for t in res.trades), 2),
                "final_equity": round(res.equity_curve[-1], 2) if res.equity_curve else 0,
                "max_drawdown_pct": _calc_max_dd(res.equity_curve),
            }
        analysis = await llm.analyze_market({
            "type": "backtest_review",
            "period": period,
            "candles": count,
            "results": summary,
        })
        print(analysis)

        llm_path = run_dir / "llm_analysis.txt"
        with open(llm_path, "w", encoding="utf-8") as f:
            f.write(analysis)
        print(f"\n📄 LLM analysis saved: {llm_path}")
        print(f"{'=' * 60}")
        await llm.close()

    print(f"[REPORT] Consolidated report: {consolidated}")

    # Open consolidated in VS Code
    import subprocess
    import shutil
    if consolidated and shutil.which("code"):
        try:
            subprocess.Popen(["code", str(consolidated)])
        except OSError:
            pass

    return consolidated
