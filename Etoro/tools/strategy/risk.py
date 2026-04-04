"""Risk sizing — lot-size calculation and fragmented entries."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Sequence

from .signals import Signal
from .trend import Trend


def calculate_lot_size(
    capital: float,
    entry_price: float,
    sl_price: float,
    point_value: float,
    risk_pct: float = 0.01,
) -> float:
    """Calculate position size so that the SL distance equals *risk_pct* of *capital*.

    Returns lot size rounded to 2 decimals.
    """
    sl_points = abs(entry_price - sl_price)
    if sl_points == 0 or point_value == 0:
        return 0.0
    risk_amount = capital * risk_pct
    return round(risk_amount / (sl_points * point_value), 2)


@dataclass
class FragmentedOrder:
    level: float
    sl: float
    lot: float
    order_type: Literal["BUY_LIMIT", "SELL_LIMIT"]


def build_fragmented_entries(
    signal: Signal,
    capital: float,
    point_value: float,
    fib_levels: Sequence[float] = (0.5, 0.618, 0.764),
    risk_pct: float = 0.01,
) -> list[FragmentedOrder]:
    """Split the total 1% risk across multiple limit orders at fib levels.

    Parameters
    ----------
    fib_levels : fibonacci retrace levels inside the box
    """
    box = signal.box
    trend_bull = signal.direction == Trend.BULLISH
    sl = box.bottom if trend_bull else box.top
    risk_per = capital * risk_pct / len(fib_levels)

    orders: list[FragmentedOrder] = []
    for lvl in fib_levels:
        entry = box.fib(lvl, trend_bullish=trend_bull)
        sl_pts = abs(entry - sl)
        if sl_pts == 0 or point_value == 0:
            continue
        lot = round(risk_per / (sl_pts * point_value), 2)
        otype: Literal["BUY_LIMIT", "SELL_LIMIT"] = "BUY_LIMIT" if trend_bull else "SELL_LIMIT"
        orders.append(FragmentedOrder(level=entry, sl=sl, lot=lot, order_type=otype))
    return orders
