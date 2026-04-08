"""Backtest data types — Trade and BacktestResult."""

from __future__ import annotations

from dataclasses import dataclass, field

from ..strategy.signals import Signal, SignalType
from ..strategy.trend import Trend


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
    # Enriched fields
    entry_time: str = ""
    exit_time: str = ""
    sl_moved_be: bool = False
    sl_trailed: bool = False
    box_top: float = 0.0
    box_bottom: float = 0.0
    mae: float = 0.0   # max adverse excursion (worst unrealised P&L)
    mfe: float = 0.0   # max favorable excursion (best unrealised P&L)


@dataclass
class BacktestResult:
    trades: list[Trade] = field(default_factory=list)
    equity_curve: list[float] = field(default_factory=list)
    initial_capital: float = 10_000.0
