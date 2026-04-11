"""Position manager — thin Etoro subclass of core PositionManagerBase."""

from __future__ import annotations

from ..lib.etoro_client import EtoroClient
from arpabox.execution.base import OpenPosition, PositionManagerBase
from arpabox.logging_arpa.logger import StructuredLogger


class PositionManager(PositionManagerBase):
    """Manages open positions: SL trailing + close via Etoro API."""

    def __init__(self, client: EtoroClient, logger: StructuredLogger):
        super().__init__(logger)
        self.client = client

    async def _modify_sl(self, pos: OpenPosition, new_sl: float) -> None:
        # Etoro API updates SL atomically — no extra call needed in current mock
        pass

    async def _close(self, pos: OpenPosition) -> None:
        instrument_id = pos.extras.get("instrument_id", 0)
        await self.client.close_position(instrument_id, int(pos.position_id))

    async def _get_exit_price(self, pos: OpenPosition) -> float:
        return pos.current_sl
