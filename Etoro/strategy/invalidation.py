"""Invalidation checks — cancel pending orders when conditions break."""

from __future__ import annotations

from .box_engine import Box, Candle
from .trend import Trend


def check_invalidation(
    candle: Candle,
    box: Box,
    trend: Trend,
    ma500_last: float,
    normal_spread: float,
    current_spread: float,
) -> str | None:
    """Return a reason string if the setup is invalidated, else None.

    Conditions (from ArpaBox_Reglas.md):
    1. Close beyond 0.764 fib  → retrace structure broken
    2. MA500 crossed against trend
    3. Spread > 2× normal
    """
    # 1) 0.764 invalidation
    fib764 = box.fib(0.764, trend_bullish=(trend == Trend.BULLISH))
    if trend == Trend.BULLISH and candle.close < fib764:
        return "Close below 0.764 fib — retrace structure broken"
    if trend == Trend.BEARISH and candle.close > fib764:
        return "Close above 0.764 fib — retrace structure broken"

    # 2) MA500 cross against trend
    if trend == Trend.BULLISH and candle.close < ma500_last:
        return "Price crossed below MA500 — trend invalidated"
    if trend == Trend.BEARISH and candle.close > ma500_last:
        return "Price crossed above MA500 — trend invalidated"

    # 3) Spread spike
    if normal_spread > 0 and current_spread > normal_spread * 2:
        return f"Spread spike ({current_spread:.2f} vs normal {normal_spread:.2f})"

    return None
