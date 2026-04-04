"""Session filter — only allow signals during London / New York sessions."""

from __future__ import annotations

from datetime import datetime, time

import zoneinfo

_LONDON_START = time(9, 0)
_LONDON_END = time(10, 0)
_NY_START = time(15, 30)
_NY_END = time(16, 30)


def in_trading_session(
    dt: datetime,
    tz_name: str = "Europe/London",
    *,
    london_start: time = _LONDON_START,
    london_end: time = _LONDON_END,
    ny_start: time = _NY_START,
    ny_end: time = _NY_END,
) -> bool:
    """Return True if *dt* falls inside the London or New York session.

    The comparison is done in *tz_name* timezone (default Europe/London).
    """
    tz = zoneinfo.ZoneInfo(tz_name)
    local = dt.astimezone(tz).time()
    if london_start <= local < london_end:
        return True
    if ny_start <= local < ny_end:
        return True
    return False
