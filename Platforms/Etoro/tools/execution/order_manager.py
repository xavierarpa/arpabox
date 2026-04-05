"""Order manager — place, cancel and track orders via eToro API."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from ..lib.etoro_client import EtoroClient
from arpabox.logging_arpa.logger import StructuredLogger
from arpabox.logging_arpa.schemas import OrderLog
from arpabox.strategy.risk import FragmentedOrder
from arpabox.strategy.signals import Signal
from arpabox.strategy.trend import Trend


@dataclass
class PendingOrder:
    order_id: str
    instrument_id: int
    symbol: str
    direction: Trend
    entry_price: float
    sl_price: float
    lot: float
    placed_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class OrderManager:
    """Bridges strategy signals → eToro order API."""

    def __init__(self, client: EtoroClient, logger: StructuredLogger):
        self.client = client
        self.logger = logger
        self.pending: dict[str, PendingOrder] = {}

    async def place_market_order(
        self,
        signal: Signal,
        instrument_id: int,
        symbol: str,
        lot: float,
    ) -> str | None:
        """Open a market order. Returns order/position ID or None on failure."""
        is_buy = signal.direction == Trend.BULLISH
        try:
            resp = await self.client.open_order_by_units(
                instrument_id=instrument_id,
                is_buy=is_buy,
                units=lot,
                stop_loss_rate=signal.sl_price,
            )
            oid = str(resp.get("orderId", resp.get("positionId", "")))
            self.logger.order(OrderLog(
                ts=datetime.now(timezone.utc),
                instrument=symbol,
                action="PLACED",
                order_type="MARKET",
                price=signal.entry_price,
                lot=lot,
                order_id=oid,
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

    async def place_limit_orders(
        self,
        orders: list[FragmentedOrder],
        instrument_id: int,
        symbol: str,
    ) -> list[str]:
        """Place a batch of limit orders (fragmented entries). Returns IDs."""
        ids: list[str] = []
        for fo in orders:
            is_buy = fo.order_type == "BUY_LIMIT"
            try:
                resp = await self.client.place_limit_order(
                    instrument_id=instrument_id,
                    is_buy=is_buy,
                    rate=fo.level,
                    units=fo.lot,
                    stop_loss_rate=fo.sl,
                )
                oid = str(resp.get("orderId", ""))
                self.pending[oid] = PendingOrder(
                    order_id=oid,
                    instrument_id=instrument_id,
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
                    order_id=oid,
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
        """Cancel all pending limit orders for *symbol*."""
        to_remove: list[str] = []
        for oid, po in self.pending.items():
            if po.symbol != symbol:
                continue
            try:
                await self.client.cancel_open_order(po.instrument_id, int(oid))
                self.logger.order(OrderLog(
                    ts=datetime.now(timezone.utc),
                    instrument=symbol,
                    action="CANCELLED",
                    order_type="LIMIT",
                    price=po.entry_price,
                    lot=po.lot,
                    order_id=oid,
                ))
            except Exception:
                pass
            to_remove.append(oid)
        for oid in to_remove:
            self.pending.pop(oid, None)
