"""Position manager — thin MetaTrader 5 subclass of core PositionManagerBase."""

from __future__ import annotations

import MetaTrader5 as mt5

from ..lib.mt5_client import MT5Client
from arpabox.execution.base import OpenPosition, PositionManagerBase
from arpabox.logging_arpa.logger import StructuredLogger
from arpabox.strategy.trend import Trend


class PositionManager(PositionManagerBase):
    """Manages open positions: SL trailing + close via MT5."""

    def __init__(self, client: MT5Client, logger: StructuredLogger):
        super().__init__(logger)
        self.client = client

    async def _modify_sl(self, pos: OpenPosition, new_sl: float) -> None:
        await self.client.modify_sl(pos.position_id, pos.symbol, new_sl)

    async def _close(self, pos: OpenPosition) -> None:
        pos_type = mt5.ORDER_TYPE_BUY if pos.direction == Trend.BULLISH else mt5.ORDER_TYPE_SELL
        await self.client.close_position(pos.position_id, pos.symbol, pos.lot, pos_type)

    async def _get_exit_price(self, pos: OpenPosition) -> float:
        tick = await self.client.get_tick(pos.symbol)
        if tick:
            return tick["bid"] if pos.direction == Trend.BULLISH else tick["ask"]
        return pos.current_sl
