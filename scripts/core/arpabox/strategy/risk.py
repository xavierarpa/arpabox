"""Risk sizing — lot-size calculation and fragmented entries."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal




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



