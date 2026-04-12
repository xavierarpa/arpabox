"""PineEngine — runs a Pine→Python indicator on OHLCV data.

Dynamically loads the generated .py, reads settings, feeds candles
bar-by-bar and collects artifacts (boxes, lines, labels).

Usage:
    engine = PineEngine("Scripts/pines/py/ArpaBox_Indicator.py")
    result = engine.run(candles)
    # result.boxes, result.lines, result.labels, result.plots
"""

from __future__ import annotations

import importlib.util
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .runtime import PineRuntime, BoxArtifact, LineArtifact, LabelArtifact, StrategyTrade


@dataclass
class PineResult:
    """Result of running the indicator/strategy on a set of candles."""
    boxes: list[BoxArtifact] = field(default_factory=list)
    lines: list[LineArtifact] = field(default_factory=list)
    labels: list[LabelArtifact] = field(default_factory=list)
    plots: dict[str, list[Any]] = field(default_factory=dict)
    plot_meta: dict[str, dict[str, Any]] = field(default_factory=dict)
    bar_count: int = 0
    indicator_name: str = ""
    trades: list[StrategyTrade] = field(default_factory=list)
    equity_curve: list[float] = field(default_factory=list)
    # Strategy state after the last bar (for live agent)
    strategy_state: dict[str, Any] = field(default_factory=dict)
    pending_entries: dict[str, dict[str, Any]] = field(default_factory=dict)
    open_positions: dict[str, dict[str, Any]] = field(default_factory=dict)
    stops: dict[str, float] = field(default_factory=dict)
    position_size: float = 0.0


class PineEngine:
    """Standalone indicator engine — loads a generated .py and runs it."""

    def __init__(
        self,
        py_path: str | Path,
        overrides: dict[str, Any] | None = None,
        *,
        strategy_mode: bool = False,
        initial_capital: float = 10_000,
        point_value: float = 1.0,
    ) -> None:
        self.py_path = Path(py_path).resolve()
        if not self.py_path.exists():
            raise FileNotFoundError(f"Indicator not found: {self.py_path}")

        self._strategy_mode = strategy_mode
        self._initial_capital = initial_capital
        self._point_value = point_value

        # Load Python module dynamically
        self._pine_main, self.settings = self._load_module()

        # Build dict of inputs from settings (group::title → value)
        self._inputs: dict[str, Any] = {}
        for inp in self.settings.get("inputs", []):
            self._inputs[inp["key"]] = inp["value"]

        # Apply user overrides
        if overrides:
            self._inputs.update(overrides)

    def _load_module(self) -> tuple[Any, dict[str, Any]]:
        """Loads the generated .py and returns (pine_main, settings)."""
        # Prevent Python from generating __pycache__ for generated indicators
        prev = sys.dont_write_bytecode
        sys.dont_write_bytecode = True

        module_name = f"_pine_indicator_{self.py_path.stem}"
        spec = importlib.util.spec_from_file_location(module_name, self.py_path)
        if spec is None or spec.loader is None:
            raise ImportError(f"Could not load: {self.py_path}")

        module = importlib.util.module_from_spec(spec)
        sys.modules[module_name] = module
        spec.loader.exec_module(module)  # type: ignore[union-attr]

        sys.dont_write_bytecode = prev

        if not hasattr(module, "pine_main"):
            raise AttributeError(f"Module does not have 'pine_main': {self.py_path}")

        settings = getattr(module, "PINE_SETTINGS", {})
        return module.pine_main, settings

    def run(self, candles: list[dict[str, Any]]) -> PineResult:
        """Runs the indicator/strategy bar-by-bar on the candles.

        Each candle must have: {o, h, l, c, v?, t?} or {open, high, low, close, volume?, time?}

        If ``strategy_mode=True``, the runtime tracks real positions and generates trades.
        """
        from .runtime import _Strategy

        # Build inputs with style overrides injected into state
        rt = PineRuntime(inputs=self._inputs)

        # If strategy_mode, replace the strategy stub with an active one
        if self._strategy_mode:
            rt.strategy = _Strategy(
                initial_capital=self._initial_capital,
                live=True,
                point_value=self._point_value,
            )

        # Pre-inject style values into rt.state if user modified them
        for style in self.settings.get("styles", []):
            key = style["key"]
            if key in (self._inputs or {}):
                rt.state[key] = self._inputs[key]

        # Set total bar count so last_bar_index works
        rt._total_bars = len(candles)

        # Feed candles bar-by-bar
        for idx, candle in enumerate(candles):
            o = candle.get("o", candle.get("open", 0.0))
            h = candle.get("h", candle.get("high", 0.0))
            l = candle.get("l", candle.get("low", 0.0))
            c = candle.get("c", candle.get("close", 0.0))
            v = candle.get("v", candle.get("volume", 0.0))
            t = candle.get("t", candle.get("time", 0))

            # In strategy_mode, process pending orders BEFORE the logic
            if self._strategy_mode:
                rt.strategy._process_bar(idx, t, o, h, l, c)

            rt.feed_bar(o, h, l, c, v, t)
            self._pine_main(rt)

        # Capture strategy state BEFORE closing positions (for live agent)
        if self._strategy_mode:
            strat_state = dict(rt.state)
            strat_pending = dict(rt.strategy._pending_entries)
            strat_positions = {k: dict(v) for k, v in rt.strategy._positions.items()}
            strat_stops = dict(rt.strategy._stops)
            strat_pos_size = rt.strategy.position_size
        else:
            strat_state = {}
            strat_pending = {}
            strat_positions = {}
            strat_stops = {}
            strat_pos_size = 0.0

        # Close open positions at the end
        if self._strategy_mode and candles:
            last = candles[-1]
            last_c = last.get("c", last.get("close", 0.0))
            last_t = last.get("t", last.get("time", 0))
            rt.strategy._close_remaining(last_c, last_t)

        return PineResult(
            boxes=rt.boxes,
            lines=rt.lines,
            labels=rt.labels,
            plots=rt.plots,
            plot_meta=rt.plot_meta,
            bar_count=len(rt.bar_index_data),
            indicator_name=self.settings.get("indicator", self.py_path.stem),
            trades=rt.strategy.closed_trades if self._strategy_mode else [],
            equity_curve=rt.strategy._equity_curve if self._strategy_mode else [],
            strategy_state=strat_state,
            pending_entries=strat_pending,
            open_positions=strat_positions,
            stops=strat_stops,
            position_size=strat_pos_size,
        )
