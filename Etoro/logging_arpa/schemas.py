"""Pydantic schemas for every log category."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class AnalysisLog(BaseModel):
    """Per-cycle analysis snapshot."""
    ts: datetime
    instrument: str
    timeframe: str
    trend: str  # BULLISH / BEARISH / UNDEFINED
    ma500: float
    last_close: float
    box_phase: str | None = None
    box_top: float | None = None
    box_bottom: float | None = None
    box_mid50: float | None = None
    session_active: bool = False


class SignalLog(BaseModel):
    """Emitted when a signal is detected."""
    ts: datetime
    instrument: str
    signal_type: str  # SIGNAL_A / SIGNAL_B
    direction: str
    entry_price: float
    sl_price: float
    box_top: float
    box_bottom: float
    lot: float = 0.0
    fragmented: bool = False


class OrderLog(BaseModel):
    """Emitted when an order is placed / filled / cancelled."""
    ts: datetime
    instrument: str
    action: str  # PLACED / FILLED / CANCELLED / REJECTED
    order_type: str  # BUY_LIMIT / SELL_LIMIT / MARKET
    price: float
    lot: float
    order_id: str | None = None
    details: dict[str, Any] = Field(default_factory=dict)


class PositionLog(BaseModel):
    """Emitted on position state changes (SL move, close)."""
    ts: datetime
    instrument: str
    action: str  # SL_MOVED / BREAKEVEN / CLOSED / TRAILING
    entry_price: float
    current_sl: float
    new_sl: float | None = None
    pnl: float | None = None
    exit_reason: str | None = None


class StateLog(BaseModel):
    """Periodic agent state dump."""
    ts: datetime
    cycle: int
    environment: str
    capital: float
    open_positions: int
    daily_trades: int
    daily_pnl: float
    paused: bool = False
    pause_reason: str | None = None


class ErrorLog(BaseModel):
    """Any error / exception during agent operation."""
    ts: datetime
    module: str
    error_type: str
    message: str
    details: dict[str, Any] = Field(default_factory=dict)
