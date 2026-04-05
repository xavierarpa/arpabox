"""Bar-by-bar backtest engine that runs the full ArpaBox strategy."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Sequence

try:
    from ..strategy.box_engine import BoxConfig, BoxEngine, BoxPhase, Candle
    from ..strategy.bubble_engine import BubbleBoxEngine, BubbleConfig
    from ..strategy.structure_engine import StructureBoxEngine, StructConfig
    from ..strategy.ma500 import calculate_ma500
    from ..strategy.trend import Trend, get_trend
    from ..strategy.signals import Signal, detect_signal_a, detect_signal_b
    from ..strategy.risk import calculate_lot_size
    from ..strategy.invalidation import check_invalidation
except ImportError:
    from strategy.box_engine import BoxConfig, BoxEngine, BoxPhase, Candle  # type: ignore
    from strategy.bubble_engine import BubbleBoxEngine, BubbleConfig  # type: ignore
    from strategy.structure_engine import StructureBoxEngine, StructConfig  # type: ignore
    from strategy.ma500 import calculate_ma500  # type: ignore
    from strategy.trend import Trend, get_trend  # type: ignore
    from strategy.signals import Signal, detect_signal_a, detect_signal_b  # type: ignore
    from strategy.risk import calculate_lot_size  # type: ignore
    from strategy.invalidation import check_invalidation  # type: ignore


@dataclass
class Trade:
    signal: Signal
    entry_price: float
    sl_price: float
    original_sl_price: float = 0.0
    lot: float = 0.0
    direction: Trend = Trend.UNDEFINED
    entry_bar: int = 0
    exit_bar: int | None = None
    exit_price: float | None = None
    pnl: float = 0.0
    exit_reason: str = ""


@dataclass
class BacktestResult:
    trades: list[Trade] = field(default_factory=list)
    equity_curve: list[float] = field(default_factory=list)
    initial_capital: float = 10_000.0


class BacktestEngine:
    """Walk candles bar-by-bar, detect signals, manage virtual trades."""

    def __init__(
        self,
        capital: float = 10_000.0,
        risk_pct: float = 0.01,
        point_value: float = 1.0,
        box_cfg: BoxConfig | None = None,
        ma_period: int = 500,
        max_trades_per_day: int = 3,
        engine_type: str = "box",
        struct_cfg: StructConfig | None = None,
        bubble_cfg: BubbleConfig | None = None,
    ):
        self.initial_capital = capital
        self.capital = capital
        self.risk_pct = risk_pct
        self.point_value = point_value
        self.box_cfg = box_cfg or BoxConfig()
        self.ma_period = ma_period
        self.max_daily = max_trades_per_day
        self.engine_type = engine_type
        self.struct_cfg = struct_cfg
        self.bubble_cfg = bubble_cfg

    def _create_engine(self):
        if self.engine_type == "structure":
            return StructureBoxEngine(self.struct_cfg)
        elif self.engine_type == "bubble":
            return BubbleBoxEngine(self.bubble_cfg)
        return BoxEngine(self.box_cfg)

    def run(self, candles: Sequence[Candle]) -> BacktestResult:
        result = BacktestResult(initial_capital=self.initial_capital)
        equity = self.initial_capital
        result.equity_curve.append(equity)

        if len(candles) < self.ma_period + 1:
            return result

        closes = [c.close for c in candles]
        highs = [c.high for c in candles]
        lows = [c.low for c in candles]
        ma_vals = calculate_ma500(closes, self.ma_period)

        engine = self._create_engine()
        open_trade: Trade | None = None

        for i in range(self.ma_period, len(candles)):
            c = candles[i]
            engine.update(c, i, candles)
            ma_idx = i - self.ma_period
            current_ma = ma_vals[ma_idx] if ma_idx < len(ma_vals) else ma_vals[-1]

            # Manage open trade
            if open_trade is not None:
                hit_sl = False
                if open_trade.direction == Trend.BULLISH:
                    hit_sl = c.low <= open_trade.sl_price
                else:
                    hit_sl = c.high >= open_trade.sl_price

                if hit_sl:
                    open_trade.exit_bar = i
                    open_trade.exit_price = open_trade.sl_price
                    pnl_pts = (open_trade.exit_price - open_trade.entry_price) * (
                        1 if open_trade.direction == Trend.BULLISH else -1
                    )
                    open_trade.pnl = pnl_pts * open_trade.lot * self.point_value
                    open_trade.exit_reason = "SL hit"
                    equity += open_trade.pnl
                    result.trades.append(open_trade)
                    open_trade = None
                else:
                    # Move SL to breakeven only after price moves at least
                    # 50% of the SL distance in our favor (avoids premature BE)
                    sl_dist = abs(open_trade.entry_price - open_trade.original_sl_price)
                    be_threshold = sl_dist * 0.5
                    if open_trade.direction == Trend.BULLISH:
                        favorable = c.close - open_trade.entry_price
                        if favorable >= be_threshold and open_trade.sl_price < open_trade.entry_price:
                            open_trade.sl_price = open_trade.entry_price
                    else:
                        favorable = open_trade.entry_price - c.close
                        if favorable >= be_threshold and open_trade.sl_price > open_trade.entry_price:
                            open_trade.sl_price = open_trade.entry_price

                    # Trail SL with new boxes
                    ab = engine.active_box
                    if ab is not None and ab.phase == BoxPhase.CONFIRMED:
                        if open_trade.direction == Trend.BULLISH and ab.bottom > open_trade.sl_price:
                            open_trade.sl_price = ab.bottom
                        elif open_trade.direction == Trend.BEARISH and ab.top < open_trade.sl_price:
                            open_trade.sl_price = ab.top

                result.equity_curve.append(equity)
                continue

            # No open trade — look for signals
            if i < self.ma_period + 20:
                result.equity_curve.append(equity)
                continue

            # Get trend
            slice_end = i + 1
            slice_start = max(0, slice_end - self.ma_period - 20)
            c_slice = closes[slice_start:slice_end]
            h_slice = highs[slice_start:slice_end]
            l_slice = lows[slice_start:slice_end]
            ma_slice = ma_vals[max(0, ma_idx - 20): ma_idx + 1]

            trend = get_trend(c_slice, h_slice, l_slice, ma_slice)
            if trend == Trend.UNDEFINED:
                result.equity_curve.append(equity)
                continue

            ab = engine.active_box
            if ab is None or ab.phase != BoxPhase.CONFIRMED:
                result.equity_curve.append(equity)
                continue

            # Check invalidation
            inv = check_invalidation(c, ab, trend, current_ma, 0.0, 0.0)
            if inv is not None:
                result.equity_curve.append(equity)
                continue

            # Try signals
            recent = list(candles[max(0, i - 1): i + 1])
            sig = detect_signal_a(recent, ab, trend)
            if sig is None:
                ma_recent = ma_vals[max(0, ma_idx - 1): ma_idx + 1]
                sig = detect_signal_b(recent, ab, trend, ma_recent)

            if sig is not None:
                lot = calculate_lot_size(equity, sig.entry_price, sig.sl_price, self.point_value, self.risk_pct)
                if lot > 0:
                    open_trade = Trade(
                        signal=sig,
                        entry_price=sig.entry_price,
                        sl_price=sig.sl_price,
                        original_sl_price=sig.sl_price,
                        lot=lot,
                        direction=sig.direction,
                        entry_bar=i,
                    )

            result.equity_curve.append(equity)

        # Close remaining trade at last bar
        if open_trade is not None:
            last = candles[-1]
            open_trade.exit_bar = len(candles) - 1
            open_trade.exit_price = last.close
            pnl_pts = (open_trade.exit_price - open_trade.entry_price) * (
                1 if open_trade.direction == Trend.BULLISH else -1
            )
            open_trade.pnl = pnl_pts * open_trade.lot * self.point_value
            open_trade.exit_reason = "End of data"
            equity += open_trade.pnl
            result.trades.append(open_trade)

        result.equity_curve.append(equity)
        return result
