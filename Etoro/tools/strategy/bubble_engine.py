"""Bubble Engine — Fractal sub-boxes inside a parent box.

Follows the lock-break micro-box logic from ArpaBox_BubbleBox.md.
Uses faster parameters (swing_lookback=1, max_build_bars=50).
"""

from __future__ import annotations

from typing import Sequence

from .box_engine import (
    Box,
    BoxConfig,
    BoxEngine,
    BoxPhase,
    Candle,
)

_BUBBLE_DEFAULTS = BoxConfig(
    swing_lookback=1,
    confirm_ratio=0.50,
    min_box_height_points=0.0,
    breakout_buffer_points=0.0,
    max_build_bars=50,
)


class BubbleEngine:
    """Run a micro-box engine scoped to a parent box's lifetime.

    Bubbles are 1-level only (no sub-bubbles).
    """

    def __init__(self, cfg: BoxConfig | None = None):
        self.cfg = cfg or _BUBBLE_DEFAULTS
        self._engine = BoxEngine(self.cfg)
        self.bubbles: list[Box] = []

    def reset(self) -> None:
        self._engine.reset()
        self.bubbles.clear()

    def process_within(
        self,
        candles: Sequence[Candle],
        parent: Box,
    ) -> list[Box]:
        """Build bubbles only within the parent box's index range.

        Parameters
        ----------
        candles : full candle array
        parent  : the parent box (BUILDING or CONFIRMED)

        Returns bubbles found inside the parent range.
        """
        start = parent.start_index
        end = parent.end_index if parent.end_index is not None else len(candles) - 1
        sub = candles[start: end + 1]
        if len(sub) < 3:
            return []
        boxes = BoxEngine(self.cfg).process(sub)
        # adjust indices back to global
        for b in boxes:
            b.start_index += start
            if b.end_index is not None:
                b.end_index += start
        self.bubbles.extend(boxes)
        return boxes

    def update(self, c: Candle, i: int, candles: Sequence[Candle], parent_active: bool) -> None:
        """Incremental per-bar update while parent box is alive."""
        if not parent_active:
            # Parent box broke — finalize
            if self._engine.active_box is not None:
                ab = self._engine.active_box
                ab.end_index = i
                self._engine.boxes.append(ab)
                self._engine._active = None
            self.bubbles.extend(self._engine.boxes)
            self._engine.boxes.clear()
            return
        self._engine.update(c, i, candles)
