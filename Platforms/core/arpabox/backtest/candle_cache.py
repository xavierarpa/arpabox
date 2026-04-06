"""Cache downloaded candle data to avoid redundant API calls.

Each platform passes its own cache directory (e.g. Logs/Etoro/cache/candles/).
Files are keyed by ``{symbol}_{period}.json`` and validated with a TTL based
on the candle period.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any


# Período → tiempo máximo de validez del cache
_TTL: dict[str, timedelta] = {
    "OneMinute": timedelta(minutes=1),
    "FiveMinutes": timedelta(minutes=5),
    "FifteenMinutes": timedelta(minutes=15),
    "ThirtyMinutes": timedelta(minutes=30),
    "OneHour": timedelta(hours=1),
    "FourHours": timedelta(hours=4),
    "OneDay": timedelta(hours=24),
    "OneWeek": timedelta(days=7),
}


class CandleCache:
    """Read/write raw candle JSON with TTL-based invalidation."""

    def __init__(self, cache_dir: Path) -> None:
        self.cache_dir = cache_dir

    def get(self, symbol: str, period: str, count: int) -> list[dict[str, Any]] | None:
        """Return cached raw candle dicts if still valid, else *None*."""
        path = self._path(symbol, period)
        if not path.exists():
            return None
        try:
            with open(path, "r") as f:
                data: dict[str, Any] = json.load(f)
        except (json.JSONDecodeError, OSError):
            return None

        cached_candles: list[dict[str, Any]] = data.get("candles", [])
        if len(cached_candles) < count:
            return None

        # Validar TTL
        fetched_at = data.get("fetched_at", "")
        ttl = _TTL.get(period, timedelta(hours=1))
        try:
            ts = datetime.fromisoformat(fetched_at)
        except (ValueError, TypeError):
            return None
        if datetime.now(timezone.utc) - ts > ttl:
            return None

        # Devolver las últimas `count` velas
        return cached_candles[-count:]

    def put(self, symbol: str, period: str, candles_raw: list[dict[str, Any]]) -> None:
        """Persist raw candle JSON to disk."""
        path = self._path(symbol, period)
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "period": period,
            "count": len(candles_raw),
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "candles": candles_raw,
        }
        with open(path, "w") as f:
            json.dump(payload, f)

    # ------------------------------------------------------------------

    def _path(self, symbol: str, period: str) -> Path:
        return self.cache_dir / f"{symbol}_{period}.json"
