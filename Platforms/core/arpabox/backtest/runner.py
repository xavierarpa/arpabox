"""Shared backtest runner — platform-agnostic orchestration.

Platforms call ``run_backtest_pipeline()`` after fetching candles.
"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any

from ..config import BacktestParams, StrategyParams
from ..llm_bridge import LLMBridge
from ..strategy.box_engine import BoxConfig, Candle
from ..strategy.bubble_engine import BubbleConfig
from ..strategy.structure_engine import StructConfig
from .engine import BacktestEngine
from .report import generate_report, generate_consolidated_report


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
    """Persist candle OHLCV data for the charts.html trade viewer."""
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


def _save_indicator_data(result: Any, symbol_dir: Path, ma_period: int) -> None:
    """Persist boxes and MA500 for chart overlay."""
    from ..strategy.box_engine import Box
    symbol_dir.mkdir(parents=True, exist_ok=True)

    # Boxes
    boxes_data = []
    for b in result.boxes:
        boxes_data.append({
            "id": b.id,
            "start": b.start_index,
            "end": b.end_index if b.end_index is not None else -1,
            "dir": b.direction.value,
            "phase": b.phase.value,
            "top": b.top,
            "bottom": b.bottom,
            "mid50": b.mid50,
        })
    with open(symbol_dir / "boxes.json", "w") as f:
        json.dump(boxes_data, f)

    # MA500 — aligned to candle index (first ma_period values are None)
    ma_data = [None] * ma_period + list(result.ma500)
    with open(symbol_dir / "ma500.json", "w") as f:
        json.dump(ma_data, f)


def _save_pine_artifacts(candles: list[Candle], symbol_dir: Path) -> None:
    """Run PineEngine on candles and save Pine indicator artifacts for chart overlay."""
    try:
        import sys
        import types
        ws_root = Path(__file__).resolve().parent.parent.parent.parent.parent
        tools_dir = str(ws_root / "tools")
        if tools_dir not in sys.path:
            sys.path.insert(0, tools_dir)
        from pine2py.pine_engine import PineEngine
        # Registrar alias tools.pine2py.* para que el .py generado
        # (que importa from tools.pine2py.runtime) funcione desde cualquier CWD
        if "tools.pine2py" not in sys.modules:
            if "tools" not in sys.modules or not hasattr(sys.modules["tools"], "__path__"):
                tools_stub = types.ModuleType("tools")
                tools_stub.__path__ = [str(ws_root / "tools")]
                sys.modules["tools"] = tools_stub
            for key, mod in list(sys.modules.items()):
                if key.startswith("pine2py"):
                    sys.modules.setdefault("tools." + key, mod)
    except ImportError:
        return

    indicator_path = ws_root / "Indicators" / "Python" / "ArpaBox_Indicator_v2.py"
    if not indicator_path.exists():
        return

    candle_dicts = [
        {"o": c.open, "h": c.high, "l": c.low, "c": c.close, "v": c.volume, "t": c.timestamp}
        for c in candles
    ]

    try:
        engine = PineEngine(str(indicator_path))
        result = engine.run(candle_dicts)
    except Exception as e:
        print(f"  [PINE] Error: {e}")
        return

    # Mapa bar_index → timestamp ISO para resolver xloc=bar_index
    times = [c.timestamp for c in candles]

    def _resolve(value: Any, xloc: str) -> str | None:
        if value is None:
            return None
        if xloc == "bar_time":
            return str(value)
        idx = int(value)
        return times[idx] if 0 <= idx < len(times) else None

    boxes = []
    for b in result.boxes:
        if b.left is None or b.right is None or b.top is None or b.bottom is None:
            continue
        t1 = _resolve(b.left, b.xloc)
        t2 = _resolve(b.right, b.xloc)
        if t1 is None or t2 is None:
            continue
        boxes.append({
            "t1": t1, "t2": t2, "top": b.top, "bottom": b.bottom,
            "borderColor": b.border_color or "rgba(128,128,128,0.5)",
            "bgColor": b.bgcolor or "rgba(128,128,128,0.1)",
            "borderWidth": b.border_width,
        })

    lines = []
    for ln in result.lines:
        if ln.x1 is None or ln.y1 is None or ln.x2 is None or ln.y2 is None:
            continue
        t1 = _resolve(ln.x1, ln.xloc)
        t2 = _resolve(ln.x2, ln.xloc)
        if t1 is None or t2 is None:
            continue
        lines.append({
            "t1": t1, "y1": ln.y1, "t2": t2, "y2": ln.y2,
            "color": ln.color or "rgba(255,255,255,0.5)",
            "style": ln.style or "solid", "width": ln.width or 1,
        })

    labels = []
    for lb in result.labels:
        if lb.x is None or lb.y is None:
            continue
        t = _resolve(lb.x, lb.xloc)
        if t is None:
            continue
        labels.append({
            "t": t, "y": lb.y, "text": lb.text or "",
            "color": lb.color or "rgba(128,128,128,0.8)",
            "textcolor": lb.textcolor or "#ffffff",
            "style": lb.style or "label_down",
        })

    artifacts = {"boxes": boxes, "lines": lines, "labels": labels}
    symbol_dir.mkdir(parents=True, exist_ok=True)
    with open(symbol_dir / "pine_artifacts.json", "w") as f:
        json.dump(artifacts, f)

    # Guardar settings para el panel de configuración en el TradeViewer
    if engine.settings:
        with open(symbol_dir / "pine_settings.json", "w") as f:
            json.dump(engine.settings, f)

    print(f"  [PINE] {len(boxes)} boxes, {len(lines)} lines, {len(labels)} labels")


async def run_backtest_pipeline(
    *,
    instruments_candles: dict[str, list[Candle]],
    instruments_config: dict[str, dict],
    strategy: StrategyParams,
    backtest: BacktestParams,
    run_dir: Path,
    period: str,
    count: int,
    engine_type: str | None = None,
    llm: LLMBridge | None = None,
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

    box_cfg = BoxConfig(
        swing_lookback=strategy.swing_lookback,
        confirm_ratio=strategy.confirm_ratio,
        breakout_buffer_points=strategy.breakout_buffer_points,
        max_build_bars=strategy.max_build_bars,
        min_box_height_points=strategy.min_box_height_points,
    )
    etype = engine_type or strategy.engine_type or "box"

    struct_cfg = StructConfig(
        swing_lookback=strategy.structure_swing_lookback,
        retrace_mode=strategy.structure_retrace_mode,
    )
    bubble_cfg = BubbleConfig(
        swing_lookback=strategy.bubble_swing_lookback,
        confirm_ratio=strategy.bubble_confirm_ratio,
        max_build_bars=strategy.bubble_max_build_bars,
        auto_confirm=strategy.bubble_auto_confirm,
    )

    mode_label = "agent" if llm else "bot"
    print(f"[RUN] {run_dir.name}  |  mode={mode_label}  engine={etype}  period={period}  count={count}")

    all_results: dict[str, Any] = {}
    num_instruments = len(instruments_candles)
    capital_per_instrument = round(backtest.initial_capital / num_instruments, 2) if num_instruments else backtest.initial_capital
    for symbol, candles in instruments_candles.items():
        instr_cfg = instruments_config.get(symbol, {})
        pv = instr_cfg.get("point_value", 1.0)

        # Guardar velas para visualización en charts.html
        _save_candles_for_viz(candles, run_dir / symbol)

        print(f"[BACKTEST] {symbol} ...")
        engine = BacktestEngine(
            capital=capital_per_instrument,
            risk_pct=strategy.risk_pct,
            point_value=pv,
            box_cfg=box_cfg,
            max_trades_per_day=strategy.max_trades_per_day,
            engine_type=etype,
            struct_cfg=struct_cfg,
            bubble_cfg=bubble_cfg,
        )
        result = engine.run(candles)
        all_results[symbol] = result
        out = run_dir / symbol
        _save_indicator_data(result, out, engine.ma_period)
        _save_pine_artifacts(candles, out)
        report = generate_report(result, out, backtest.monte_carlo_iterations)
        print(f"  [{symbol}] {len(result.trades)} trades, P&L: {sum(t.pnl for t in result.trades):+.2f}")

    # Consolidated
    consolidated = generate_consolidated_report(run_dir, period, count)
    print(f"\n[DONE] Resultados en: {run_dir}")

    # LLM post-analysis
    if llm:
        print(f"\n{'=' * 60}")
        print("🤖 [LLM] Analizando resultados del backtest...")
        summary: dict[str, Any] = {}
        for sym, res in all_results.items():
            wins = [t for t in res.trades if t.pnl > 0]
            losses = [t for t in res.trades if t.pnl <= 0]
            summary[sym] = {
                "total_trades": len(res.trades),
                "wins": len(wins),
                "losses": len(losses),
                "win_rate": f"{len(wins) / len(res.trades) * 100:.1f}%" if res.trades else "N/A",
                "total_pnl": round(sum(t.pnl for t in res.trades), 2),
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
        print(f"\n📄 Análisis LLM guardado: {llm_path}")
        print(f"{'=' * 60}")
        await llm.close()

    print(f"[REPORT] Reporte general: {consolidated}")

    # Open consolidated in VS Code
    import subprocess
    import shutil
    import webbrowser
    if consolidated and shutil.which("code"):
        subprocess.Popen(["code", str(consolidated)])
    charts = run_dir / "charts.html"
    if charts.exists():
        webbrowser.open(charts.as_uri())

    return consolidated
