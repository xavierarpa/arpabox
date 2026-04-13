"""Shared candle parsing and persistence utilities.

Platform-specific downloaders fetch raw dicts from their respective APIs,
then use these functions to convert/load/save candle data.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from arpabox.strategy.types import Candle


def parse_candles(raw: list[dict[str, Any]]) -> list[Candle]:
    """Convert raw API dicts into Candle dataclass instances.

    Handles multiple key conventions (lowercase, capitalised, eToro-style).
    """
    candles: list[Candle] = []
    for r in raw:
        candles.append(Candle(
            timestamp=str(r.get("timestamp", r.get("fromDate", ""))),
            open=float(r.get("open", r.get("Open", 0))),
            high=float(r.get("high", r.get("High", 0))),
            low=float(r.get("low", r.get("Low", 0))),
            close=float(r.get("close", r.get("Close", 0))),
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
