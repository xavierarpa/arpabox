"""Order manager — thin Etoro subclass of core OrderManagerBase."""

from __future__ import annotations

from typing import Any

from ..lib.etoro_client import EtoroClient
from arpabox.execution.base import OrderManagerBase
from arpabox.logging_arpa.logger import StructuredLogger
from arpabox.strategy.risk import FragmentedOrder
from arpabox.strategy.signals import Signal
from arpabox.strategy.trend import Trend


class OrderManager(OrderManagerBase):
    """Bridges strategy signals → eToro order API."""

    def __init__(self, client: EtoroClient, logger: StructuredLogger):
        super().__init__(logger)
        self.client = client

    async def _send_market_order(self, signal: Signal, symbol: str, lot: float, **kw: Any) -> str | None:
        instrument_id = kw["instrument_id"]
        is_buy = signal.direction == Trend.BULLISH
        resp = await self.client.open_order_by_units(
            instrument_id=instrument_id,
            is_buy=is_buy,
            units=lot,
            stop_loss_rate=signal.sl_price,
        )
        return str(resp.get("orderId", resp.get("positionId", "")))

    async def _send_limit_order(self, fo: FragmentedOrder, symbol: str, **kw: Any) -> str | None:
        instrument_id = kw["instrument_id"]
        is_buy = fo.order_type == "BUY_LIMIT"
        resp = await self.client.place_limit_order(
            instrument_id=instrument_id,
            is_buy=is_buy,
            rate=fo.level,
            units=fo.lot,
            stop_loss_rate=fo.sl,
        )
        return str(resp.get("orderId", ""))

    async def _cancel_order(self, order_id: Any, symbol: str, **kw: Any) -> None:
        instrument_id = kw.get("instrument_id") or self.pending[order_id].extras.get("instrument_id")
        await self.client.cancel_open_order(instrument_id, int(order_id))
