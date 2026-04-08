"""Signal types for ArpaBox trading."""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

from .types import Box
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
    box: Box | None = None
    timestamp: str = ""
