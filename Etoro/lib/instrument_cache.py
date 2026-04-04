"""Resolve symbol names to eToro instrumentIds and cache locally."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

CONFIG_PATH = Path(__file__).resolve().parent.parent / "config" / "instruments.json"


class InstrumentCache:
    """In-memory cache backed by config/instruments.json."""

    def __init__(self):
        self._data: list[dict[str, Any]] = []
        self._by_symbol: dict[str, dict] = {}
        self._load()

    def _load(self) -> None:
        if CONFIG_PATH.exists():
            with open(CONFIG_PATH, "r") as f:
                self._data = json.load(f)
            self._by_symbol = {d["symbol"]: d for d in self._data}

    def _save(self) -> None:
        with open(CONFIG_PATH, "w") as f:
            json.dump(self._data, f, indent=2)

    # -- public API -----------------------------------------------------

    def get_id(self, symbol: str) -> int | None:
        entry = self._by_symbol.get(symbol)
        return entry.get("instrument_id") if entry else None

    def all_symbols(self) -> list[str]:
        return [d["symbol"] for d in self._data]

    def resolved(self) -> bool:
        return all(d.get("instrument_id") is not None for d in self._data)

    async def resolve_all(self, client) -> None:
        """Populate instrument_id fields using EtoroClient.search_instrument."""
        for entry in self._data:
            if entry.get("instrument_id") is not None:
                continue
            results = await client.search_instrument(entry["symbol"])
            instruments = results.get("instruments", [])
            if instruments:
                entry["instrument_id"] = instruments[0]["instrumentId"]
                self._by_symbol[entry["symbol"]] = entry
        self._save()
