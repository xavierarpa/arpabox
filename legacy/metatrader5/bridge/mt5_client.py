"""MetaTrader 5 client — wraps the MetaTrader5 Python package.

Provides the same async-style interface as EtoroClient so the rest of
the codebase can swap platforms without structural changes.  All MT5
calls are synchronous under the hood (the package uses COM/RPC) so we
wrap them with ``asyncio.to_thread`` to keep the event loop responsive.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import MetaTrader5 as mt5
import numpy as np

# ---------------------------------------------------------------------------
# Timeframe mapping
# ---------------------------------------------------------------------------

TIMEFRAME_MAP: dict[str, int] = {
    "OneMinute": mt5.TIMEFRAME_M1,
    "FiveMinutes": mt5.TIMEFRAME_M5,
    "FifteenMinutes": mt5.TIMEFRAME_M15,
    "ThirtyMinutes": mt5.TIMEFRAME_M30,
    "OneHour": mt5.TIMEFRAME_H1,
    "FourHours": mt5.TIMEFRAME_H4,
    "OneDay": mt5.TIMEFRAME_D1,
    "OneWeek": mt5.TIMEFRAME_W1,
}


# ---------------------------------------------------------------------------
# Client
# ---------------------------------------------------------------------------


class MT5Client:
    """Thin async wrapper around the MetaTrader5 Python package."""

    def __init__(
        self,
        account: int | None = None,
        password: str | None = None,
        server: str | None = None,
        path: str | None = None,
    ):
        self._account = account
        self._password = password
        self._server = server
        self._path = path
        self._initialized = False
        self._lock = asyncio.Lock()

    # -- lifecycle -------------------------------------------------------

    async def initialize(self) -> bool:
        """Initialize the MT5 terminal connection."""
        kwargs: dict[str, Any] = {}
        if self._path:
            kwargs["path"] = self._path

        async with self._lock:
            ok = await asyncio.to_thread(mt5.initialize, **kwargs)
        if not ok:
            err = mt5.last_error()
            raise RuntimeError(f"MT5 initialize failed: {err}")
        self._initialized = True
        return True

    async def login(self) -> bool:
        """Log in to the trading account."""
        if not self._initialized:
            await self.initialize()

        if self._account is None:
            # Already logged in via terminal default account
            async with self._lock:
                info = await asyncio.to_thread(mt5.account_info)
            if info is None:
                raise RuntimeError("No account info — set account/password/server in config")
            print(f"[MT5] Using default account: {info.login} on {info.server}")
            return True

        kwargs: dict[str, Any] = {"login": self._account}
        if self._password:
            kwargs["password"] = self._password
        if self._server:
            kwargs["server"] = self._server

        async with self._lock:
            ok = await asyncio.to_thread(mt5.login, **kwargs)
        if not ok:
            err = mt5.last_error()
            raise RuntimeError(f"MT5 login failed: {err}")
        return True

    async def close(self) -> None:
        """Shut down the MT5 connection."""
        if self._initialized:
            async with self._lock:
                await asyncio.to_thread(mt5.shutdown)
            self._initialized = False

    # -- market data -----------------------------------------------------

    async def get_candles(
        self,
        symbol: str,
        interval: str = "OneHour",
        count: int = 1000,
    ) -> list[dict[str, Any]]:
        """Fetch OHLCV candles.  Returns list of dicts with keys:
        timestamp, open, high, low, close, volume.
        """
        tf = TIMEFRAME_MAP.get(interval)
        if tf is None:
            raise ValueError(f"Unknown interval: {interval}. Use one of {list(TIMEFRAME_MAP)}")

        async with self._lock:
            rates = await asyncio.to_thread(
                mt5.copy_rates_from_pos, symbol, tf, 0, count,
            )
        if rates is None or len(rates) == 0:
            err = mt5.last_error()
            raise RuntimeError(f"copy_rates_from_pos failed for {symbol}: {err}")

        candles: list[dict[str, Any]] = []
        for r in rates:
            candles.append({
                "timestamp": datetime.fromtimestamp(r["time"], tz=timezone.utc).isoformat(),
                "open": float(r["open"]),
                "high": float(r["high"]),
                "low": float(r["low"]),
                "close": float(r["close"]),
                "volume": float(r["tick_volume"]),
            })
        return candles

    async def get_symbol_info(self, symbol: str) -> dict[str, Any] | None:
        """Get symbol info (point, digits, trade sizes, etc.)."""
        async with self._lock:
            info = await asyncio.to_thread(mt5.symbol_info, symbol)
        if info is None:
            return None
        return info._asdict()

    async def get_tick(self, symbol: str) -> dict[str, Any] | None:
        """Get latest tick (bid/ask)."""
        async with self._lock:
            tick = await asyncio.to_thread(mt5.symbol_info_tick, symbol)
        if tick is None:
            return None
        return tick._asdict()

    # -- trading ---------------------------------------------------------

    async def order_send(self, request: dict[str, Any]) -> dict[str, Any]:
        """Send a trade request to the server.

        Parameters
        ----------
        request : dict with keys matching mt5.TradeRequest (action, symbol,
                  volume, type, price, sl, tp, deviation, magic, comment,
                  type_time, type_filling).
        """
        async with self._lock:
            return await self._order_send_unlocked(request)

    async def _order_send_unlocked(self, request: dict[str, Any]) -> dict[str, Any]:
        """Inner order_send without lock — caller must hold self._lock."""
        result = await asyncio.to_thread(mt5.order_send, request)
        if result is None:
            err = mt5.last_error()
            raise RuntimeError(f"order_send failed: {err}")
        res = result._asdict()
        if res.get("retcode") != mt5.TRADE_RETCODE_DONE:
            raise RuntimeError(
                f"order_send rejected: retcode={res.get('retcode')} "
                f"comment={res.get('comment', '')}"
            )
        return res

    async def order_check(self, request: dict[str, Any]) -> dict[str, Any]:
        """Check if an order would be accepted."""
        async with self._lock:
            result = await asyncio.to_thread(mt5.order_check, request)
        if result is None:
            err = mt5.last_error()
            raise RuntimeError(f"order_check failed: {err}")
        return result._asdict()

    async def positions_get(self, symbol: str | None = None) -> list[dict[str, Any]]:
        """Get open positions, optionally filtered by symbol."""
        async with self._lock:
            if symbol:
                positions = await asyncio.to_thread(mt5.positions_get, symbol=symbol)
            else:
                positions = await asyncio.to_thread(mt5.positions_get)

        if positions is None:
            return []
        return [p._asdict() for p in positions]

    async def orders_get(self, symbol: str | None = None) -> list[dict[str, Any]]:
        """Get active pending orders."""
        async with self._lock:
            if symbol:
                orders = await asyncio.to_thread(mt5.orders_get, symbol=symbol)
            else:
                orders = await asyncio.to_thread(mt5.orders_get)

        if orders is None:
            return []
        return [o._asdict() for o in orders]

    async def close_position(self, ticket: int, symbol: str, volume: float,
                             position_type: int) -> dict[str, Any]:
        """Close an open position by sending an opposite order."""
        async with self._lock:
            if position_type == mt5.ORDER_TYPE_BUY:
                close_type = mt5.ORDER_TYPE_SELL
                tick = await asyncio.to_thread(mt5.symbol_info_tick, symbol)
                price = tick.bid if tick else 0.0
            else:
                close_type = mt5.ORDER_TYPE_BUY
                tick = await asyncio.to_thread(mt5.symbol_info_tick, symbol)
                price = tick.ask if tick else 0.0

            request = {
                "action": mt5.TRADE_ACTION_DEAL,
                "symbol": symbol,
                "volume": volume,
                "type": close_type,
                "position": ticket,
                "price": price,
                "deviation": 20,
                "magic": 202604,
                "comment": "ArpaBox close",
                "type_time": mt5.ORDER_TIME_GTC,
                "type_filling": mt5.ORDER_FILLING_IOC,
            }
            return await self._order_send_unlocked(request)

    async def modify_sl(self, ticket: int, symbol: str, new_sl: float,
                        tp: float = 0.0) -> dict[str, Any]:
        """Modify the SL of an open position."""
        request = {
            "action": mt5.TRADE_ACTION_SLTP,
            "symbol": symbol,
            "position": ticket,
            "sl": new_sl,
            "tp": tp,
        }
        async with self._lock:
            return await self._order_send_unlocked(request)

    async def cancel_order(self, ticket: int) -> dict[str, Any]:
        """Cancel a pending order."""
        request = {
            "action": mt5.TRADE_ACTION_REMOVE,
            "order": ticket,
        }
        async with self._lock:
            return await self._order_send_unlocked(request)

    async def get_account_info(self) -> dict[str, Any]:
        """Get account info (balance, equity, margin, etc.)."""
        async with self._lock:
            info = await asyncio.to_thread(mt5.account_info)
        if info is None:
            raise RuntimeError("Could not get account info")
        return info._asdict()
