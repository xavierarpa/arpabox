"""Order manager — thin MetaTrader 5 subclass of core OrderManagerBase."""

from __future__ import annotations

from typing import Any

import MetaTrader5 as mt5

from ..lib.mt5_client import MT5Client
from arpabox.execution.base import OrderManagerBase
from arpabox.logging_arpa.logger import StructuredLogger
from arpabox.strategy.risk import FragmentedOrder
from arpabox.strategy.signals import Signal
from arpabox.strategy.trend import Trend

# Magic number to identify ArpaBox orders
MAGIC_NUMBER = 202604


class OrderManager(OrderManagerBase):
    """Bridges strategy signals → MetaTrader 5 order API."""

    def __init__(self, client: MT5Client, logger: StructuredLogger):
        super().__init__(logger)
        self.client = client

    async def _send_market_order(self, signal: Signal, symbol: str, lot: float, **kw: Any) -> int | None:
        is_buy = signal.direction == Trend.BULLISH
        order_type = mt5.ORDER_TYPE_BUY if is_buy else mt5.ORDER_TYPE_SELL

        tick = await self.client.get_tick(symbol)
        if tick is None:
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
        result = await self.client.order_send(request)
        return result.get("order", result.get("deal", 0))

    async def _send_limit_order(self, fo: FragmentedOrder, symbol: str, **kw: Any) -> int | None:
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
        result = await self.client.order_send(request)
        return result.get("order", 0)

    async def _cancel_order(self, order_id: Any, symbol: str, **kw: Any) -> None:
        await self.client.cancel_order(order_id)
