"""Resolve symbol names to eToro instrumentIds and cache locally."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

CONFIG_PATH = Path(__file__).resolve().parent.parent.parent / "config" / "instruments.json"


class InstrumentCache:
    """In-memory cache backed by config/instruments.json."""

    def __init__(self):
        self._data: list[dict[str, Any]] = []
        self._by_symbol: dict[str, dict] = {}
        self._load()

    def _load(self) -> None:
        if CONFIG_PATH.exists():
            with open(CONFIG_PATH, "r") as f:
                raw = json.load(f)
            # Support both [{...}] and {"instruments": [{...}]}
            self._data = raw.get("instruments", raw) if isinstance(raw, dict) else raw
            self._by_symbol = {d["symbol"]: d for d in self._data}

    def _save(self) -> None:
        # Preserve the wrapper structure
        if CONFIG_PATH.exists():
            with open(CONFIG_PATH, "r") as f:
                raw = json.load(f)
        else:
            raw = {}
        if isinstance(raw, dict) and "instruments" in raw:
            raw["instruments"] = self._data
            out = raw
        else:
            out = self._data
        with open(CONFIG_PATH, "w") as f:
            json.dump(out, f, indent=2)

    # -- public API -----------------------------------------------------

    def get_id(self, symbol: str) -> int | None:
        entry = self._by_symbol.get(symbol)
        return entry.get("instrument_id") if entry else None

    def all_symbols(self) -> list[str]:
        return [d["symbol"] for d in self._data]

    def resolved(self, symbols: list[str] | None = None) -> bool:
        entries = self._data if symbols is None else [d for d in self._data if d["symbol"] in set(symbols)]
        return all(d.get("instrument_id") is not None for d in entries)

    async def resolve_all(self, client, symbols: list[str] | None = None) -> None:
        """Populate instrument_id fields using EtoroClient.search_instrument.

        If *symbols* is passed, only resolves those symbols.
        """
        entries = self._data if symbols is None else [d for d in self._data if d["symbol"] in set(symbols)]
        for entry in entries:
            if entry.get("instrument_id") is not None:
                continue
            # Try with the symbol first, then with the alias
            search_terms = [entry["symbol"]]
            if entry.get("alias") and entry["alias"] != entry["symbol"]:
                search_terms.append(entry["alias"])
            resolved = False
            for term in search_terms:
                results = await client.search_instrument(term)
                instruments = results.get("instruments", [])
                if instruments:
                    entry["instrument_id"] = instruments[0]["instrumentId"]
                    self._by_symbol[entry["symbol"]] = entry
                    print(f"[RESOLVE] {entry['symbol']} → id {entry['instrument_id']}")
                    resolved = True
                    break
            if not resolved:
                print(f"[RESOLVE] {entry['symbol']} — not found on eToro")
        self._save()
