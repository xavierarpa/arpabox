"""Structure Boxes Engine — ZigZag-based structural breakout detection.

Faithfully implements ArpaBox_Indicator.pine Structure Engine logic:
- ZigZag pivot detection with delayed confirmation (lookback bars on each side)
- HH/HL/LH/LL classification
- Boxes created ONLY on structural breakouts (HH > active top, LL < active bot)
- Retrace tracking with selectable mode (first/last/deepest)
- Box extension and freeze by price
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

from .box_engine import Box, BoxPhase, Direction, Candle


@dataclass
class StructConfig:
    swing_lookback: int = 10
    retrace_mode: str = "last"  # "first", "last", "deepest"


# ---------------------------------------------------------------------------
# Retrace state
# ---------------------------------------------------------------------------

@dataclass
class _RetState:
    """Tracks first / last / deepest retrace between breakouts."""
    first_val: float | None = None
    first_idx: int | None = None
    deep_val: float | None = None
    deep_idx: int | None = None
    last_val: float | None = None
    last_idx: int | None = None

    def reset(self) -> None:
        self.first_val = self.first_idx = None
        self.deep_val = self.deep_idx = None
        self.last_val = self.last_idx = None

    def track_low(self, val: float, idx: int) -> None:
        if self.first_val is None:
            self.first_val, self.first_idx = val, idx
        if self.deep_val is None or val < self.deep_val:
            self.deep_val, self.deep_idx = val, idx
        self.last_val, self.last_idx = val, idx

    def track_high(self, val: float, idx: int) -> None:
        if self.first_val is None:
            self.first_val, self.first_idx = val, idx
        if self.deep_val is None or val > self.deep_val:
            self.deep_val, self.deep_idx = val, idx
        self.last_val, self.last_idx = val, idx

    def select(self, mode: str, fb_val: float | None, fb_idx: int | None
               ) -> tuple[float | None, int | None]:
        if mode == "first":
            v, t = self.first_val, self.first_idx
        elif mode == "deepest":
            v, t = self.deep_val, self.deep_idx
        else:  # "last"
            v, t = self.last_val, self.last_idx
        if v is None:
            return fb_val, fb_idx
        return v, t


# ---------------------------------------------------------------------------
# Pivot detection — delayed (matches Pine ta.pivothigh / ta.pivotlow)
# ---------------------------------------------------------------------------

def _detect_pivot_high(candles: Sequence[Candle], i: int, lb: int
                       ) -> tuple[float, int] | None:
    """At bar *i*, check if bar *i − lb* is a swing high."""
    if i < 2 * lb:
        return None
    piv = i - lb
    val = candles[piv].high
    for k in range(piv - lb, piv + lb + 1):
        if k != piv and candles[k].high > val:
            return None
    return (val, piv)


def _detect_pivot_low(candles: Sequence[Candle], i: int, lb: int
                      ) -> tuple[float, int] | None:
    """At bar *i*, check if bar *i − lb* is a swing low."""
    if i < 2 * lb:
        return None
    piv = i - lb
    val = candles[piv].low
    for k in range(piv - lb, piv + lb + 1):
        if k != piv and candles[k].low < val:
            return None
    return (val, piv)


# ---------------------------------------------------------------------------
# Engine
# ---------------------------------------------------------------------------

class StructureBoxEngine:
    """ZigZag structure boxes — creates boxes on HH/LL breakouts.

    Produces :class:`Box` objects with ``phase=CONFIRMED`` while
    the box is active (not frozen).  Once the price exits the box
    range the box is frozen (``phase=BROKEN``) and ``active_box``
    returns ``None`` until the next structural breakout.
    """

    def __init__(self, cfg: StructConfig | None = None):
        self.cfg = cfg or StructConfig()
        self._dir: int = 0
        self._swH: float | None = None
        self._swH_idx: int | None = None
        self._swL: float | None = None
        self._swL_idx: int | None = None
        self._swH_prev: float | None = None
        self._swL_prev: float | None = None
        self._active: Box | None = None
        self._active_top: float | None = None
        self._active_bot: float | None = None
        self._box_frozen: bool = True
        self._box_base_val: float | None = None
        self._box_base_idx: int | None = None
        self._ret_HL = _RetState()
        self._ret_LH = _RetState()
        self.boxes: list[Box] = []
        self._id_counter: int = 0

    @property
    def active_box(self) -> Box | None:
        if self._active is not None and not self._box_frozen:
            return self._active
        return None

    def reset(self) -> None:
        self.__init__(self.cfg)  # type: ignore[misc]

    def update(self, c: Candle, i: int, candles: Sequence[Candle]) -> None:
        lb = self.cfg.swing_lookback
        ph = _detect_pivot_high(candles, i, lb)
        pl = _detect_pivot_low(candles, i, lb)
        if ph is not None:
            self._handle_pivot_high(ph[0], ph[1])
        if pl is not None:
            self._handle_pivot_low(pl[0], pl[1])
        if self._active is not None and not self._box_frozen:
            if c.high > self._active_top or c.low < self._active_bot:
                self._freeze_active(i)

    def process(self, candles: Sequence[Candle]) -> list[Box]:
        self.reset()
        for i, c in enumerate(candles):
            self.update(c, i, candles)
        if self._active is not None and not self._box_frozen:
            self._active.end_index = len(candles) - 1
            self.boxes.append(self._active)
        return self.boxes

    # -- internal helpers -----------------------------------------------

    def _next_id(self) -> int:
        self._id_counter += 1
        return self._id_counter

    @staticmethod
    def _classify_high(ph: float, ref: float | None) -> str:
        return "High" if ref is None else ("HH" if ph > ref else "LH")

    @staticmethod
    def _classify_low(pl: float, ref: float | None) -> str:
        return "Low" if ref is None else ("HL" if pl > ref else "LL")

    @staticmethod
    def _is_hh(cls: str) -> bool:
        return cls in ("HH", "High")

    @staticmethod
    def _is_ll(cls: str) -> bool:
        return cls in ("LL", "Low")

    def _can_break_up(self, ph: float) -> bool:
        return self._box_frozen or self._active is None or ph > self._active_top

    def _can_break_down(self, pl: float) -> bool:
        return self._box_frozen or self._active is None or pl < self._active_bot

    def _freeze_active(self, end_idx: int) -> None:
        if self._active is not None and not self._box_frozen:
            self._active.phase = BoxPhase.BROKEN
            self._active.end_index = end_idx
            self._box_frozen = True
            self.boxes.append(self._active)

    def _create_struct_box(self, top: float, bottom: float,
                           start_idx: int, is_bull: bool) -> Box:
        return Box(
            id=self._next_id(),
            start_index=start_idx,
            direction=Direction.UP_BOX if is_bull else Direction.DOWN_BOX,
            phase=BoxPhase.CONFIRMED,
            top=top, bottom=bottom, height=top - bottom,
            anchor_price=bottom if is_bull else top,
            extreme_price=top if is_bull else bottom,
        )

    def _bull_retrace(self) -> tuple[float | None, int | None]:
        fb_val = self._active_bot if self._active_bot is not None else self._swL
        val, idx = self._ret_HL.select(self.cfg.retrace_mode, fb_val, self._swL_idx)
        if val is not None and self._active_bot is not None:
            val = max(val, self._active_bot)
        return val, idx

    def _bear_retrace(self) -> tuple[float | None, int | None]:
        fb_val = self._active_top if self._active_top is not None else self._swH
        val, idx = self._ret_LH.select(self.cfg.retrace_mode, fb_val, self._swH_idx)
        if val is not None and self._active_top is not None:
            val = min(val, self._active_top)
        return val, idx

    def _make_bull_box(self, ph: float, piv_idx: int) -> None:
        b_val, b_idx = self._bull_retrace()
        self._freeze_active(piv_idx)
        if b_val is not None and b_idx is not None:
            bx = self._create_struct_box(ph, b_val, b_idx, is_bull=True)
            self._active = bx
            self._active_top = ph
            self._active_bot = b_val
            self._box_frozen = False
            self._box_base_val = b_val
            self._box_base_idx = b_idx
        self._ret_HL.reset()
        self._ret_LH.reset()

    def _make_bear_box(self, pl: float, piv_idx: int) -> None:
        b_val, b_idx = self._bear_retrace()
        self._freeze_active(piv_idx)
        if b_val is not None and b_idx is not None:
            bx = self._create_struct_box(b_val, pl, b_idx, is_bull=False)
            self._active = bx
            self._active_top = b_val
            self._active_bot = pl
            self._box_frozen = False
            self._box_base_val = b_val
            self._box_base_idx = b_idx
        self._ret_HL.reset()
        self._ret_LH.reset()

    # -- ZigZag pivot handlers ------------------------------------------

    def _handle_pivot_high(self, ph: float, piv_idx: int) -> None:
        if self._dir == 0:
            self._swH, self._swH_idx = ph, piv_idx
            self._dir = 1

        elif self._dir == -1:
            cls = self._classify_high(ph, self._swH)
            if self._is_hh(cls):
                if self._can_break_up(ph):
                    self._make_bull_box(ph, piv_idx)
                else:
                    self._ret_LH.track_high(ph, piv_idx)
            else:
                self._ret_LH.track_high(ph, piv_idx)
            self._swH_prev = self._swH
            self._swH, self._swH_idx = ph, piv_idx
            self._dir = 1

        else:  # dir == 1 — consecutive HIGH
            if ph >= self._swH:
                cls = self._classify_high(ph, self._swH_prev)
                if self._is_hh(cls):
                    if self._can_break_up(ph):
                        if (self._active is not None
                                and self._box_base_idx is not None
                                and not self._box_frozen):
                            self._active.top = ph
                            self._active.height = ph - self._active.bottom
                            self._active.extreme_price = ph
                            self._active_top = ph
                        else:
                            self._make_bull_box(ph, piv_idx)
                    else:
                        self._ret_LH.track_high(ph, piv_idx)
                else:
                    self._ret_LH.track_high(ph, piv_idx)
                self._swH, self._swH_idx = ph, piv_idx
            else:
                self._ret_LH.track_high(ph, piv_idx)

    def _handle_pivot_low(self, pl: float, piv_idx: int) -> None:
        if self._dir == 0:
            self._swL, self._swL_idx = pl, piv_idx
            self._dir = -1

        elif self._dir == 1:
            cls = self._classify_low(pl, self._swL)
            if self._is_ll(cls):
                if self._can_break_down(pl):
                    self._make_bear_box(pl, piv_idx)
                else:
                    self._ret_HL.track_low(pl, piv_idx)
            else:
                self._ret_HL.track_low(pl, piv_idx)
            self._swL_prev = self._swL
            self._swL, self._swL_idx = pl, piv_idx
            self._dir = -1

        else:  # dir == -1 — consecutive LOW
            if pl <= self._swL:
                cls = self._classify_low(pl, self._swL_prev)
                if self._is_ll(cls):
                    if self._can_break_down(pl):
                        if (self._active is not None
                                and self._box_base_idx is not None
                                and not self._box_frozen):
                            self._active.bottom = pl
                            self._active.height = self._active.top - pl
                            self._active.extreme_price = pl
                            self._active_bot = pl
                        else:
                            self._make_bear_box(pl, piv_idx)
                    else:
                        self._ret_HL.track_low(pl, piv_idx)
                else:
                    self._ret_HL.track_low(pl, piv_idx)
                self._swL, self._swL_idx = pl, piv_idx
            else:
                self._ret_HL.track_low(pl, piv_idx)
