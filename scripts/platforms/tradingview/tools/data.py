"""Yahoo Finance data — re-exports from ``arpabox.data.yahoo``.

The canonical implementation now lives in core so any platform can use it.
This module exists for backward compatibility with relative imports.
"""

from arpabox.data.yahoo import (  # noqa: F401
    fetch_candles,
    fetch_candles_range,
    resample_to_4h,
    get_latest_price,
)
