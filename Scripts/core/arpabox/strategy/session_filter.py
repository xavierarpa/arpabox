"""Session filter — only allow signals during London / New York sessions.

Modes:
- strict:   solo Londres (09-10 UTC) y NY (15:30-16:30 UTC)
- extended: Londres (07-11 UTC) y NY (13:30-18:00 UTC)
- always:   no aplica filtro, opera 24/7
"""

from __future__ import annotations

from datetime import datetime, time

import zoneinfo

# Strict (default)
_LONDON_START = time(9, 0)
_LONDON_END = time(10, 0)
_NY_START = time(15, 30)
_NY_END = time(16, 30)

# Extended
_LONDON_START_EXT = time(7, 0)
_LONDON_END_EXT = time(11, 0)
_NY_START_EXT = time(13, 30)
_NY_END_EXT = time(18, 0)


def in_trading_session(
    dt: datetime,
    tz_name: str = "Europe/London",
    *,
    session_mode: str = "strict",
    london_start: time = _LONDON_START,
    london_end: time = _LONDON_END,
    ny_start: time = _NY_START,
    ny_end: time = _NY_END,
) -> bool:
    """Return True if *dt* falls inside an active trading session.

    *session_mode* controls the window width:
    - ``strict``  — original narrow windows (default)
    - ``extended`` — wider windows for more flexibility
    - ``always``  — always returns True (24/7)
    """
    if session_mode == "always":
        return True

    tz = zoneinfo.ZoneInfo(tz_name)
    local = dt.astimezone(tz).time()

    if session_mode == "extended":
        london_start = _LONDON_START_EXT
        london_end = _LONDON_END_EXT
        ny_start = _NY_START_EXT
        ny_end = _NY_END_EXT

    if london_start <= local < london_end:
        return True
    if ny_start <= local < ny_end:
        return True
    return False
