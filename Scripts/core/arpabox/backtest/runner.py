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
from ..strategy.types import Candle
from .types import BacktestResult, Trade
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


def _save_pine_artifacts(candles: list[Candle], symbol_dir: Path, indicator_file: str = "ArpaBox_Indicator.py") -> None:
    """Run PineEngine on candles and save Pine indicator artifacts for chart overlay."""
    if not _ensure_pine_imports():
        return

    from tools.pine2py.pine_engine import PineEngine

    ws_root = Path(__file__).resolve().parent.parent.parent.parent.parent
    indicator_path = ws_root / "Scripts" / "pines" / "py" / indicator_file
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
    total_bars = len(times)
    last_time = str(times[-1]) if times else None
    for b in result.boxes:
        if b.left is None or b.right is None or b.top is None or b.bottom is None:
            continue
        t1 = _resolve(b.left, b.xloc)
        t2 = _resolve(b.right, b.xloc)
        if t1 is None or t2 is None:
            continue
        # Descartar cajas "activas" que nunca se cerraron: su borde derecho
        # es la última vela y abarcan más del 50 % del dataset (típicamente
        # la caja de estructura confirmada que se extiende en cada barra).
        if t2 == last_time and total_bars > 1:
            try:
                t1_idx = times.index(t1) if b.xloc == "bar_time" else int(b.left)
            except (ValueError, TypeError):
                t1_idx = 0
            if (total_bars - 1 - t1_idx) > total_bars * 0.5:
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

    # Serializar plot series (MA500, etc.)
    plots = {}
    for title, values in result.plots.items():
        meta = result.plot_meta.get(title, {})
        data = []
        for i, v in enumerate(values):
            if i < len(times) and v is not None and v == v:  # descartar NaN
                data.append({"time": times[i], "value": v})
        if data:
            plots[title] = {
                "data": data,
                "color": meta.get("color", "rgba(255,255,255,0.8)"),
                "linewidth": meta.get("linewidth", 1),
            }
    if plots:
        artifacts["plots"] = plots
    symbol_dir.mkdir(parents=True, exist_ok=True)
    with open(symbol_dir / "pine_artifacts.json", "w") as f:
        json.dump(artifacts, f)

    # Guardar settings para el panel de configuración en el TradeViewer
    if engine.settings:
        with open(symbol_dir / "pine_settings.json", "w") as f:
            json.dump(engine.settings, f)

    print(f"  [PINE] {len(boxes)} boxes, {len(lines)} lines, {len(labels)} labels")


def _ensure_pine_imports() -> bool:
    """Configura sys.path para importar tools.pine2py / tools.lib. Retorna True si OK."""
    import sys
    import types
    ws_root = Path(__file__).resolve().parent.parent.parent.parent.parent
    tools_dir = str(ws_root / "Scripts" / "tools")

    if "tools" in sys.modules:
        # La plataforma ya cargó su propio 'tools' → extender __path__
        tools_mod = sys.modules["tools"]
        if hasattr(tools_mod, "__path__") and tools_dir not in tools_mod.__path__:
            tools_mod.__path__.insert(0, tools_dir)
    else:
        # Registrar un namespace package que apunte al workspace tools/
        tools_ns = types.ModuleType("tools")
        tools_ns.__path__ = [tools_dir]
        tools_ns.__package__ = "tools"
        sys.modules["tools"] = tools_ns

    # Permitir imports directos (from pine2py.runtime import …)
    if tools_dir not in sys.path:
        sys.path.insert(0, tools_dir)

    try:
        from tools.pine2py import pine_engine  # noqa: F401
        return True
    except ImportError:
        return False


def _run_pine_strategy(
    candles: list[Candle],
    capital: float,
    point_value: float,
    risk_pct: float,
    overrides: dict[str, Any] | None = None,
    strategy_file: str = "ArpaBox_Strategy.py",
) -> BacktestResult:
    """Ejecuta ArpaBox_Strategy.py con el simulador de posiciones del PineEngine.

    Retorna un BacktestResult compatible con el sistema de reportes existente.
    """
    from ..strategy.signals import Signal, SignalType
    from ..strategy.trend import Trend

    if not _ensure_pine_imports():
        raise ImportError("pine2py no disponible")

    from tools.pine2py.pine_engine import PineEngine

    ws_root = Path(__file__).resolve().parent.parent.parent.parent.parent
    strategy_path = ws_root / "Scripts" / "pines" / "py" / strategy_file
    if not strategy_path.exists():
        raise FileNotFoundError(f"{strategy_file} no encontrado en {strategy_path}")

    # Preparar overrides con risk_pct desde config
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

    # Convertir StrategyTrade → Trade
    trades: list[Trade] = []
    for st in pine_result.trades:
        sig_type = SignalType.SIGNAL_A if "SigA" in st.id else SignalType.SIGNAL_B
        direction = Trend.BULLISH if st.direction == 1 else Trend.BEARISH
        signal = Signal(
            type=sig_type,
            direction=direction,
            entry_price=st.entry_price,
            sl_price=st.original_sl if st.original_sl else st.sl_price,
            box=None,
            timestamp=str(st.entry_time),
        )
        trades.append(Trade(
            signal=signal,
            entry_price=st.entry_price,
            sl_price=st.sl_price,
            original_sl_price=st.original_sl if st.original_sl else st.sl_price,
            lot=st.qty,
            direction=direction,
            entry_bar=st.entry_bar,
            exit_bar=st.exit_bar,
            exit_price=st.exit_price,
            pnl=st.pnl,
            exit_reason=st.exit_reason,
            entry_time=str(st.entry_time),
            exit_time=str(st.exit_time) if st.exit_time else "",
            mae=st.mae,
            mfe=st.mfe,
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
    indicator_file: str = "ArpaBox_Indicator.py",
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

        # Guardar velas para visualización en charts.html
        _save_candles_for_viz(candles, run_dir / symbol)

        print(f"[BACKTEST] {symbol} ...")

        result = _run_pine_strategy(
            candles,
            capital=capital_per_instrument,
            point_value=pv,
            risk_pct=strategy.risk_pct,
            strategy_file=strategy_file,
        )

        all_results[symbol] = result
        out = run_dir / symbol
        _save_pine_artifacts(candles, out, indicator_file=indicator_file)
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
        try:
            subprocess.Popen(["code", str(consolidated)])
        except OSError:
            pass
    charts = run_dir / "charts.html"
    if charts.exists():
        webbrowser.open(charts.as_uri())

    return consolidated
