"""Order manager — place, cancel and track orders via MetaTrader 5 API."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import MetaTrader5 as mt5

from ..lib.mt5_client import MT5Client
from arpabox.logging_arpa.logger import StructuredLogger
from arpabox.logging_arpa.schemas import OrderLog
from arpabox.strategy.risk import FragmentedOrder
from arpabox.strategy.signals import Signal
from arpabox.strategy.trend import Trend

# Magic number to identify ArpaBox orders
MAGIC_NUMBER = 202604


@dataclass
class PendingOrder:
    order_id: int
    symbol: str
    direction: Trend
    entry_price: float
    sl_price: float
    lot: float
    placed_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class OrderManager:
    """Bridges strategy signals → MetaTrader 5 order API."""

    def __init__(self, client: MT5Client, logger: StructuredLogger):
        self.client = client
        self.logger = logger
        self.pending: dict[int, PendingOrder] = {}

    async def place_market_order(
        self,
        signal: Signal,
        symbol: str,
        lot: float,
    ) -> int | None:
        """Open a market order. Returns position ticket or None on failure."""
        is_buy = signal.direction == Trend.BULLISH
        order_type = mt5.ORDER_TYPE_BUY if is_buy else mt5.ORDER_TYPE_SELL

        # Get current price
        tick = await self.client.get_tick(symbol)
        if tick is None:
            self.logger.order(OrderLog(
                ts=datetime.now(timezone.utc),
                instrument=symbol,
                action="REJECTED",
                order_type="MARKET",
                price=signal.entry_price,
                lot=lot,
                details={"error": "Could not get tick"},
            ))
            return None

        price = tick["ask"] if is_buy else tick["bid"]

        request = {
            "action": mt5.TRADE_ACTION_DEAL,
            "symbol": symbol,
            "volume": lot,
            "type": order_type,
            "price": price,
            "sl": signal.sl_price,
            "deviation": 20,
            "magic": MAGIC_NUMBER,
            "comment": f"ArpaBox {signal.type.value}",
            "type_time": mt5.ORDER_TIME_GTC,
            "type_filling": mt5.ORDER_FILLING_IOC,
        }

        try:
            result = await self.client.order_send(request)
            ticket = result.get("order", result.get("deal", 0))
            self.logger.order(OrderLog(
                ts=datetime.now(timezone.utc),
                instrument=symbol,
                action="PLACED",
                order_type="MARKET",
                price=price,
                lot=lot,
                order_id=str(ticket),
            ))
            return ticket
        except Exception as exc:
            self.logger.order(OrderLog(
                ts=datetime.now(timezone.utc),
                instrument=symbol,
                action="REJECTED",
                order_type="MARKET",
                price=price,
                lot=lot,
                details={"error": str(exc)},
            ))
            return None

    async def place_limit_orders(
        self,
        orders: list[FragmentedOrder],
        symbol: str,
    ) -> list[int]:
        """Place a batch of limit orders (fragmented entries). Returns tickets."""
        tickets: list[int] = []
        for fo in orders:
            is_buy = fo.order_type == "BUY_LIMIT"
            mt5_type = mt5.ORDER_TYPE_BUY_LIMIT if is_buy else mt5.ORDER_TYPE_SELL_LIMIT

            request = {
                "action": mt5.TRADE_ACTION_PENDING,
                "symbol": symbol,
                "volume": fo.lot,
                "type": mt5_type,
                "price": fo.level,
                "sl": fo.sl,
                "deviation": 20,
                "magic": MAGIC_NUMBER,
                "comment": "ArpaBox frag",
                "type_time": mt5.ORDER_TIME_GTC,
                "type_filling": mt5.ORDER_FILLING_IOC,
            }

            try:
                result = await self.client.order_send(request)
                ticket = result.get("order", 0)
                self.pending[ticket] = PendingOrder(
                    order_id=ticket,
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
                    order_id=str(ticket),
                ))
                tickets.append(ticket)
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
        return tickets

    async def cancel_all_pending(self, symbol: str) -> None:
        """Cancel all pending limit orders for *symbol*."""
        to_remove: list[int] = []
        for ticket, po in self.pending.items():
            if po.symbol != symbol:
                continue
            try:
                await self.client.cancel_order(ticket)
                self.logger.order(OrderLog(
                    ts=datetime.now(timezone.utc),
                    instrument=symbol,
                    action="CANCELLED",
                    order_type="LIMIT",
                    price=po.entry_price,
                    lot=po.lot,
                    order_id=str(ticket),
                ))
            except Exception:
                pass
            to_remove.append(ticket)
        for ticket in to_remove:
            self.pending.pop(ticket, None)
