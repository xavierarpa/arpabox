"""Trend detection based on MA500 and price structure."""

from __future__ import annotations

from enum import Enum
from typing import Sequence


class Trend(str, Enum):
    BULLISH = "BULLISH"
    BEARISH = "BEARISH"
    UNDEFINED = "UNDEFINED"


def _is_ascending(highs: Sequence[float], lows: Sequence[float]) -> bool:
    """Check for ascending structure — avg of first third vs last third."""
    n = len(highs)
    if n < 3:
        return False
    third = max(1, n // 3)
    first_h = sum(highs[:third]) / third
    last_h = sum(highs[-third:]) / third
    first_l = sum(lows[:third]) / third
    last_l = sum(lows[-third:]) / third
    return last_h > first_h and last_l > first_l


def _is_descending(highs: Sequence[float], lows: Sequence[float]) -> bool:
    """Check for descending structure — avg of first third vs last third."""
    n = len(highs)
    if n < 3:
        return False
    third = max(1, n // 3)
    first_h = sum(highs[:third]) / third
    last_h = sum(highs[-third:]) / third
    first_l = sum(lows[:third]) / third
    last_l = sum(lows[-third:]) / third
    return last_h < first_h and last_l < first_l


def get_trend(
    closes: Sequence[float],
    highs: Sequence[float],
    lows: Sequence[float],
    ma500_values: Sequence[float],
    structure_bars: int = 20,
) -> Trend:
    """Determine trend using MA500 position + HH/HL or LH/LL structure.

    Parameters
    ----------
    closes, highs, lows : price arrays (same length)
    ma500_values : MA500 values aligned to *closes* (may be shorter)
    structure_bars : how many recent candles to check for structure
    """
    if not ma500_values:
        return Trend.UNDEFINED

    last_close = closes[-1]
    last_ma = ma500_values[-1]

    if last_close > last_ma:
        primary = Trend.BULLISH
    elif last_close < last_ma:
        primary = Trend.BEARISH
    else:
        return Trend.UNDEFINED

    recent_h = list(highs[-structure_bars:])
    recent_l = list(lows[-structure_bars:])

    if primary == Trend.BULLISH and _is_ascending(recent_h, recent_l):
        return Trend.BULLISH
    if primary == Trend.BEARISH and _is_descending(recent_h, recent_l):
        return Trend.BEARISH

    return Trend.UNDEFINED
