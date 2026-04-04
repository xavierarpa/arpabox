"""Download historical candle data from eToro for backtesting."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from strategy.box_engine import Candle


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
    data = await client.get_candles(instrument_id, period=period, count=count)
    return data.get("candles", data) if isinstance(data, dict) else data


def parse_candles(raw: list[dict[str, Any]]) -> list[Candle]:
    """Convert raw API dicts into Candle dataclass instances."""
    candles: list[Candle] = []
    for r in raw:
        candles.append(Candle(
            timestamp=r.get("timestamp", r.get("fromDate", "")),
            open=float(r.get("open", r.get("Open", 0))),
            high=float(r.get("high", r.get("High", 0))),
            low=float(r.get("low", r.get("Low", 0))),
            close=float(r.get("close", r.get("Close", 0))),
            volume=float(r.get("volume", r.get("Volume", 0))),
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
