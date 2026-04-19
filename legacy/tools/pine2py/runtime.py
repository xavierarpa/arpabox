"""Runtime — execution environment that emulates Pine Script built-in functions.

Provides Series, ta.*, barstate, and drawing functions (box/line/label)
that collect artifacts instead of rendering.
"""

from __future__ import annotations

import math as _math
from dataclasses import dataclass, field
from typing import Any


# ─── Sentinel / na ───────────────────────────────────────────────────────────
_NA = float("nan")
_MISSING = object()  # sentinel to distinguish na() with no args from na(None)


def na(x: Any = _MISSING) -> Any:
    """Pine na() — with argument returns True/False; without args returns None (the na sentinel)."""
    if x is _MISSING:
        return None
    if x is None:
        return True
    if isinstance(x, float) and _math.isnan(x):
        return True
    return False


def nz(x: Any, replacement: Any = 0) -> Any:
    """Pine nz() — returns replacement if x is na/None."""
    if x is None:
        return replacement
    if isinstance(x, float) and _math.isnan(x):
        return replacement
    return x


# ─── Safe comparisons (na propagates as False) ──────────────────────────────
def _cmp(a: Any, b: Any, op: str) -> bool:
    """Na-safe comparison: if either is None/NaN returns False."""
    a, b = _unwrap(a), _unwrap(b)
    if _na_check(a) or _na_check(b):
        return False
    if op == ">":
        return a > b
    if op == "<":
        return a < b
    if op == ">=":
        return a >= b
    if op == "<=":
        return a <= b
    return False


def _na_check(a: Any) -> bool:
    return a is None or (isinstance(a, float) and _math.isnan(a))


def _unwrap(a: Any) -> Any:
    """If a is a list (Series), returns the last value (current bar)."""
    if isinstance(a, list):
        return a[-1] if a else None
    return a


def _add(a: Any, b: Any) -> Any:
    a, b = _unwrap(a), _unwrap(b)
    if _na_check(a) or _na_check(b):
        return None
    return a + b


def _sub(a: Any, b: Any) -> Any:
    a, b = _unwrap(a), _unwrap(b)
    if _na_check(a) or _na_check(b):
        return None
    return a - b


def _mul(a: Any, b: Any) -> Any:
    a, b = _unwrap(a), _unwrap(b)
    if _na_check(a) or _na_check(b):
        return None
    return a * b


def _div(a: Any, b: Any) -> Any:
    a, b = _unwrap(a), _unwrap(b)
    if _na_check(a) or _na_check(b):
        return None
    if b == 0:
        return None
    return a / b


def _mod(a: Any, b: Any) -> Any:
    a, b = _unwrap(a), _unwrap(b)
    if _na_check(a) or _na_check(b):
        return None
    if b == 0:
        return None
    return a % b


def _neg(a: Any) -> Any:
    a = _unwrap(a)
    if _na_check(a):
        return None
    return -a


# ─── Series ──────────────────────────────────────────────────────────────────
class Series:
    """Emulates a Pine Script series with historical access via [n]."""

    def __init__(self, initial: Any = None) -> None:
        self._data: list[Any] = []
        if initial is not None:
            self._data.append(initial)

    def push(self, value: Any) -> None:
        self._data.append(value)

    def __getitem__(self, n: int) -> Any:
        """series[n] = value from n bars ago."""
        idx = len(self._data) - 1 - n
        if idx < 0 or idx >= len(self._data):
            return None
        return self._data[idx]

    @property
    def current(self) -> Any:
        return self._data[-1] if self._data else None

    def __len__(self) -> int:
        return len(self._data)

    def __repr__(self) -> str:
        return f"Series(len={len(self._data)}, current={self.current})"


# ─── ta module ───────────────────────────────────────────────────────────────
class _TA:
    """Functions in the ta namespace."""

    @staticmethod
    def pivothigh(source: list[float], left: int, right: int) -> float | None:
        """Detects pivot high. source is the full history, returns value or None."""
        if len(source) < left + right + 1:
            return None
        pivot_idx = len(source) - 1 - right
        if pivot_idx < left:
            return None
        val = source[pivot_idx]
        for i in range(pivot_idx - left, pivot_idx):
            if source[i] > val:
                return None
        for i in range(pivot_idx + 1, pivot_idx + right + 1):
            if i >= len(source):
                return None
            if source[i] > val:
                return None
        return val

    @staticmethod
    def pivotlow(source: list[float], left: int, right: int) -> float | None:
        """Detects pivot low."""
        if len(source) < left + right + 1:
            return None
        pivot_idx = len(source) - 1 - right
        if pivot_idx < left:
            return None
        val = source[pivot_idx]
        for i in range(pivot_idx - left, pivot_idx):
            if source[i] < val:
                return None
        for i in range(pivot_idx + 1, pivot_idx + right + 1):
            if i >= len(source):
                return None
            if source[i] < val:
                return None
        return val

    @staticmethod
    def sma(source: list[float], length: int) -> float | None:
        """Simple moving average."""
        if len(source) < length:
            return None
        window = source[-length:]
        valid = [x for x in window if x is not None and not (isinstance(x, float) and _math.isnan(x))]
        if not valid:
            return None
        return sum(valid) / len(valid)


ta = _TA()


# ─── color module ────────────────────────────────────────────────────────────
class _Color:
    """Emulates Pine color functions."""

    # Base colors as strings
    white = "#FFFFFF"
    black = "#000000"
    red = "#FF0000"
    green = "#00FF00"
    blue = "#0000FF"
    yellow = "#FFFF00"
    purple = "#800080"
    orange = "#FFA500"
    gray = "#808080"
    teal = "#008080"
    aqua = "#00FFFF"
    lime = "#00FF00"
    maroon = "#800000"
    navy = "#000080"
    olive = "#808000"
    silver = "#C0C0C0"
    fuchsia = "#FF00FF"

    @staticmethod
    def new(base: str, transparency: int = 0) -> str:
        """Returns a color with transparency (0-100)."""
        alpha = int(255 * (100 - transparency) / 100)
        if isinstance(base, str) and base.startswith("#"):
            # Strip existing alpha channel (keep only #RRGGBB)
            rgb = base[:7]
            return f"{rgb}{alpha:02X}"
        return f"{base}{alpha:02X}"


color = _Color()


# ─── line/box/label stubs ───────────────────────────────────────────────────
class _LineModule:
    style_solid = "solid"
    style_dashed = "dashed"
    style_dotted = "dotted"


class _BoxModule:
    pass


class _LabelModule:
    style_label_up = "label_up"
    style_label_down = "label_down"
    style_none = "none"


line_mod = _LineModule()
box_mod = _BoxModule()
label_mod = _LabelModule()

# Aliases so generated code can do:
#   from runtime import line as line_mod, box as box_mod, ...
line = line_mod
box = box_mod
label = label_mod


# ─── array module ────────────────────────────────────────────────────────────
class _ArrayModule:
    pass


array_mod = _ArrayModule()
array = array_mod


# ─── str module ──────────────────────────────────────────────────────────────
class _StrModule:
    @staticmethod
    def tostring(val: Any, fmt: str = "") -> str:
        if val is None:
            return "NaN"
        if fmt:
            return f"{val:{fmt}}"
        return str(val)


str_mod = _StrModule()
str_ = str_mod


class _FormatModule:
    mintick = "mintick"


format_mod = _FormatModule()
format_ = format_mod


def str_tostring(value: Any, fmt: str | None = None) -> str | None:
    """Pine str.tostring(value, format) — converts value to string."""
    value = _unwrap(value)
    if _na_check(value):
        return None
    if isinstance(value, float):
        return f"{value:.5f}".rstrip("0").rstrip(".")
    return str(value)


# ─── barstate ────────────────────────────────────────────────────────────────
class _Barstate:
    """Emulates Pine barstate.
    In backtest, isconfirmed=True for most bars (backtesting uses closed bars).
    """
    isconfirmed: bool = True
    islast: bool = False
    isrealtime: bool = False
    isnew: bool = True


barstate = _Barstate()


# ─── Series helpers for bar_index and time ────────────────────────────────────
bar_index_series: list[int] = []
time_series: list[int] = []


# ─── math module (Pine) ─────────────────────────────────────────────────────
class _PineMath:
    @staticmethod
    def max(a: Any, b: Any) -> Any:
        a, b = _unwrap(a), _unwrap(b)
        if _na_check(a):
            return b
        if _na_check(b):
            return a
        # Allow comparison of homogeneous types (int, float, str for ISO timestamps)
        try:
            return max(a, b)
        except TypeError:
            return None

    @staticmethod
    def min(a: Any, b: Any) -> Any:
        a, b = _unwrap(a), _unwrap(b)
        if _na_check(a):
            return b
        if _na_check(b):
            return a
        try:
            return min(a, b)
        except TypeError:
            return None

    @staticmethod
    def abs(a: Any) -> Any:
        if a is None:
            return None
        return abs(a)

    @staticmethod
    def round(a: Any) -> Any:
        if a is None:
            return None
        return round(a)

    @staticmethod
    def floor(a: Any) -> Any:
        if a is None:
            return None
        return _math.floor(a)

    @staticmethod
    def ceil(a: Any) -> Any:
        if a is None:
            return None
        return _math.ceil(a)

    pi = _math.pi
    e = _math.e


math_ = _PineMath()


# ─── strategy module ────────────────────────────────────────────────────────
class _StrategyCommission:
    """commission_type constants for strategy()."""
    percent = "percent"
    cash_per_contract = "cash_per_contract"
    cash_per_order = "cash_per_order"


@dataclass
class StrategyTrade:
    """Completed trade from the strategy simulator."""
    id: str
    direction: int          # 1=long, -1=short
    qty: float
    entry_price: float
    entry_bar: int
    entry_time: Any
    exit_price: float = 0.0
    exit_bar: int = 0
    exit_time: Any = None
    pnl: float = 0.0
    exit_reason: str = ""
    sl_price: float = 0.0
    original_sl: float = 0.0
    mae: float = 0.0        # max adverse excursion (currency)
    mfe: float = 0.0        # max favorable excursion (currency)


class _Strategy:
    """Namespace strategy.* — full position simulator.

    When ``live=False`` (default) operates in visual mode (no-op),
    to maintain compatibility with the transpiled indicator.
    When ``live=True`` tracks positions, stops and generates trades.
    """
    long: int = 1
    short: int = -1
    percent_of_equity: str = "percent_of_equity"
    fixed: str = "fixed"
    cash: str = "cash"
    commission = _StrategyCommission()

    def __init__(self, initial_capital: float = 10_000, *,
                 live: bool = False, point_value: float = 1.0) -> None:
        self._initial_capital = initial_capital
        self._live = live
        self._point_value = point_value

        # Position state (only active if live=True)
        self._positions: dict[str, dict[str, Any]] = {}
        self._pending_entries: dict[str, dict[str, Any]] = {}
        self._stops: dict[str, float] = {}      # entry_id → stop price
        self._global_stop: float | None = None   # stop sin from_entry
        self.closed_trades: list[StrategyTrade] = []
        self._equity = initial_capital
        self._equity_curve: list[float] = [initial_capital]

        # Current bar data (set by _process_bar)
        self._bar_idx: int = -1
        self._bar_time: Any = None

    @property
    def position_size(self) -> float:
        if not self._live:
            return 0
        total = 0.0
        for pos in self._positions.values():
            total += pos["qty"] * pos["direction"]
        return total

    @property
    def equity(self) -> float:
        if not self._live:
            return self._initial_capital
        return self._equity

    def entry(self, id: str, direction: int, qty: float = 1, **kwargs: Any) -> None:
        if not self._live:
            return
        limit = _unwrap(kwargs.get("limit"))
        self._pending_entries[id] = {
            "id": id, "direction": direction, "qty": _unwrap(qty),
            "limit": limit,
        }

    def exit(self, id: str, **kwargs: Any) -> None:
        if not self._live:
            return
        from_entry: str | None = kwargs.get("from_entry")
        stop: float | None = _unwrap(kwargs.get("stop"))
        if stop is not None:
            if from_entry:
                self._stops[from_entry] = stop
            else:
                self._global_stop = stop

    # ── Bar-by-bar processing (called by PineEngine) ──

    def _process_bar(self, bar_idx: int, time_: Any,
                     o: float, h: float, l: float, c: float) -> None:
        """Executes pending orders and checks stops. Call BEFORE pine_main."""
        self._bar_idx = bar_idx
        self._bar_time = time_

        # 1. Fill pending entries from previous bar
        still_pending: dict[str, dict[str, Any]] = {}
        for eid, pe in self._pending_entries.items():
            if pe["limit"] is None:
                # Market order → fill at this bar's open
                self._fill_entry(pe, o)
            else:
                # Limit order → check if price touched the level
                if pe["direction"] == self.long and l <= pe["limit"]:
                    self._fill_entry(pe, pe["limit"])
                elif pe["direction"] == self.short and h >= pe["limit"]:
                    self._fill_entry(pe, pe["limit"])
                else:
                    still_pending[eid] = pe
        self._pending_entries = still_pending

        # 2. Update MAE/MFE and check stops on open positions
        to_close: list[tuple[str, float]] = []
        for pos_id, pos in self._positions.items():
            entry = pos["entry_price"]
            qty = pos["qty"]
            d = pos["direction"]
            pv = self._point_value
            if d == self.long:
                adverse   = (l - entry) * qty * pv
                favorable = (h - entry) * qty * pv
            else:
                adverse   = (entry - h) * qty * pv
                favorable = (entry - l) * qty * pv
            if adverse < pos["mae"]:
                pos["mae"] = adverse
            if favorable > pos["mfe"]:
                pos["mfe"] = favorable

            stop = self._stops.get(pos_id, self._global_stop)
            if stop is None:
                continue
            if pos["direction"] == self.long and l <= stop:
                to_close.append((pos_id, stop))
            elif pos["direction"] == self.short and h >= stop:
                to_close.append((pos_id, stop))

        for pos_id, exit_price in to_close:
            self._close_position(pos_id, exit_price, "SL hit")

        self._equity_curve.append(self._equity)

    def _fill_entry(self, pe: dict[str, Any], fill_price: float) -> None:
        """Opens a new position."""
        # If there's an opposite position with the same ID, close it first
        if pe["id"] in self._positions:
            old = self._positions[pe["id"]]
            if old["direction"] != pe["direction"]:
                self._close_position(pe["id"], fill_price, "Reversed")

        self._positions[pe["id"]] = {
            "direction": pe["direction"],
            "qty": pe["qty"],
            "entry_price": fill_price,
            "entry_bar": self._bar_idx,
            "entry_time": self._bar_time,
            "original_sl": self._stops.get(pe["id"], self._global_stop or 0.0),
            "mae": 0.0,
            "mfe": 0.0,
        }

    def _close_position(self, pos_id: str, exit_price: float, reason: str) -> None:
        """Closes a position and records the trade."""
        pos = self._positions.pop(pos_id, None)
        if pos is None:
            return
        pnl = ((exit_price - pos["entry_price"]) * pos["direction"]
               * pos["qty"] * self._point_value)
        self._equity += pnl
        self.closed_trades.append(StrategyTrade(
            id=pos_id,
            direction=pos["direction"],
            qty=pos["qty"],
            entry_price=pos["entry_price"],
            entry_bar=pos["entry_bar"],
            entry_time=pos["entry_time"],
            exit_price=exit_price,
            exit_bar=self._bar_idx,
            exit_time=self._bar_time,
            pnl=pnl,
            exit_reason=reason,
            sl_price=self._stops.get(pos_id, self._global_stop or 0.0),
            original_sl=pos.get("original_sl", 0.0),
            mae=pos.get("mae", 0.0),
            mfe=pos.get("mfe", 0.0),
        ))
        self._stops.pop(pos_id, None)

    def _close_remaining(self, close_price: float, time_: Any) -> None:
        """Closes all open positions at the end of backtest."""
        for pos_id in list(self._positions.keys()):
            self._bar_time = time_
            self._close_position(pos_id, close_price, "End of data")


strategy = _Strategy()


# ─── timeframe module ───────────────────────────────────────────────────────
class _Timeframe:
    """Emulates timeframe.* from Pine."""
    period: str = ""


# ─── Drawing Artifacts ───────────────────────────────────────────────────────
@dataclass
class BoxArtifact:
    id: int
    left: Any
    top: float
    right: Any
    bottom: float
    border_color: str = ""
    bgcolor: str = ""
    border_width: int = 1
    xloc: str = "bar_index"


@dataclass
class LineArtifact:
    id: int
    x1: Any
    y1: float
    x2: Any
    y2: float
    color: str = ""
    style: str = "solid"
    width: int = 1
    xloc: str = "bar_index"


@dataclass
class LabelArtifact:
    id: int
    x: Any
    y: float
    text: str = ""
    color: str = ""
    textcolor: str = ""
    size: str = "normal"
    style: str = "label_down"
    xloc: str = "bar_index"


# ─── PineRuntime ─────────────────────────────────────────────────────────────
class PineRuntime:
    """Main runtime — fed with OHLCV data bar by bar."""

    def __init__(self, inputs: dict[str, Any] | None = None) -> None:
        # OHLCV history
        self.open_data: list[float] = []
        self.high_data: list[float] = []
        self.low_data: list[float] = []
        self.close_data: list[float] = []
        self.volume_data: list[float] = []
        self.time_data: list[int] = []
        self.bar_index_data: list[int] = []

        # Current bar index
        self._bar_index: int = -1

        # Total bars in dataset (set by PineEngine before first bar)
        self._total_bars: int = 0

        # Persistent state (for `var` variables)
        self.state: dict[str, Any] = {}

        # Inputs
        self._inputs = inputs or {}

        # Drawing artifacts
        self.boxes: list[BoxArtifact] = []
        self.lines: list[LineArtifact] = []
        self.labels: list[LabelArtifact] = []
        self._next_id: int = 1

        # Plots
        self.plots: dict[str, list[Any]] = {}
        self.plot_meta: dict[str, dict[str, Any]] = {}

        # Strategy stub
        self.strategy = _Strategy()

        # Timeframe stub
        self.timeframe = _Timeframe()

        # Counters for stateful functions (ta.change, etc.)
        self._ta_change_counter: int = 0

        # Size/shape/location stubs
        self.size = type("Size", (), {"tiny": "tiny", "small": "small", "normal": "normal", "large": "large"})()
        self.shape = type("Shape", (), {
            "triangleup": "triangleup",
            "triangledown": "triangledown",
            "circle": "circle",
            "cross": "cross",
            "diamond": "diamond",
            "labelup": "labelup",
            "labeldown": "labeldown",
            "arrowup": "arrowup",
            "arrowdown": "arrowdown",
            "square": "square",
            "flag": "flag",
            "xcross": "xcross",
        })()
        self.location = type("Location", (), {"belowbar": "belowbar", "abovebar": "abovebar", "absolute": "absolute"})()
        self.xloc = type("Xloc", (), {"bar_index": "bar_index", "bar_time": "bar_time"})()

    # ─── Feed data ───────────────────────────────────────────────────────
    def feed_bar(self, open_: float, high: float, low: float, close: float,
                 volume: float = 0, time_: int = 0) -> None:
        self.open_data.append(open_)
        self.high_data.append(high)
        self.low_data.append(low)
        self.close_data.append(close)
        self.volume_data.append(volume)
        self.time_data.append(time_)
        self._bar_index += 1
        self.bar_index_data.append(self._bar_index)
        # Reset per-bar stateful counters
        self._ta_change_counter = 0

    # ─── Propiedades accesibles como series ──────────────────────────────
    @property
    def open(self) -> list[float]:
        return self.open_data

    @property
    def high(self) -> list[float]:
        return self.high_data

    @property
    def low(self) -> list[float]:
        return self.low_data

    @property
    def close(self) -> list[float]:
        return self.close_data

    @property
    def volume(self) -> list[float]:
        return self.volume_data

    @property
    def time(self) -> list[int]:
        return self.time_data

    @property
    def bar_index(self) -> list[int]:
        return self.bar_index_data

    @property
    def last_bar_index(self) -> int:
        """Pine's last_bar_index — index of the last bar in the dataset."""
        return self._total_bars - 1 if self._total_bars > 0 else 0

    # ─── series_get — emula series[n] ────────────────────────────────────
    def series_get(self, series: Any, n: int) -> Any:
        """Emulates series[n] — accesses n bars back."""
        if isinstance(series, list):
            idx = len(series) - 1 - n
            if 0 <= idx < len(series):
                return series[idx]
            return None
        if isinstance(series, (int, float)):
            # Scalar — returns it as-is if n == 0
            return series if n == 0 else None
        return None

    # ─── Input functions ─────────────────────────────────────────────────
    def _input_key(self, title: str, group: str = "") -> str:
        """Unique key for inputs: group::title avoids collisions between engines."""
        return f"{group}::{title}" if group else title

    def input_bool(self, default: bool, title: str = "", **kwargs: Any) -> bool:
        key = self._input_key(title, kwargs.get("group", ""))
        return self._inputs.get(key, default)

    def input_int(self, default: int, title: str = "", **kwargs: Any) -> int:
        key = self._input_key(title, kwargs.get("group", ""))
        return self._inputs.get(key, default)

    def input_float(self, default: float, title: str = "", **kwargs: Any) -> float:
        key = self._input_key(title, kwargs.get("group", ""))
        return self._inputs.get(key, default)

    def input_string(self, default: str, title: str = "", **kwargs: Any) -> str:
        key = self._input_key(title, kwargs.get("group", ""))
        return self._inputs.get(key, default)

    def input_color(self, default: Any = None, title: str = "", **kwargs: Any) -> Any:
        key = self._input_key(title, kwargs.get("group", ""))
        return self._inputs.get(key, default)

    def input_source(self, default: Any = None, title: str = "", **kwargs: Any) -> Any:
        key = self._input_key(title, kwargs.get("group", ""))
        return self._inputs.get(key, default or self.close)

    def input_session(self, default: str = "", title: str = "", **kwargs: Any) -> str:
        key = self._input_key(title, kwargs.get("group", ""))
        return self._inputs.get(key, default)

    # ─── ta.change — stateful per call-site ──────────────────────────────
    def ta_atr(self, length: int) -> float | None:
        """ta.atr(length) — Average True Range (Wilder's smoothing)."""
        h = self.high
        l = self.low
        c = self.close
        if len(h) < 2:
            return None
        # Calculate TR series
        key = "_ta_atr_series"
        tr_series: list[float] = self.state.get(key, [])
        cur_h = _unwrap(h[-1])
        cur_l = _unwrap(l[-1])
        prev_c = _unwrap(c[-2]) if len(c) >= 2 else cur_l
        if _na_check(cur_h) or _na_check(cur_l) or _na_check(prev_c):
            tr_series.append(0.0)
        else:
            tr_val = max(cur_h - cur_l, abs(cur_h - prev_c), abs(cur_l - prev_c))
            tr_series.append(tr_val)
        self.state[key] = tr_series
        if len(tr_series) < length:
            return None
        # Wilder's RMA: first time SMA, then exponential
        atr_key = "_ta_atr_val"
        prev_atr = self.state.get(atr_key)
        if prev_atr is None:
            atr_val = sum(tr_series[-length:]) / length
        else:
            atr_val = (prev_atr * (length - 1) + tr_series[-1]) / length
        self.state[atr_key] = atr_val
        return atr_val

    def ta_change(self, value: Any) -> Any:
        """ta.change(source) — returns source - source[1].

        For numeric values returns the difference.
        For non-numeric values (e.g. timestamps) returns 1 if changed, 0 if not.
        """
        value = _unwrap(value)
        key = f"_ta_change_{self._ta_change_counter}"
        self._ta_change_counter += 1
        prev = self.state.get(key)
        self.state[key] = value
        if _na_check(prev) or _na_check(value):
            return None
        if isinstance(value, (int, float)) and isinstance(prev, (int, float)):
            return value - prev
        # For strings/other types: returns 1 if changed, 0 if not
        return 0 if value == prev else 1

    # ─── time() as function (session check) ─────────────────────────────
    def time_func(self, timeframe: str = "", session: str = "", timezone: str = "") -> Any:
        """Pine time(tf, session, tz) — returns the bar time (stub: always 'in session')."""
        # Stub: returns the current bar's timestamp.
        # 0 args → equivalent to rt.time (shouldn't reach here, but just in case)
        if self.time_data:
            return self.time_data[-1]
        return 0

    # ─── Box operations ──────────────────────────────────────────────────
    def box_new(self, left: Any, top: float, right: Any, bottom: float, **kwargs: Any) -> int:
        bid = self._next_id
        self._next_id += 1
        self.boxes.append(BoxArtifact(
            id=bid, left=_unwrap(left), top=_unwrap(top), right=_unwrap(right), bottom=_unwrap(bottom),
            border_color=_unwrap(kwargs.get("border_color", "")),
            bgcolor=_unwrap(kwargs.get("bgcolor", "")),
            border_width=_unwrap(kwargs.get("border_width", 1)),
            xloc=_unwrap(kwargs.get("xloc", "bar_index")),
        ))
        return bid

    def box_set_right(self, bid: int | None, right: Any) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.right = _unwrap(right)
                return

    def box_set_top(self, bid: int | None, top: float) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.top = _unwrap(top)
                return

    def box_set_bottom(self, bid: int | None, bottom: float) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.bottom = _unwrap(bottom)
                return

    def box_set_bgcolor(self, bid: int | None, bgcolor: str) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.bgcolor = _unwrap(bgcolor)
                return

    def box_set_border_color(self, bid: int | None, border_color: str) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.border_color = _unwrap(border_color)
                return

    def box_delete(self, bid: int | None) -> None:
        if bid is None:
            return
        self.boxes = [b for b in self.boxes if b.id != bid]

    # ─── Line operations ─────────────────────────────────────────────────
    def line_new(self, x1: Any, y1: float, x2: Any, y2: float, **kwargs: Any) -> int:
        lid = self._next_id
        self._next_id += 1
        self.lines.append(LineArtifact(
            id=lid, x1=_unwrap(x1), y1=_unwrap(y1), x2=_unwrap(x2), y2=_unwrap(y2),
            color=_unwrap(kwargs.get("color", "")),
            style=_unwrap(kwargs.get("style", "solid")),
            width=_unwrap(kwargs.get("width", 1)),
            xloc=_unwrap(kwargs.get("xloc", "bar_index")),
        ))
        return lid

    def line_set_xy1(self, lid: int | None, x: Any, y: float) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.x1 = _unwrap(x)
                ln.y1 = _unwrap(y)
                return

    def line_set_xy2(self, lid: int | None, x: Any, y: float) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.x2 = _unwrap(x)
                ln.y2 = _unwrap(y)
                return

    def line_set_x2(self, lid: int | None, x2: Any) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.x2 = _unwrap(x2)
                return

    def line_set_color(self, lid: int | None, col: str) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.color = _unwrap(col)
                return

    def line_set_style(self, lid: int | None, style: str) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.style = _unwrap(style)
                return

    def line_set_y1(self, lid: int | None, y: float) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.y1 = _unwrap(y)
                return

    def line_set_y2(self, lid: int | None, y: float) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.y2 = _unwrap(y)
                return

    def line_delete(self, lid: int | None) -> None:
        if lid is None:
            return
        self.lines = [ln for ln in self.lines if ln.id != lid]

    # ─── Label operations ────────────────────────────────────────────────
    def label_new(self, x: Any, y: float, text: str = "", **kwargs: Any) -> int:
        lid = self._next_id
        self._next_id += 1
        self.labels.append(LabelArtifact(
            id=lid, x=_unwrap(x), y=_unwrap(y), text=_unwrap(text),
            color=_unwrap(kwargs.get("color", "")),
            textcolor=_unwrap(kwargs.get("textcolor", "")),
            size=_unwrap(kwargs.get("size", "normal")),
            style=_unwrap(kwargs.get("style", "label_down")),
            xloc=_unwrap(kwargs.get("xloc", "bar_index")),
        ))
        return lid

    def label_delete(self, lid: int | None) -> None:
        if lid is None:
            return
        self.labels = [lb for lb in self.labels if lb.id != lid]

    # ─── Array operations ────────────────────────────────────────────────
    def array_new(self, *args: Any) -> list:
        return []

    def array_push(self, arr: list | None, val: Any) -> None:
        if arr is not None:
            arr.append(val)

    def array_get(self, arr: list | None, idx: int) -> Any:
        if arr is None or idx < 0 or idx >= len(arr):
            return None
        return arr[idx]

    def array_remove(self, arr: list | None, idx: int) -> Any:
        if arr is None or idx < 0 or idx >= len(arr):
            return None
        return arr.pop(idx)

    def array_size(self, arr: list | None) -> int:
        return len(arr) if arr is not None else 0

    def array_from(self, *args: Any) -> list:
        return list(args)

    def array_set(self, arr: list | None, idx: int, val: Any) -> None:
        if arr is not None and 0 <= idx < len(arr):
            arr[idx] = val

    def array_last(self, arr: list | None) -> Any:
        if arr and len(arr) > 0:
            return arr[-1]
        return None

    # ─── Plot operations ─────────────────────────────────────────────────
    def plot(self, value: Any, title: str = "", **kwargs: Any) -> None:
        if title not in self.plots:
            self.plots[title] = []
            self.plot_meta[title] = {
                "color": _unwrap(kwargs.get("color", "")),
                "linewidth": _unwrap(kwargs.get("linewidth", 1)),
            }
        self.plots[title].append(value)

    def plotshape(self, series: Any, title: str = "plotshape", **kwargs: Any) -> None:
        pass  # plotshape does not generate line series

    def hline(self, price: float, **kwargs: Any) -> None:
        pass  # No-op en runtime

    def bgcolor(self, color_: Any, **kwargs: Any) -> None:
        pass  # No-op en runtime
