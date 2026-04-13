"""Download historical candle data from MetaTrader 5 for backtesting."""

from __future__ import annotations

from typing import Any

from arpabox.strategy.types import Candle
from arpabox.backtest.candle_parser import parse_candles, save_candles, load_candles


async def download_candles(
    client,
    symbol: str,
    period: str = "OneDay",
    count: int = 1000,
) -> list[dict[str, Any]]:
    """Fetch candles via MT5Client and return raw dicts.

    Parameters
    ----------
    client : lib.mt5_client.MT5Client
    symbol : MT5 symbol name (e.g. "XAUUSD")
    period : candle period (e.g. OneHour, FourHours, OneDay)
    count : how many candles to fetch
    """
    return await client.get_candles(symbol, interval=period, count=count)
