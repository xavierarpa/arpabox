"""Structure Engine — ZigZag pivot detection + HH/HL/LH/LL classification.

Implements the logic from ArpaBox_StructureBoxes_Scenarios.md.
Detects structural breakouts and creates structure boxes.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Sequence

from .box_engine import Candle


class PivotType(str, Enum):
    HIGH = "HIGH"
    LOW = "LOW"


class StructureLabel(str, Enum):
    HH = "HH"
    HL = "HL"
    LH = "LH"
    LL = "LL"


@dataclass
class Pivot:
    type: PivotType
    price: float
    index: int
    label: StructureLabel | None = None


@dataclass
class StructureBox:
    """Box created on a structural breakout."""
    bullish: bool
    top: float
    bottom: float
    left_index: int
    right_index: int | None = None
    frozen: bool = False


class StructureEngine:
    """Detect pivots, classify them, and create structure boxes on breakout."""

    def __init__(self, lookback: int = 5):
        self.lookback = lookback
        self.pivots: list[Pivot] = []
        self.structure_boxes: list[StructureBox] = []
        self._last_swing_high: float | None = None
        self._last_swing_low: float | None = None
        self._active_box: StructureBox | None = None
        self._retrace_lows: list[Pivot] = []
        self._retrace_highs: list[Pivot] = []

    def reset(self) -> None:
        self.pivots.clear()
        self.structure_boxes.clear()
        self._last_swing_high = None
        self._last_swing_low = None
        self._active_box = None
        self._retrace_lows.clear()
        self._retrace_highs.clear()

    # -- pivot detection ------------------------------------------------

    @staticmethod
    def detect_pivot_high(candles: Sequence[Candle], i: int, lb: int) -> float | None:
        if i < lb or i + lb >= len(candles):
            return None
        val = candles[i].high
        if all(val >= candles[j].high for j in range(i - lb, i + lb + 1) if j != i):
            return val
        return None

    @staticmethod
    def detect_pivot_low(candles: Sequence[Candle], i: int, lb: int) -> float | None:
        if i < lb or i + lb >= len(candles):
            return None
        val = candles[i].low
        if all(val <= candles[j].low for j in range(i - lb, i + lb + 1) if j != i):
            return val
        return None

    # -- classification -------------------------------------------------

    def _classify_high(self, price: float) -> StructureLabel:
        if self._last_swing_high is None or price > self._last_swing_high:
            return StructureLabel.HH
        return StructureLabel.LH

    def _classify_low(self, price: float) -> StructureLabel:
        if self._last_swing_low is None or price < self._last_swing_low:
            return StructureLabel.LL
        return StructureLabel.HL

    # -- breakout logic -------------------------------------------------

    def _can_break(self, is_high: bool, price: float) -> bool:
        if self._active_box is None or self._active_box.frozen:
            return True
        if is_high and price > self._active_box.top:
            return True
        if not is_high and price < self._active_box.bottom:
            return True
        return False

    def _freeze_active(self, end_idx: int) -> None:
        if self._active_box is not None:
            self._active_box.frozen = True
            self._active_box.right_index = end_idx
            self.structure_boxes.append(self._active_box)

    def _select_retrace_low(self) -> Pivot | None:
        """Select deepest retrace low (default mode)."""
        if not self._retrace_lows:
            return None
        return min(self._retrace_lows, key=lambda p: p.price)

    def _select_retrace_high(self) -> Pivot | None:
        if not self._retrace_highs:
            return None
        return max(self._retrace_highs, key=lambda p: p.price)

    # -- main processing ------------------------------------------------

    def process(self, candles: Sequence[Candle]) -> list[StructureBox]:
        self.reset()
        for i in range(len(candles)):
            self._update_bar(candles, i)
        # extend active box
        if self._active_box is not None and not self._active_box.frozen:
            self._active_box.right_index = len(candles) - 1
            self.structure_boxes.append(self._active_box)
        return self.structure_boxes

    def _update_bar(self, candles: Sequence[Candle], i: int) -> None:
        ph = self.detect_pivot_high(candles, i, self.lookback)
        pl = self.detect_pivot_low(candles, i, self.lookback)

        if ph is not None:
            label = self._classify_high(ph)
            piv = Pivot(PivotType.HIGH, ph, i, label)
            self.pivots.append(piv)

            if label == StructureLabel.HH and self._can_break(True, ph):
                # Bull breakout
                self._freeze_active(i)
                ret = self._select_retrace_low()
                bot = ret.price if ret else (self._last_swing_low or ph)
                left = ret.index if ret else i
                self._active_box = StructureBox(
                    bullish=True, top=ph, bottom=bot,
                    left_index=left,
                )
                self._retrace_lows.clear()
                self._retrace_highs.clear()
            else:
                self._retrace_highs.append(piv)

            self._last_swing_high = ph

        if pl is not None:
            label = self._classify_low(pl)
            piv = Pivot(PivotType.LOW, pl, i, label)
            self.pivots.append(piv)

            if label == StructureLabel.LL and self._can_break(False, pl):
                # Bear breakout
                self._freeze_active(i)
                ret = self._select_retrace_high()
                top = ret.price if ret else (self._last_swing_high or pl)
                left = ret.index if ret else i
                self._active_box = StructureBox(
                    bullish=False, top=top, bottom=pl,
                    left_index=left,
                )
                self._retrace_lows.clear()
                self._retrace_highs.clear()
            else:
                self._retrace_lows.append(piv)

            self._last_swing_low = pl
