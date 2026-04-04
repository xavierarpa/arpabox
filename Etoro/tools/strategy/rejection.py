"""Rejection detection — pin bar, engulfing, wick rejection."""

from __future__ import annotations

from .box_engine import Candle
from .trend import Trend


def detect_rejection(
    candle: Candle,
    prev_candle: Candle,
    zone_price: float,
    trend: Trend,
    *,
    tolerance_pct: float = 0.30,
    wick_body_ratio: float = 2.0,
    wick_range_ratio: float = 0.6,
) -> bool:
    """Return True if *candle* shows rejection at *zone_price*.

    Checks for: pin bar, engulfing, wick rejection.

    Parameters
    ----------
    tolerance_pct : fraction of candle range considered "touching" the zone
    wick_body_ratio : minimum lower/upper wick vs body for pin bar
    wick_range_ratio : minimum wick vs full range for wick rejection
    """
    full_range = candle.high - candle.low
    if full_range == 0:
        return False

    tolerance = full_range * tolerance_pct

    # Check if price touched the zone
    if trend == Trend.BULLISH:
        touched = abs(candle.low - zone_price) <= tolerance
    else:
        touched = abs(candle.high - zone_price) <= tolerance

    if not touched:
        return False

    body = abs(candle.close - candle.open)
    lower_wick = min(candle.open, candle.close) - candle.low
    upper_wick = candle.high - max(candle.open, candle.close)

    if trend == Trend.BULLISH:
        is_pin = lower_wick > body * wick_body_ratio and candle.close > candle.open

        is_engulfing = (
            candle.close > candle.open
            and candle.open < min(prev_candle.open, prev_candle.close)
            and candle.close > max(prev_candle.open, prev_candle.close)
        )

        is_wick = lower_wick > full_range * wick_range_ratio and candle.close > zone_price

        return is_pin or is_engulfing or is_wick

    else:  # BEARISH
        is_pin = upper_wick > body * wick_body_ratio and candle.close < candle.open

        is_engulfing = (
            candle.close < candle.open
            and candle.open > max(prev_candle.open, prev_candle.close)
            and candle.close < min(prev_candle.open, prev_candle.close)
        )

        is_wick = upper_wick > full_range * wick_range_ratio and candle.close < zone_price

        return is_pin or is_engulfing or is_wick
