"""Full ArpaBox analysis pipeline — platform-agnostic.

Runs PineEngine (ArpaBox_Strategy.py transpilado) como fuente de verdad.
Acepta candles pre-descargadas para que cualquier plataforma pueda llamarlo.
"""

from __future__ import annotations

from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Any, Sequence

from .strategy.types import Candle
from .config import StrategyParams


# ---------------------------------------------------------------------------
# Dataclasses
# ---------------------------------------------------------------------------

@dataclass
class BoxSnapshot:
    """Serializable box state for reporting."""
    top: float
    bottom: float
    height: float
    phase: str
    direction: str
    midpoint: float


@dataclass
class SignalSnapshot:
    """Serializable signal for reporting."""
    type: str
    direction: str
    entry_price: float
    sl_price: float
    risk_reward: float = 0.0


@dataclass
class AnalysisResult:
    """Complete analysis output for one symbol."""
    symbol: str
    last_price: float = 0.0
    ma500_value: float = 0.0
    trend: str = "UNDEFINED"
    active_box: BoxSnapshot | None = None
    signal: SignalSnapshot | None = None
    invalidation: str | None = None
    num_candles: int = 0
    error: str | None = None

    def to_dict(self) -> dict:
        return asdict(self)

    def summary(self) -> str:
        """One-line summary for scanner/reporting output."""
        sig = f"  → {self.signal.type} {self.signal.direction} @ {self.signal.entry_price:.2f}" if self.signal else ""
        inv = f"  [INVALIDATED: {self.invalidation}]" if self.invalidation else ""
        box = f"  Box [{self.active_box.bottom:.2f} – {self.active_box.top:.2f}] {self.active_box.phase}" if self.active_box else "  No box"
        return f"{self.symbol} | {self.trend} | MA500={self.ma500_value:.2f} | Last={self.last_price:.2f}{box}{sig}{inv}"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_pine_engine_cache: Any = None


def _get_pine_engine(overrides: dict[str, Any] | None = None) -> Any:
    """Obtener PineEngine singleton (lazy init)."""
    global _pine_engine_cache
    if _pine_engine_cache is not None:
        return _pine_engine_cache

    from .backtest.runner import _ensure_pine_imports
    if not _ensure_pine_imports():
        raise ImportError("pine2py no disponible — verifica tools/pine2py/")

    from tools.pine2py.pine_engine import PineEngine

    ws_root = Path(__file__).resolve().parent.parent.parent.parent
    strategy_path = ws_root / "scripts" / "pines" / "py" / "ArpaBox_Strategy.py"
    if not strategy_path.exists():
        raise FileNotFoundError(f"ArpaBox_Strategy.py no encontrado en {strategy_path}")

    _pine_engine_cache = PineEngine(
        str(strategy_path),
        overrides=overrides,
        strategy_mode=True,
        initial_capital=10_000,
        point_value=1.0,
    )
    return _pine_engine_cache


def _unwrap(val: Any) -> Any:
    """Extraer valor escalar de un estado Pine que puede ser lista (series)."""
    if isinstance(val, list):
        return val[-1] if val else None
    if hasattr(val, "current"):
        return val.current
    return val


# ---------------------------------------------------------------------------
# Analysis pipeline
# ---------------------------------------------------------------------------

def analyze_candles(
    symbol: str,
    candles: list[Candle],
    strategy: StrategyParams | None = None,
    ma_period: int = 500,
) -> AnalysisResult:
    """Run the full ArpaBox analysis pipeline on pre-fetched candles.

    Parameters
    ----------
    symbol   : instrument name for labeling
    candles  : OHLCV candles (already downloaded)
    strategy : strategy parameters (uses defaults if *None*)
    ma_period: MA lookback (default 500)
    """
    result = AnalysisResult(symbol=symbol)

    if len(candles) < ma_period + 20:
        result.error = f"Not enough data: {len(candles)} candles (need {ma_period + 20}+)"
        return result

    result.num_candles = len(candles)
    result.last_price = candles[-1].close

    # -- PineEngine (fuente de verdad) -----------------------------------
    try:
        engine = _get_pine_engine()
    except (ImportError, FileNotFoundError) as exc:
        result.error = f"PineEngine init failed: {exc}"
        return result

    candle_dicts = [
        {"o": c.open, "h": c.high, "l": c.low, "c": c.close, "v": c.volume, "t": c.timestamp}
        for c in candles
    ]
    pine_result = engine.run(candle_dicts)
    st = pine_result.strategy_state

    # MA500
    ma500_val = float(_unwrap(st.get("ma500")) or 0.0)
    result.ma500_value = ma500_val

    # Trend
    ma_bullish = st.get("maBullish", False)
    ma_bearish = st.get("maBearish", False)
    if ma_bullish and not ma_bearish:
        result.trend = "BULLISH"
    elif ma_bearish and not ma_bullish:
        result.trend = "BEARISH"
    else:
        result.trend = "UNDEFINED"

    # Box activa
    bx_phase = st.get("bx_phase", 0)
    bx_top = _unwrap(st.get("bx_top"))
    bx_bottom = _unwrap(st.get("bx_bottom"))
    bx_dir = st.get("bx_dir", 0)

    if bx_phase > 0 and bx_top and bx_bottom:
        phase_map = {1: "BUILDING", 2: "CONFIRMED"}
        dir_map = {1: "UP_BOX", -1: "DOWN_BOX"}
        result.active_box = BoxSnapshot(
            top=float(bx_top),
            bottom=float(bx_bottom),
            height=float(bx_top) - float(bx_bottom),
            phase=phase_map.get(bx_phase, "UNKNOWN"),
            direction=dir_map.get(bx_dir, "UNKNOWN"),
            midpoint=(float(bx_top) + float(bx_bottom)) / 2,
        )

    # Señales pendientes del PineEngine → SignalSnapshot
    pending = pine_result.pending_entries
    if pending and bx_phase == 2:
        sig_dir = st.get("sig_dir", 0)
        sig_entry = _unwrap(st.get("sig_entry"))
        sig_sl = _unwrap(st.get("sig_sl"))
        sig_pending_a = st.get("sig_pendingA", False)

        if sig_entry and sig_sl and sig_dir != 0:
            sig_type = "SIGNAL_A" if sig_pending_a or any("SigA" in eid for eid in pending) else "SIGNAL_B"
            sig_direction = "BULLISH" if sig_dir == 1 else "BEARISH"

            rr = 0.0
            if result.active_box and sig_entry != sig_sl:
                target_dist = result.active_box.height
                risk_dist = abs(float(sig_entry) - float(sig_sl))
                rr = target_dist / risk_dist if risk_dist > 0 else 0.0

            result.signal = SignalSnapshot(
                type=sig_type,
                direction=sig_direction,
                entry_price=float(sig_entry),
                sl_price=float(sig_sl),
                risk_reward=round(rr, 2),
            )

    # Invalidación: implícita en Pine — si hay caja confirmada sin señal,
    # el setup no cumple condiciones internas
    if result.active_box and result.active_box.phase == "CONFIRMED" and not pending:
        # Pine no generó señales a pesar de caja confirmada → condiciones no cumplidas
        result.invalidation = "Pine strategy: conditions not met for signal"

    return result


def analyze_candles_multi(
    symbols_candles: dict[str, list[Candle]],
    strategy: StrategyParams | None = None,
    ma_period: int = 500,
) -> list[AnalysisResult]:
    """Analyze multiple symbols — each with their own candle list."""
    return [
        analyze_candles(sym, candles, strategy, ma_period)
        for sym, candles in symbols_candles.items()
    ]
