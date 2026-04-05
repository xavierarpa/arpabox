"""Download historical candle data from MetaTrader 5 for backtesting."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from arpabox.strategy.box_engine import Candle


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


def parse_candles(raw: list[dict[str, Any]]) -> list[Candle]:
    """Convert raw API dicts into Candle dataclass instances."""
    candles: list[Candle] = []
    for r in raw:
        candles.append(Candle(
            timestamp=r.get("timestamp", ""),
            open=float(r.get("open", 0)),
            high=float(r.get("high", 0)),
            low=float(r.get("low", 0)),
            close=float(r.get("close", 0)),
            volume=float(r.get("volume", 0) or 0),
        ))
    return candles


def save_candles(candles_raw: list[dict], path: Path) -> None:
    """Persist raw candle JSON for offline replay."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w") as f:
        json.dump(candles_raw, f)


def load_candles(path: Path) -> list[dict]:
    """Load cached raw candle JSON."""
    with open(path, "r") as f:
        return json.load(f)
