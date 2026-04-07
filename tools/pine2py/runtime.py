"""Runtime — entorno de ejecución que emula las funciones built-in de Pine Script.

Proporciona Series, ta.*, barstate, y funciones de dibujo (box/line/label)
que recolectan artefactos en lugar de renderizar.
"""

from __future__ import annotations

import math as _math
from dataclasses import dataclass, field
from typing import Any


# ─── Sentinel / na ───────────────────────────────────────────────────────────
_NA = float("nan")


def na(x: Any = None) -> Any:
    """Pine na() — si se llama con argumento, chequea si es na; sin args retorna el valor sentinel."""
    if x is None:
        return None
    if isinstance(x, float) and _math.isnan(x):
        return True
    return x is None


def nz(x: Any, replacement: Any = 0) -> Any:
    """Pine nz() — retorna replacement si x es na/None."""
    if x is None:
        return replacement
    if isinstance(x, float) and _math.isnan(x):
        return replacement
    return x


# ─── Series ──────────────────────────────────────────────────────────────────
class Series:
    """Emula una serie de Pine Script con acceso histórico via [n]."""

    def __init__(self, initial: Any = None) -> None:
        self._data: list[Any] = []
        if initial is not None:
            self._data.append(initial)

    def push(self, value: Any) -> None:
        self._data.append(value)

    def __getitem__(self, n: int) -> Any:
        """series[n] = valor de n barras atrás."""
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
    """Funciones del namespace ta."""

    @staticmethod
    def pivothigh(source: list[float], left: int, right: int) -> float | None:
        """Detecta pivot high. source es la historia completa, retorna valor o None."""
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
        """Detecta pivot low."""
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
        """Media móvil simple."""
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
    """Emula funciones de color de Pine."""

    # Colores base como strings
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
        """Retorna un color con transparencia (0-100)."""
        alpha = int(255 * (100 - transparency) / 100)
        if isinstance(base, str) and base.startswith("#"):
            return f"{base}{alpha:02X}"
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


# ─── array module ────────────────────────────────────────────────────────────
class _ArrayModule:
    pass


array_mod = _ArrayModule()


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


class _FormatModule:
    mintick = "mintick"


format_mod = _FormatModule()


# ─── barstate ────────────────────────────────────────────────────────────────
class _Barstate:
    """Emula barstate de Pine.
    En backtest, isconfirmed=True en la mayoría de barras (backtesting usa barras cerradas).
    """
    isconfirmed: bool = True
    islast: bool = False
    isrealtime: bool = False
    isnew: bool = True


barstate = _Barstate()


# ─── Series helpers para bar_index y time ────────────────────────────────────
bar_index_series: list[int] = []
time_series: list[int] = []


# ─── math module (Pine) ─────────────────────────────────────────────────────
class _PineMath:
    @staticmethod
    def max(a: Any, b: Any) -> Any:
        if a is None:
            return b
        if b is None:
            return a
        return max(a, b)

    @staticmethod
    def min(a: Any, b: Any) -> Any:
        if a is None:
            return b
        if b is None:
            return a
        return min(a, b)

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
    """Runtime principal — alimentado con datos OHLCV barra a barra."""

    def __init__(self, inputs: dict[str, Any] | None = None) -> None:
        # OHLCV history
        self.open_data: list[float] = []
        self.high_data: list[float] = []
        self.low_data: list[float] = []
        self.close_data: list[float] = []
        self.volume_data: list[float] = []
        self.time_data: list[int] = []

        # Current bar index
        self._bar_index: int = -1

        # State persistente (para variables `var`)
        self.state: dict[str, Any] = {}

        # Inputs
        self._inputs = inputs or {}

        # Artefactos de dibujo
        self.boxes: list[BoxArtifact] = []
        self.lines: list[LineArtifact] = []
        self.labels: list[LabelArtifact] = []
        self._next_id: int = 1

        # Plots
        self.plots: dict[str, list[Any]] = {}

        # Size/shape/location stubs
        self.size = type("Size", (), {"tiny": "tiny", "small": "small", "normal": "normal", "large": "large"})()
        self.shape = type("Shape", (), {
            "triangleup": "triangleup",
            "triangledown": "triangledown",
            "circle": "circle",
            "cross": "cross",
            "diamond": "diamond",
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
    def bar_index(self) -> int:
        return self._bar_index

    # ─── series_get — emula series[n] ────────────────────────────────────
    def series_get(self, series: Any, n: int) -> Any:
        """Emula series[n] — accede a n barras atrás."""
        if isinstance(series, list):
            idx = len(series) - 1 - n
            if 0 <= idx < len(series):
                return series[idx]
            return None
        if isinstance(series, (int, float)):
            # Scalar — lo retorna tal cual si n == 0
            return series if n == 0 else None
        return None

    # ─── Input functions ─────────────────────────────────────────────────
    def input_bool(self, default: bool, title: str = "", **kwargs: Any) -> bool:
        return self._inputs.get(title, default)

    def input_int(self, default: int, title: str = "", **kwargs: Any) -> int:
        return self._inputs.get(title, default)

    def input_float(self, default: float, title: str = "", **kwargs: Any) -> float:
        return self._inputs.get(title, default)

    def input_string(self, default: str, title: str = "", **kwargs: Any) -> str:
        return self._inputs.get(title, default)

    def input_source(self, default: Any = None, title: str = "", **kwargs: Any) -> Any:
        return self._inputs.get(title, default or self.close)

    # ─── Box operations ──────────────────────────────────────────────────
    def box_new(self, left: Any, top: float, right: Any, bottom: float, **kwargs: Any) -> int:
        bid = self._next_id
        self._next_id += 1
        self.boxes.append(BoxArtifact(
            id=bid, left=left, top=top, right=right, bottom=bottom,
            border_color=kwargs.get("border_color", ""),
            bgcolor=kwargs.get("bgcolor", ""),
            border_width=kwargs.get("border_width", 1),
            xloc=kwargs.get("xloc", "bar_index"),
        ))
        return bid

    def box_set_right(self, bid: int | None, right: Any) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.right = right
                return

    def box_set_top(self, bid: int | None, top: float) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.top = top
                return

    def box_set_bottom(self, bid: int | None, bottom: float) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.bottom = bottom
                return

    def box_set_bgcolor(self, bid: int | None, bgcolor: str) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.bgcolor = bgcolor
                return

    def box_set_border_color(self, bid: int | None, border_color: str) -> None:
        if bid is None:
            return
        for b in self.boxes:
            if b.id == bid:
                b.border_color = border_color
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
            id=lid, x1=x1, y1=y1, x2=x2, y2=y2,
            color=kwargs.get("color", ""),
            style=kwargs.get("style", "solid"),
            width=kwargs.get("width", 1),
            xloc=kwargs.get("xloc", "bar_index"),
        ))
        return lid

    def line_set_xy1(self, lid: int | None, x: Any, y: float) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.x1 = x
                ln.y1 = y
                return

    def line_set_xy2(self, lid: int | None, x: Any, y: float) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.x2 = x
                ln.y2 = y
                return

    def line_set_x2(self, lid: int | None, x2: Any) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.x2 = x2
                return

    def line_set_color(self, lid: int | None, col: str) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.color = col
                return

    def line_set_style(self, lid: int | None, style: str) -> None:
        if lid is None:
            return
        for ln in self.lines:
            if ln.id == lid:
                ln.style = style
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
            id=lid, x=x, y=y, text=text,
            color=kwargs.get("color", ""),
            textcolor=kwargs.get("textcolor", ""),
            size=kwargs.get("size", "normal"),
            style=kwargs.get("style", "label_down"),
            xloc=kwargs.get("xloc", "bar_index"),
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

    # ─── Plot operations ─────────────────────────────────────────────────
    def plot(self, value: Any, title: str = "", **kwargs: Any) -> None:
        if title not in self.plots:
            self.plots[title] = []
        self.plots[title].append(value)

    def plotshape(self, series: Any, **kwargs: Any) -> None:
        title = kwargs.get("title", "plotshape")
        if title not in self.plots:
            self.plots[title] = []
        self.plots[title].append(series)

    def hline(self, price: float, **kwargs: Any) -> None:
        pass  # No-op en runtime

    def bgcolor(self, color_: Any, **kwargs: Any) -> None:
        pass  # No-op en runtime
