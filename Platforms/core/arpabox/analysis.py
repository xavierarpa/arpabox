"""Full ArpaBox analysis pipeline — platform-agnostic.

Runs MA500 → Trend → BoxEngine → BubbleEngine → StructureEngine →
Invalidation → Signal detection.  Accepts pre-fetched candles so any
platform (TradingView/Yahoo, Etoro, MT5) can call it after downloading
their own data.
"""

from __future__ import annotations

from dataclasses import dataclass, field, asdict
from typing import Sequence

from .strategy.box_engine import Box, BoxConfig, BoxEngine, BoxPhase, Candle
from .strategy.bubble_engine import BubbleBoxEngine, BubbleConfig
from .strategy.structure_engine import StructureBoxEngine, StructConfig
from .strategy.ma500 import calculate_ma500
from .strategy.trend import Trend, get_trend
from .strategy.signals import Signal, detect_signal_a, detect_signal_b
from .strategy.invalidation import check_invalidation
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
    bubbles: list[BoxSnapshot] = field(default_factory=list)
    signal: SignalSnapshot | None = None
    invalidation: str | None = None
    structure_summary: str = ""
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
    s = strategy or StrategyParams()
    result = AnalysisResult(symbol=symbol)

    if len(candles) < ma_period + 20:
        result.error = f"Not enough data: {len(candles)} candles (need {ma_period + 20}+)"
        return result

    result.num_candles = len(candles)
    result.last_price = candles[-1].close

    # MA500
    closes = [c.close for c in candles]
    highs = [c.high for c in candles]
    lows = [c.low for c in candles]
    ma_vals = calculate_ma500(closes, ma_period)

    if ma_vals:
        result.ma500_value = ma_vals[-1]

    # Trend
    trend = get_trend(closes, highs, lows, ma_vals)
    result.trend = trend.value

    # Box Engine
    box_cfg = BoxConfig(
        swing_lookback=s.swing_lookback,
        confirm_ratio=s.confirm_ratio,
        breakout_buffer_points=s.breakout_buffer_points,
        max_build_bars=s.max_build_bars,
        min_box_height_points=s.min_box_height_points,
    )
    engine = BoxEngine(box_cfg)
    engine.process(candles)

    ab = engine.active_box
    if ab is not None:
        result.active_box = BoxSnapshot(
            top=ab.top,
            bottom=ab.bottom,
            height=ab.top - ab.bottom,
            phase=ab.phase.value if hasattr(ab.phase, "value") else str(ab.phase),
            direction=ab.direction.value if hasattr(ab.direction, "value") else str(ab.direction),
            midpoint=(ab.top + ab.bottom) / 2,
        )

        # Bubbles
        bubble_eng = BubbleBoxEngine()
        bubbles = bubble_eng.process(candles)
        if bubbles:
            result.bubbles = [
                BoxSnapshot(
                    top=b.top, bottom=b.bottom, height=b.top - b.bottom,
                    phase=b.phase.value if hasattr(b.phase, "value") else str(b.phase),
                    direction=b.direction.value if hasattr(b.direction, "value") else str(b.direction),
                    midpoint=(b.top + b.bottom) / 2,
                )
                for b in bubbles
            ]

    # Structure summary
    try:
        struct_eng = StructureBoxEngine()
        struct_boxes = struct_eng.process(candles)
        if struct_boxes:
            last_sb = struct_boxes[-1]
            result.structure_summary = (
                f"{len(struct_boxes)} structure boxes, "
                f"last: {last_sb.direction.value if hasattr(last_sb.direction, 'value') else last_sb.direction}"
            )
    except Exception:
        pass

    # Invalidation check
    if ab is not None and ab.phase == BoxPhase.CONFIRMED:
        ma_idx = len(candles) - 1 - ma_period
        current_ma = ma_vals[ma_idx] if 0 <= ma_idx < len(ma_vals) else (ma_vals[-1] if ma_vals else 0)
        inv = check_invalidation(candles[-1], ab, trend, current_ma, 0.0, 0.0)
        result.invalidation = inv

    # Signal detection
    if ab is not None and ab.phase == BoxPhase.CONFIRMED and trend != Trend.UNDEFINED and result.invalidation is None:
        recent = list(candles[-2:])
        sig = detect_signal_a(recent, ab, trend, tolerance_pct=s.zone_tolerance_pct)
        if sig is None:
            ma_recent = ma_vals[-2:] if len(ma_vals) >= 2 else ma_vals
            sig = detect_signal_b(recent, ab, trend, ma_recent)

        if sig is not None:
            rr = 0.0
            if sig.sl_price != sig.entry_price:
                target_dist = abs(ab.top - ab.bottom)
                risk_dist = abs(sig.entry_price - sig.sl_price)
                rr = target_dist / risk_dist if risk_dist > 0 else 0.0

            result.signal = SignalSnapshot(
                type=sig.type.value if hasattr(sig.type, "value") else str(sig.type),
                direction=sig.direction.value if hasattr(sig.direction, "value") else str(sig.direction),
                entry_price=sig.entry_price,
                sl_price=sig.sl_price,
                risk_reward=round(rr, 2),
            )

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
