"""Box Engine — BUILDING → CONFIRMED → BROKEN state machine.

Implements the full pseudocode from ArpaBox_BoxEngine_Pseudocode.md.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Sequence


class Direction(str, Enum):
    UP_BOX = "UP_BOX"
    DOWN_BOX = "DOWN_BOX"


class BoxPhase(str, Enum):
    BUILDING = "BUILDING"
    CONFIRMED = "CONFIRMED"
    BROKEN = "BROKEN"


class BreakoutType(str, Enum):
    CONTINUATION = "CONTINUATION"
    FAILURE = "FAILURE"


@dataclass
class Candle:
    timestamp: str
    open: float
    high: float
    low: float
    close: float
    volume: float = 0.0


@dataclass
class Box:
    id: int = 0
    start_index: int = 0
    end_index: int | None = None
    direction: Direction = Direction.UP_BOX
    phase: BoxPhase = BoxPhase.BUILDING
    anchor_price: float = 0.0
    top: float = 0.0
    bottom: float = 0.0
    extreme_price: float = 0.0
    extreme_index: int = 0
    confirm_level: float = 0.0
    retrace_price: float | None = None
    retrace_index: int | None = None
    height: float = 0.0
    bars_in_build: int = 0
    bars_since_extreme: int = 0
    is_locked: bool = False

    @property
    def mid50(self) -> float:
        return (self.top + self.bottom) / 2.0

    def fib(self, level: float, trend_bullish: bool) -> float:
        r = self.top - self.bottom
        if trend_bullish:
            return self.top - r * level
        return self.bottom + r * level


@dataclass
class BoxConfig:
    swing_lookback: int = 5
    min_box_height_points: float = 0.0
    confirm_ratio: float = 0.50
    breakout_buffer_points: float = 0.0
    max_build_bars: int = 200


# ---------------------------------------------------------------------------
# Anchor detection
# ---------------------------------------------------------------------------

@dataclass
class _Anchor:
    is_low: bool
    price: float
    index: int


def _detect_anchor(candles: Sequence[Candle], i: int, lookback: int) -> _Anchor | None:
    if i < lookback or i + lookback >= len(candles):
        return None

    window = candles[i - lookback: i + lookback + 1]
    low_val = candles[i].low
    high_val = candles[i].high

    is_swing_low = all(low_val <= c.low for c in window)
    is_swing_high = all(high_val >= c.high for c in window)

    if is_swing_low and not is_swing_high:
        return _Anchor(is_low=True, price=low_val, index=i)
    if is_swing_high and not is_swing_low:
        return _Anchor(is_low=False, price=high_val, index=i)
    return None


# ---------------------------------------------------------------------------
# Box helpers
# ---------------------------------------------------------------------------

_box_counter = 0


def _next_id() -> int:
    global _box_counter
    _box_counter += 1
    return _box_counter


def _recompute_levels(box: Box, ratio: float) -> None:
    box.height = box.top - box.bottom
    if box.direction == Direction.UP_BOX:
        box.confirm_level = box.top - box.height * ratio
    else:
        box.confirm_level = box.bottom + box.height * ratio


def _create_box(anchor: _Anchor, idx: int, cfg: BoxConfig) -> Box:
    b = Box(id=_next_id(), start_index=anchor.index, phase=BoxPhase.BUILDING)
    if anchor.is_low:
        b.direction = Direction.UP_BOX
        b.bottom = anchor.price
        b.top = anchor.price
        b.anchor_price = anchor.price
        b.extreme_price = anchor.price
    else:
        b.direction = Direction.DOWN_BOX
        b.top = anchor.price
        b.bottom = anchor.price
        b.anchor_price = anchor.price
        b.extreme_price = anchor.price
    _recompute_levels(b, cfg.confirm_ratio)
    return b


# ---------------------------------------------------------------------------
# Phase updates
# ---------------------------------------------------------------------------

def _update_building(box: Box, c: Candle, i: int, cfg: BoxConfig) -> None:
    box.bars_in_build += 1

    new_extreme = False
    if box.direction == Direction.UP_BOX:
        if c.high > box.top:
            box.top = c.high
            box.extreme_price = c.high
            box.extreme_index = i
            new_extreme = True
    else:
        if c.low < box.bottom:
            box.bottom = c.low
            box.extreme_price = c.low
            box.extreme_index = i
            new_extreme = True

    # Locking mechanism (matches Pine Script)
    # Box must stabilize (no new extremes for `swing_lookback` bars) before confirmation
    if new_extreme:
        box.bars_since_extreme = 0
        box.is_locked = False
    else:
        box.bars_since_extreme += 1

    if not box.is_locked and box.bars_since_extreme >= cfg.swing_lookback:
        box.is_locked = True

    box.height = box.top - box.bottom
    if box.is_locked and box.height >= cfg.min_box_height_points:
        _recompute_levels(box, cfg.confirm_ratio)


def _check_confirmation(box: Box, c: Candle, cfg: BoxConfig) -> bool:
    # Must be locked (stable) before confirmation — matches Pine locking mechanism
    if not box.is_locked:
        return False
    if box.height < cfg.min_box_height_points:
        return False
    buf = cfg.breakout_buffer_points
    if box.direction == Direction.UP_BOX:
        touched = c.low <= box.confirm_level
        broke = c.close < (box.bottom - buf)
        return touched and not broke
    else:
        touched = c.high >= box.confirm_level
        broke = c.close > (box.top + buf)
        return touched and not broke


def _update_retrace(box: Box, c: Candle, i: int) -> None:
    if box.direction == Direction.UP_BOX:
        if box.retrace_price is None or c.low < box.retrace_price:
            box.retrace_price = c.low
            box.retrace_index = i
    else:
        if box.retrace_price is None or c.high > box.retrace_price:
            box.retrace_price = c.high
            box.retrace_index = i


def _check_breakout(box: Box, c: Candle, cfg: BoxConfig) -> BreakoutType | None:
    buf = cfg.breakout_buffer_points
    if box.direction == Direction.UP_BOX:
        if c.close > (box.top + buf):
            return BreakoutType.CONTINUATION
        if c.close < (box.bottom - buf):
            return BreakoutType.FAILURE
    else:
        if c.close < (box.bottom - buf):
            return BreakoutType.CONTINUATION
        if c.close > (box.top + buf):
            return BreakoutType.FAILURE
    return None


def _spawn_next(old: Box, brk: BreakoutType, c: Candle, i: int, cfg: BoxConfig) -> Box:
    if brk == BreakoutType.CONTINUATION:
        if old.direction == Direction.UP_BOX:
            anchor = _Anchor(is_low=True, price=old.retrace_price or old.bottom, index=old.retrace_index or i)
        else:
            anchor = _Anchor(is_low=False, price=old.retrace_price or old.top, index=old.retrace_index or i)
    else:  # FAILURE
        if old.direction == Direction.UP_BOX:
            anchor = _Anchor(is_low=False, price=old.top, index=old.extreme_index)
        else:
            anchor = _Anchor(is_low=True, price=old.bottom, index=old.extreme_index)
    return _create_box(anchor, i, cfg)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

class BoxEngine:
    """Stateful box-construction engine."""

    def __init__(self, cfg: BoxConfig | None = None):
        self.cfg = cfg or BoxConfig()
        self.boxes: list[Box] = []
        self._active: Box | None = None

    def reset(self) -> None:
        global _box_counter
        _box_counter = 0
        self.boxes.clear()
        self._active = None

    @property
    def active_box(self) -> Box | None:
        return self._active

    def process(self, candles: Sequence[Candle]) -> list[Box]:
        """Run the full engine over a candle array and return all boxes."""
        self.reset()
        for i, c in enumerate(candles):
            self.update(c, i, candles)
        # close any remaining active box
        if self._active is not None:
            self._active.end_index = len(candles) - 1
            self.boxes.append(self._active)
        return self.boxes

    def update(self, c: Candle, i: int, candles: Sequence[Candle]) -> None:
        """Incremental per-bar update (for live streaming)."""
        if self._active is None:
            anchor = _detect_anchor(candles, i, self.cfg.swing_lookback)
            if anchor is not None:
                self._active = _create_box(anchor, i, self.cfg)
            return

        box = self._active

        if box.phase == BoxPhase.BUILDING:
            _update_building(box, c, i, self.cfg)
            if _check_confirmation(box, c, self.cfg):
                box.phase = BoxPhase.CONFIRMED
                box.retrace_price = None
                box.retrace_index = None
            if box.bars_in_build > self.cfg.max_build_bars:
                box.end_index = i
                self.boxes.append(box)
                self._active = None

        elif box.phase == BoxPhase.CONFIRMED:
            _update_retrace(box, c, i)
            brk = _check_breakout(box, c, self.cfg)
            if brk is not None:
                box.phase = BoxPhase.BROKEN
                box.end_index = i
                self.boxes.append(box)
                self._active = _spawn_next(box, brk, c, i, self.cfg)
