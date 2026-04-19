"""Backtest data types — Trade and BacktestResult."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class SlMove:
    """Single SL movement event — timestamp + price."""
    t: str = ""
    p: float = 0.0


@dataclass
class TpMove:
    """Single TP movement event — timestamp + price."""
    t: str = ""
    p: float = 0.0


@dataclass
class Trade:
    direction: str = ""          # "SHORT" | "LONG"
    entry_price: float = 0.0
    exit_price: float | None = None
    entry_time: str = ""
    exit_time: str = ""
    exit_reason: str = ""
    sl: list[SlMove] = field(default_factory=list)   # [0] = initial SL
    tp: list[TpMove] = field(default_factory=list)


@dataclass
class BacktestResult:
    trades: list[Trade] = field(default_factory=list)
    equity_curve: list[float] = field(default_factory=list)
    initial_capital: float = 10_000.0
