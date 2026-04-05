"""Scheduler — periodic cycle runner."""

from __future__ import annotations

import asyncio
from typing import Callable, Coroutine


class Scheduler:
    """Run a coroutine every N seconds until stopped."""

    def __init__(self, interval: int = 300):
        self.interval = interval
        self._running = False

    async def start(self, cycle_fn: Callable[[], Coroutine]) -> None:
        """Run *cycle_fn* repeatedly with *interval* seconds between runs."""
        self._running = True
        while self._running:
            await cycle_fn()
            await asyncio.sleep(self.interval)

    def stop(self) -> None:
        self._running = False
