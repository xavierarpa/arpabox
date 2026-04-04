"""Signal A (50 % retrace + rejection) and Signal B (breakout + MA cross)."""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Sequence

from .box_engine import Box, Candle
from .rejection import detect_rejection
from .trend import Trend


class SignalType(str, Enum):
    SIGNAL_A = "SIGNAL_A"
    SIGNAL_B = "SIGNAL_B"


@dataclass
class Signal:
    type: SignalType
    direction: Trend
    entry_price: float
    sl_price: float
    box: Box
    timestamp: str


def detect_signal_a(
    candles: Sequence[Candle],
    box: Box,
    trend: Trend,
    *,
    tolerance_pct: float = 0.30,
) -> Signal | None:
    """Signal A — price retraces to box mid-50%, shows rejection.

    Returns None if conditions not met.
    """
    if trend == Trend.UNDEFINED or len(candles) < 2:
        return None

    last = candles[-1]
    prev = candles[-2]
    mid = box.mid50

    if trend == Trend.BULLISH:
        # Invalidation: close below 0.764 fib
        fib764 = box.fib(0.764, trend_bullish=True)
        if last.close < fib764:
            return None
        price_in_zone = last.low <= mid and last.close >= mid
    else:
        fib764 = box.fib(0.764, trend_bullish=False)
        if last.close > fib764:
            return None
        price_in_zone = last.high >= mid and last.close <= mid

    if not price_in_zone:
        return None

    if not detect_rejection(last, prev, mid, trend, tolerance_pct=tolerance_pct):
        return None

    entry = mid
    sl = box.bottom if trend == Trend.BULLISH else box.top

    return Signal(
        type=SignalType.SIGNAL_A,
        direction=trend,
        entry_price=entry,
        sl_price=sl,
        box=box,
        timestamp=last.timestamp,
    )


def detect_signal_b(
    candles: Sequence[Candle],
    box: Box,
    trend: Trend,
    ma500_values: Sequence[float],
) -> Signal | None:
    """Signal B — breakout of box + MA500 cross in same candle.

    Returns None if conditions not met.
    """
    if trend == Trend.UNDEFINED or len(candles) < 2 or len(ma500_values) < 2:
        return None

    last = candles[-1]
    prev = candles[-2]
    last_ma = ma500_values[-1]
    prev_ma = ma500_values[-2]

    if trend == Trend.BULLISH:
        box_breakout = prev.close <= box.top and last.close > box.top
        ma_cross = last.close > last_ma and prev.close <= prev_ma
    else:
        box_breakout = prev.close >= box.bottom and last.close < box.bottom
        ma_cross = last.close < last_ma and prev.close >= prev_ma

    if not (box_breakout and ma_cross):
        return None

    entry = last.close
    sl = box.bottom if trend == Trend.BULLISH else box.top

    return Signal(
        type=SignalType.SIGNAL_B,
        direction=trend,
        entry_price=entry,
        sl_price=sl,
        box=box,
        timestamp=last.timestamp,
    )
