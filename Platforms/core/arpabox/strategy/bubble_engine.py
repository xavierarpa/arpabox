"""Bubble Engine — Lock-break micro-box construction.

Faithfully implements the Bubble Engine from ArpaBox_Indicator_v1.pine:
- Smallest possible boxes via lock-break mechanism
- Once locked, dimensions are FROZEN; new extreme = immediate break
- Close beyond opposite side while locked = failure break
- CONFIRMED phase uses high/low (not close) for breakout detection
- Auto-confirm safety valve
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

from .box_engine import Box, BoxPhase, Direction, Candle


@dataclass
class BubbleConfig:
    swing_lookback: int = 1
    confirm_ratio: float = 0.50
    breakout_buffer_points: float = 0.0
    min_box_height_points: float = 0.0
    max_build_bars: int = 30
    auto_confirm: bool = True


# ---------------------------------------------------------------------------
# Anchor detection — delayed (matches Pine isSwingHigh / isSwingLow)
# ---------------------------------------------------------------------------

@dataclass
class _Anchor:
    is_low: bool
    price: float
    index: int


def _detect_anchor(candles: Sequence[Candle], i: int, lb: int) -> _Anchor | None:
    """At bar *i*, check if bar *i − lb* is a swing anchor."""
    if i < 2 * lb:
        return None
    piv = i - lb
    low_val = candles[piv].low
    high_val = candles[piv].high
    is_low = True
    is_high = True
    for k in range(piv - lb, piv + lb + 1):
        if candles[k].low < low_val:
            is_low = False
        if candles[k].high > high_val:
            is_high = False
        if not is_low and not is_high:
            break
    if is_low and not is_high:
        return _Anchor(True, low_val, piv)
    if is_high and not is_low:
        return _Anchor(False, high_val, piv)
    return None


# ---------------------------------------------------------------------------
# Engine
# ---------------------------------------------------------------------------

def _calc_confirm(top: float, bottom: float, direction: Direction,
                  ratio: float) -> float:
    h = top - bottom
    return top - h * ratio if direction == Direction.UP_BOX else bottom + h * ratio


class BubbleBoxEngine:
    """Lock-break bubble construction engine.

    Same ``active_box`` / ``update()`` interface as :class:`BoxEngine`.
    """

    def __init__(self, cfg: BubbleConfig | None = None):
        self.cfg = cfg or BubbleConfig()
        self._active: Box | None = None
        self.boxes: list[Box] = []
        self._id_counter: int = 0
        # Extra building state
        self._deep_retrace: float | None = None
        self._deep_retrace_idx: int | None = None
        self._locked: bool = False
        self._bars_since: int = 0
        self._build_bars: int = 0

    @property
    def active_box(self) -> Box | None:
        return self._active

    def reset(self) -> None:
        self.__init__(self.cfg)  # type: ignore[misc]

    def _next_id(self) -> int:
        self._id_counter += 1
        return self._id_counter

    def _reset_build_state(self) -> None:
        self._deep_retrace = None
        self._deep_retrace_idx = None
        self._locked = False
        self._bars_since = 0
        self._build_bars = 0

    def _finalize(self, box: Box, i: int) -> None:
        box.phase = BoxPhase.BROKEN
        box.end_index = i
        self.boxes.append(box)

    # -- spawn helpers ---------------------------------------------------

    def _new_box(self, direction: Direction, top: float, bottom: float,
                 start_idx: int, extreme: float, extreme_idx: int) -> Box:
        b = Box(
            id=self._next_id(),
            start_index=start_idx,
            phase=BoxPhase.BUILDING,
            direction=direction,
            top=top, bottom=bottom,
            anchor_price=bottom if direction == Direction.UP_BOX else top,
            extreme_price=extreme, extreme_index=extreme_idx,
            height=top - bottom,
        )
        b.confirm_level = _calc_confirm(top, bottom, direction, self.cfg.confirm_ratio)
        return b

    def _spawn_continuation(self, old: Box, c: Candle, i: int) -> None:
        rP = self._deep_retrace
        rI = self._deep_retrace_idx
        if old.direction == Direction.UP_BOX:
            anchor = rP if rP is not None else c.low
            anchor_i = rI if rI is not None else i
            self._active = self._new_box(Direction.UP_BOX, c.high, anchor,
                                         anchor_i, c.high, i)
        else:
            anchor = rP if rP is not None else c.high
            anchor_i = rI if rI is not None else i
            self._active = self._new_box(Direction.DOWN_BOX, anchor, c.low,
                                         anchor_i, c.low, i)
        self._reset_build_state()

    def _spawn_failure(self, old: Box, c: Candle, i: int) -> None:
        eI = old.extreme_index or i
        if old.direction == Direction.UP_BOX:
            self._active = self._new_box(Direction.DOWN_BOX, old.top, c.low,
                                         eI, c.low, i)
        else:
            self._active = self._new_box(Direction.UP_BOX, c.high, old.bottom,
                                         eI, c.high, i)
        self._reset_build_state()

    def _spawn_confirmed_cont(self, old: Box, c: Candle, i: int) -> None:
        rP = old.retrace_price
        rI = old.retrace_index
        if old.direction == Direction.UP_BOX:
            anchor = rP if rP is not None else old.bottom
            anchor_i = rI if rI is not None else i
            self._active = self._new_box(Direction.UP_BOX, c.high, anchor,
                                         anchor_i, c.high, i)
        else:
            anchor = rP if rP is not None else old.top
            anchor_i = rI if rI is not None else i
            self._active = self._new_box(Direction.DOWN_BOX, anchor, c.low,
                                         anchor_i, c.low, i)
        self._reset_build_state()

    def _spawn_confirmed_fail(self, old: Box, c: Candle, i: int) -> None:
        eI = old.extreme_index or i
        if old.direction == Direction.UP_BOX:
            self._active = self._new_box(Direction.DOWN_BOX, old.top, c.low,
                                         eI, c.low, i)
        else:
            self._active = self._new_box(Direction.UP_BOX, c.high, old.bottom,
                                         eI, c.high, i)
        self._reset_build_state()

    # -- phase updates ---------------------------------------------------

    def _update_building(self, box: Box, c: Candle, i: int) -> None:
        self._build_bars += 1

        if not self._locked:
            # ╌╌ UNLOCKED: expand extreme ╌╌
            new_ext = False
            if box.direction == Direction.UP_BOX:
                if c.high > box.top:
                    box.top = c.high
                    box.extreme_price = c.high
                    box.extreme_index = i
                    new_ext = True
            else:
                if c.low < box.bottom:
                    box.bottom = c.low
                    box.extreme_price = c.low
                    box.extreme_index = i
                    new_ext = True

            if new_ext:
                self._deep_retrace = None
                self._deep_retrace_idx = None
                self._bars_since = 0
            else:
                self._bars_since += 1
                if box.direction == Direction.UP_BOX:
                    if self._deep_retrace is None or c.low < self._deep_retrace:
                        self._deep_retrace = c.low
                        self._deep_retrace_idx = i
                else:
                    if self._deep_retrace is None or c.high > self._deep_retrace:
                        self._deep_retrace = c.high
                        self._deep_retrace_idx = i

            if self._bars_since >= self.cfg.swing_lookback:
                self._locked = True
                box.confirm_level = _calc_confirm(
                    box.top, box.bottom, box.direction, self.cfg.confirm_ratio)
        else:
            # ╌╌ LOCKED: dimensions frozen ╌╌
            # Track deep retrace
            if box.direction == Direction.UP_BOX:
                if self._deep_retrace is None or c.low < self._deep_retrace:
                    self._deep_retrace = c.low
                    self._deep_retrace_idx = i
            else:
                if self._deep_retrace is None or c.high > self._deep_retrace:
                    self._deep_retrace = c.high
                    self._deep_retrace_idx = i

            lock_broken = False

            # Lock-break CONTINUATION: new extreme beyond lock
            if box.direction == Direction.UP_BOX and c.high > box.top:
                lock_broken = True
                self._finalize(box, i)
                self._spawn_continuation(box, c, i)
            elif box.direction == Direction.DOWN_BOX and c.low < box.bottom:
                lock_broken = True
                self._finalize(box, i)
                self._spawn_continuation(box, c, i)

            # Lock-break FAILURE: close beyond opposite side
            if not lock_broken:
                buf = self.cfg.breakout_buffer_points
                if box.direction == Direction.UP_BOX and c.close < (box.bottom - buf):
                    lock_broken = True
                    self._finalize(box, i)
                    self._spawn_failure(box, c, i)
                elif box.direction == Direction.DOWN_BOX and c.close > (box.top + buf):
                    lock_broken = True
                    self._finalize(box, i)
                    self._spawn_failure(box, c, i)

            if lock_broken:
                box.height = box.top - box.bottom
                return  # new bubble spawned — stop processing old one

            # Normal confirmation (only if no lock-break)
            box_h = box.top - box.bottom
            if box_h >= self.cfg.min_box_height_points:
                if box.direction == Direction.UP_BOX:
                    ret = self._deep_retrace if self._deep_retrace is not None else c.low
                    confirmed = ret <= box.confirm_level
                else:
                    ret = self._deep_retrace if self._deep_retrace is not None else c.high
                    confirmed = ret >= box.confirm_level
                if confirmed:
                    box.phase = BoxPhase.CONFIRMED
                    if box.direction == Direction.UP_BOX:
                        box.retrace_price = self._deep_retrace or c.low
                        box.retrace_index = self._deep_retrace_idx or i
                    else:
                        box.retrace_price = self._deep_retrace or c.high
                        box.retrace_index = self._deep_retrace_idx or i

        # Auto-confirm safety
        if (self.cfg.auto_confirm
                and self._build_bars > self.cfg.max_build_bars
                and box.phase == BoxPhase.BUILDING):
            box.phase = BoxPhase.CONFIRMED
            if box.direction == Direction.UP_BOX:
                box.retrace_price = self._deep_retrace or c.low
                box.retrace_index = self._deep_retrace_idx or i
            else:
                box.retrace_price = self._deep_retrace or c.high
                box.retrace_index = self._deep_retrace_idx or i

        box.height = box.top - box.bottom

    def _update_confirmed(self, box: Box, c: Candle, i: int) -> None:
        # Track retrace
        if box.direction == Direction.UP_BOX:
            if box.retrace_price is None or c.low < box.retrace_price:
                box.retrace_price = c.low
                box.retrace_index = i
        else:
            if box.retrace_price is None or c.high > box.retrace_price:
                box.retrace_price = c.high
                box.retrace_index = i

        # Breakout by HIGH/LOW (not close — more aggressive, matches Pine bubble)
        brk = 0
        buf = self.cfg.breakout_buffer_points
        if box.direction == Direction.UP_BOX:
            if c.high > (box.top + buf):
                brk = 1
            elif c.low < (box.bottom - buf):
                brk = -1
        else:
            if c.low < (box.bottom - buf):
                brk = 1
            elif c.high > (box.top + buf):
                brk = -1

        if brk != 0:
            self._finalize(box, i)
            if brk == 1:
                self._spawn_confirmed_cont(box, c, i)
            else:
                self._spawn_confirmed_fail(box, c, i)

    # -- public API ------------------------------------------------------

    def update(self, c: Candle, i: int, candles: Sequence[Candle]) -> None:
        if self._active is None:
            anchor = _detect_anchor(candles, i, self.cfg.swing_lookback)
            if anchor is not None:
                if anchor.is_low:
                    self._active = self._new_box(
                        Direction.UP_BOX, anchor.price, anchor.price,
                        anchor.index, anchor.price, anchor.index)
                else:
                    self._active = self._new_box(
                        Direction.DOWN_BOX, anchor.price, anchor.price,
                        anchor.index, anchor.price, anchor.index)
                self._reset_build_state()
            return

        box = self._active
        if box.phase == BoxPhase.BUILDING:
            self._update_building(box, c, i)
        elif box.phase == BoxPhase.CONFIRMED:
            self._update_confirmed(box, c, i)

    def process(self, candles: Sequence[Candle]) -> list[Box]:
        self.reset()
        for i, c in enumerate(candles):
            self.update(c, i, candles)
        if self._active is not None:
            self._active.end_index = len(candles) - 1
            self.boxes.append(self._active)
        return self.boxes
