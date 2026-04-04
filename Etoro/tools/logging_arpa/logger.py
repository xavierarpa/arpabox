"""Structured JSONL logger with per-category file rotation."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pydantic import BaseModel


class StructuredLogger:
    """Write structured log entries to per-category JSONL files.

    Directory layout: ``logs/{environment}/{category}/YYYY-MM-DD.jsonl``
    """

    def __init__(self, base_dir: Path, environment: str = "demo"):
        self.base_dir = base_dir / environment
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def log(self, category: str, entry: BaseModel | dict[str, Any]) -> None:
        """Append one JSON line to the appropriate file.

        Parameters
        ----------
        category : subdirectory name (analysis, signals, orders, positions, state, errors)
        entry : a pydantic model or plain dict
        """
        cat_dir = self.base_dir / category
        cat_dir.mkdir(parents=True, exist_ok=True)

        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        path = cat_dir / f"{today}.jsonl"

        if isinstance(entry, BaseModel):
            data = entry.model_dump(mode="json")
        else:
            data = entry
        data.setdefault("_ts", datetime.now(timezone.utc).isoformat())

        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(data, default=str) + "\n")

    def analysis(self, entry: BaseModel | dict) -> None:
        self.log("analysis", entry)

    def signal(self, entry: BaseModel | dict) -> None:
        self.log("signals", entry)

    def order(self, entry: BaseModel | dict) -> None:
        self.log("orders", entry)

    def position(self, entry: BaseModel | dict) -> None:
        self.log("positions", entry)

    def state(self, entry: BaseModel | dict) -> None:
        self.log("state", entry)

    def error(self, entry: BaseModel | dict) -> None:
        self.log("errors", entry)

    def summary(self, entry: BaseModel | dict) -> None:
        self.log("summary", entry)

    def info(self, message: str) -> None:
        self.log("info", {"message": message})
