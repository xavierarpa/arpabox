"""MA500 — Simple Moving Average of 500 periods."""

from __future__ import annotations

from typing import Sequence


def calculate_ma500(closes: Sequence[float], period: int = 500) -> list[float]:
    """Return SMA values aligned to the end of *closes*.

    Requires at least *period* data points.  The returned list has
    ``len(closes) - period + 1`` elements where ``result[0]`` corresponds
    to ``closes[period - 1]``.
    """
    n = len(closes)
    if n < period:
        raise ValueError(f"Need at least {period} closes, got {n}")

    # Running sum for O(n)
    s = sum(closes[:period])
    ma: list[float] = [s / period]
    for i in range(period, n):
        s += closes[i] - closes[i - period]
        ma.append(s / period)
    return ma
