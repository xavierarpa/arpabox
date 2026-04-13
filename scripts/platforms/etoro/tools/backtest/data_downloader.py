"""Download historical candle data from eToro for backtesting."""

from __future__ import annotations

from typing import Any

from arpabox.strategy.types import Candle
from arpabox.backtest.candle_parser import parse_candles, save_candles, load_candles


async def download_candles(
    client,
    instrument_id: int,
    period: str = "OneDay",
    count: int = 1000,
) -> list[dict[str, Any]]:
    """Fetch candles via EtoroClient and return raw dicts.

    Parameters
    ----------
    client : lib.etoro_client.EtoroClient
    instrument_id : eToro instrument id
    period : candle period (e.g. OneHour, FourHours, OneDay)
    count : how many candles to fetch
    """
    data = await client.get_candles(instrument_id, interval=period, count=count)
    # API returns {"interval": ..., "candles": [{"instrumentId": ..., "candles": [...]}]}
    outer = data.get("candles", []) if isinstance(data, dict) else []
    if outer and isinstance(outer[0], dict) and "candles" in outer[0]:
        return outer[0]["candles"]
    return outer
