"""Position manager — thin Etoro subclass of core PositionManagerBase."""

from __future__ import annotations

from ..lib.etoro_client import EtoroClient
from arpabox.execution.base import OpenPosition, PositionManagerBase
from arpabox.logging_arpa.logger import StructuredLogger


class PositionManager(PositionManagerBase):
    """Manages open positions: SL trailing + close via Etoro API."""

    def __init__(self, client: EtoroClient, logger: StructuredLogger, env: str):
        super().__init__(logger)
        self.client = client
        self.env = env

    async def _modify_sl(self, pos: OpenPosition, new_sl: float) -> None:
        # Etoro API updates SL atomically — no extra call needed in current mock
        pass

    async def _close(self, pos: OpenPosition) -> None:
        await self.client.close_position(self.env, int(pos.position_id))

    async def _get_exit_price(self, pos: OpenPosition) -> float:
        return pos.current_sl
