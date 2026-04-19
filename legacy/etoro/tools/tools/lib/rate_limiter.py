"""Rate limiter with sliding window for eToro API compliance."""

from __future__ import annotations

import asyncio
import time
from collections import deque


class RateLimiter:
    """Sliding-window rate limiter.

    eToro limits:
        - GET  (read):  60 requests / 60 s
        - POST/DELETE (write): 20 requests / 60 s
    """

    def __init__(self, max_requests: int, window_seconds: float = 60.0):
        self.max_requests = max_requests
        self.window = window_seconds
        self._timestamps: deque[float] = deque()
        self._lock = asyncio.Lock()

    async def acquire(self) -> None:
        async with self._lock:
            now = time.monotonic()
            # Purge expired
            while self._timestamps and now - self._timestamps[0] >= self.window:
                self._timestamps.popleft()
            if len(self._timestamps) >= self.max_requests:
                sleep_for = self.window - (now - self._timestamps[0])
                if sleep_for > 0:
                    await asyncio.sleep(sleep_for)
                self._timestamps.popleft()
            self._timestamps.append(time.monotonic())
