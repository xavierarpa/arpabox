"""Position manager — SL trailing, breakeven, close via MetaTrader 5."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import MetaTrader5 as mt5

from ..lib.mt5_client import MT5Client
from arpabox.logging_arpa.logger import StructuredLogger
from arpabox.logging_arpa.schemas import PositionLog
from arpabox.strategy.box_engine import Box, BoxPhase
from arpabox.strategy.trend import Trend


@dataclass
class OpenPosition:
    position_id: int  # MT5 ticket
    symbol: str
    direction: Trend
    entry_price: float
    current_sl: float
    lot: float
    at_breakeven: bool = False


class PositionManager:
    """Manages open positions: SL trailing + close via MT5."""

    def __init__(self, client: MT5Client, logger: StructuredLogger):
        self.client = client
        self.logger = logger
        self.positions: dict[int, OpenPosition] = {}

    def track(self, pos: OpenPosition) -> None:
        self.positions[pos.position_id] = pos

    async def move_to_breakeven(self, pos: OpenPosition, current_price: float) -> None:
        """Move SL to entry when price advances past entry."""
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
                await self.client.modify_sl(pos.position_id, pos.symbol, pos.entry_price)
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
        """Trail SL to the new box's boundary if it improves protection."""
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
                await self.client.modify_sl(pos.position_id, pos.symbol, new_sl)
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

    async def close_position(self, pos: OpenPosition, reason: str, exit_price: float) -> None:
        """Close position via API and log."""
        pos_type = mt5.ORDER_TYPE_BUY if pos.direction == Trend.BULLISH else mt5.ORDER_TYPE_SELL
        try:
            await self.client.close_position(pos.position_id, pos.symbol, pos.lot, pos_type)
        except Exception:
            pass  # best effort; could already be closed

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
            tick = await self.client.get_tick(pos.symbol)
            if tick:
                exit_price = tick["bid"] if pos.direction == Trend.BULLISH else tick["ask"]
            else:
                exit_price = pos.current_sl
            await self.close_position(pos, reason, exit_price)
