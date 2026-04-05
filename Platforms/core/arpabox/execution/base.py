"""Abstract base classes for order & position management.

Platforms subclass these and override the API-specific methods.
All logging and common logic live here so it's written once.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from ..logging_arpa.logger import StructuredLogger
from ..logging_arpa.schemas import OrderLog, PositionLog
from ..strategy.box_engine import Box, BoxPhase
from ..strategy.risk import FragmentedOrder
from ..strategy.signals import Signal
from ..strategy.trend import Trend


# ---------------------------------------------------------------------------
# Common data classes
# ---------------------------------------------------------------------------

@dataclass
class PendingOrder:
    order_id: Any  # str (Etoro) or int (MT5)
    symbol: str
    direction: Trend
    entry_price: float
    sl_price: float
    lot: float
    placed_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    # Platform-specific extras (instrument_id for Etoro, etc.)
    extras: dict[str, Any] = field(default_factory=dict)


@dataclass
class OpenPosition:
    position_id: Any  # str (Etoro) or int (MT5)
    symbol: str
    direction: Trend
    entry_price: float
    current_sl: float
    lot: float
    at_breakeven: bool = False
    extras: dict[str, Any] = field(default_factory=dict)


# ---------------------------------------------------------------------------
# OrderManager base
# ---------------------------------------------------------------------------

class OrderManagerBase(ABC):
    """Place, cancel and track orders — platform-agnostic logic."""

    def __init__(self, logger: StructuredLogger):
        self.logger = logger
        self.pending: dict[Any, PendingOrder] = {}

    # -- abstract hooks (implement per platform) -------------------------

    @abstractmethod
    async def _send_market_order(self, signal: Signal, symbol: str, lot: float, **kw: Any) -> Any:
        """Platform call to place a market order. Return order/ticket id or None."""

    @abstractmethod
    async def _send_limit_order(self, fo: FragmentedOrder, symbol: str, **kw: Any) -> Any:
        """Platform call to place one limit order. Return order/ticket id or None."""

    @abstractmethod
    async def _cancel_order(self, order_id: Any, symbol: str, **kw: Any) -> None:
        """Platform call to cancel a pending order."""

    # -- shared logic ----------------------------------------------------

    async def place_market_order(self, signal: Signal, symbol: str, lot: float, **kw: Any) -> Any | None:
        try:
            oid = await self._send_market_order(signal, symbol, lot, **kw)
            self.logger.order(OrderLog(
                ts=datetime.now(timezone.utc),
                instrument=symbol,
                action="PLACED",
                order_type="MARKET",
                price=signal.entry_price,
                lot=lot,
                order_id=str(oid) if oid is not None else "",
            ))
            return oid
        except Exception as exc:
            self.logger.order(OrderLog(
                ts=datetime.now(timezone.utc),
                instrument=symbol,
                action="REJECTED",
                order_type="MARKET",
                price=signal.entry_price,
                lot=lot,
                details={"error": str(exc)},
            ))
            return None

    async def place_limit_orders(self, orders: list[FragmentedOrder], symbol: str, **kw: Any) -> list[Any]:
        ids: list[Any] = []
        for fo in orders:
            is_buy = fo.order_type == "BUY_LIMIT"
            try:
                oid = await self._send_limit_order(fo, symbol, **kw)
                self.pending[oid] = PendingOrder(
                    order_id=oid,
                    symbol=symbol,
                    direction=Trend.BULLISH if is_buy else Trend.BEARISH,
                    entry_price=fo.level,
                    sl_price=fo.sl,
                    lot=fo.lot,
                )
                self.logger.order(OrderLog(
                    ts=datetime.now(timezone.utc),
                    instrument=symbol,
                    action="PLACED",
                    order_type=fo.order_type,
                    price=fo.level,
                    lot=fo.lot,
                    order_id=str(oid) if oid is not None else "",
                ))
                ids.append(oid)
            except Exception as exc:
                self.logger.order(OrderLog(
                    ts=datetime.now(timezone.utc),
                    instrument=symbol,
                    action="REJECTED",
                    order_type=fo.order_type,
                    price=fo.level,
                    lot=fo.lot,
                    details={"error": str(exc)},
                ))
        return ids

    async def cancel_all_pending(self, symbol: str) -> None:
        to_remove: list[Any] = []
        for oid, po in self.pending.items():
            if po.symbol != symbol:
                continue
            try:
                await self._cancel_order(oid, symbol, **po.extras)
                self.logger.order(OrderLog(
                    ts=datetime.now(timezone.utc),
                    instrument=symbol,
                    action="CANCELLED",
                    order_type="LIMIT",
                    price=po.entry_price,
                    lot=po.lot,
                    order_id=str(oid),
                ))
            except Exception:
                pass
            to_remove.append(oid)
        for oid in to_remove:
            self.pending.pop(oid, None)


# ---------------------------------------------------------------------------
# PositionManager base
# ---------------------------------------------------------------------------

class PositionManagerBase(ABC):
    """Manage open positions: SL trailing, breakeven, close."""

    def __init__(self, logger: StructuredLogger):
        self.logger = logger
        self.positions: dict[Any, OpenPosition] = {}

    def track(self, pos: OpenPosition) -> None:
        self.positions[pos.position_id] = pos

    # -- abstract hooks --------------------------------------------------

    @abstractmethod
    async def _modify_sl(self, pos: OpenPosition, new_sl: float) -> None:
        """Platform call to modify the stop-loss of an open position."""

    @abstractmethod
    async def _close(self, pos: OpenPosition) -> None:
        """Platform call to close a position."""

    @abstractmethod
    async def _get_exit_price(self, pos: OpenPosition) -> float:
        """Get current exit price for a position (for P&L calculation on close)."""

    # -- shared logic ----------------------------------------------------

    async def move_to_breakeven(self, pos: OpenPosition, current_price: float) -> None:
        if pos.at_breakeven:
            return
        should_move = False
        if pos.direction == Trend.BULLISH and current_price > pos.entry_price and pos.current_sl < pos.entry_price:
            should_move = True
        elif pos.direction == Trend.BEARISH and current_price < pos.entry_price and pos.current_sl > pos.entry_price:
            should_move = True

        if should_move:
            old_sl = pos.current_sl
            try:
                await self._modify_sl(pos, pos.entry_price)
                pos.current_sl = pos.entry_price
                pos.at_breakeven = True
                self.logger.position(PositionLog(
                    ts=datetime.now(timezone.utc),
                    instrument=pos.symbol,
                    action="BREAKEVEN",
                    entry_price=pos.entry_price,
                    current_sl=old_sl,
                    new_sl=pos.entry_price,
                ))
            except Exception as exc:
                print(f"   ⚠️  Failed to move SL to breakeven for {pos.symbol}: {exc}")

    async def trail_sl_with_box(self, pos: OpenPosition, box: Box) -> None:
        if box.phase != BoxPhase.CONFIRMED:
            return

        new_sl: float | None = None
        if pos.direction == Trend.BULLISH and box.bottom > pos.current_sl:
            new_sl = box.bottom
        elif pos.direction == Trend.BEARISH and box.top < pos.current_sl:
            new_sl = box.top

        if new_sl is not None:
            old_sl = pos.current_sl
            try:
                await self._modify_sl(pos, new_sl)
                pos.current_sl = new_sl
                self.logger.position(PositionLog(
                    ts=datetime.now(timezone.utc),
                    instrument=pos.symbol,
                    action="TRAILING",
                    entry_price=pos.entry_price,
                    current_sl=old_sl,
                    new_sl=new_sl,
                ))
            except Exception as exc:
                print(f"   ⚠️  Failed to trail SL for {pos.symbol}: {exc}")

    async def close_position(self, pos: OpenPosition, reason: str) -> None:
        exit_price = await self._get_exit_price(pos)
        try:
            await self._close(pos)
        except Exception:
            pass  # best effort

        pnl_factor = 1 if pos.direction == Trend.BULLISH else -1
        pnl = (exit_price - pos.entry_price) * pnl_factor * pos.lot

        self.logger.position(PositionLog(
            ts=datetime.now(timezone.utc),
            instrument=pos.symbol,
            action="CLOSED",
            entry_price=pos.entry_price,
            current_sl=pos.current_sl,
            pnl=round(pnl, 2),
            exit_reason=reason,
        ))
        self.positions.pop(pos.position_id, None)

    async def close_all(self, reason: str = "Agent shutdown") -> None:
        for pos in list(self.positions.values()):
            await self.close_position(pos, reason)
