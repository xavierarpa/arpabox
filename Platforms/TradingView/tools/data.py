"""Yahoo Finance data fetcher → ArpaBox Candle objects.

Provides OHLCV data for any symbol without API keys.
Supports resampling (e.g. 1h → 4h) for multi-timeframe analysis.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Sequence

import yfinance as yf
import pandas as pd

# Add Etoro to path so we can import strategy modules
_ETORO = Path(__file__).resolve().parent.parent.parent / "Etoro" / "tools"
if str(_ETORO) not in sys.path:
    sys.path.insert(0, str(_ETORO))

from strategy.box_engine import Candle  # noqa: E402


def fetch_candles(
    ticker: str,
    period: str = "2y",
    interval: str = "1d",
) -> list[Candle]:
    """Download OHLCV from Yahoo Finance and return Candle objects.

    Parameters
    ----------
    ticker : Yahoo Finance ticker (e.g. "GC=F", "BTC-USD", "^GSPC")
    period : lookback (1d, 5d, 1mo, 3mo, 6mo, 1y, 2y, 5y, 10y, max)
    interval : bar size (1m, 2m, 5m, 15m, 30m, 60m, 90m, 1h, 1d, 5d, 1wk, 1mo)
    """
    data = yf.download(ticker, period=period, interval=interval, progress=False)
    if data.empty:
        return []
    return _df_to_candles(data)


def fetch_candles_range(
    ticker: str,
    start: str,
    end: str,
    interval: str = "1d",
) -> list[Candle]:
    """Download candles for a specific date range.

    Parameters
    ----------
    start, end : date strings "YYYY-MM-DD"
    """
    data = yf.download(ticker, start=start, end=end, interval=interval, progress=False)
    if data.empty:
        return []
    return _df_to_candles(data)


def resample_to_4h(candles_1h: list[Candle]) -> list[Candle]:
    """Resample 1h candles to 4h bars."""
    if not candles_1h:
        return []

    df = pd.DataFrame([
        {"timestamp": c.timestamp, "open": c.open, "high": c.high,
         "low": c.low, "close": c.close, "volume": c.volume}
        for c in candles_1h
    ])
    df["timestamp"] = pd.to_datetime(df["timestamp"])
    df = df.set_index("timestamp")

    resampled = df.resample("4h").agg({
        "open": "first",
        "high": "max",
        "low": "min",
        "close": "last",
        "volume": "sum",
    }).dropna()

    return [
        Candle(
            timestamp=str(ts),
            open=float(row["open"]),
            high=float(row["high"]),
            low=float(row["low"]),
            close=float(row["close"]),
            volume=float(row["volume"]),
        )
        for ts, row in resampled.iterrows()
    ]


def get_latest_price(ticker: str) -> dict | None:
    """Quick quote: last price, change, 52w high/low."""
    t = yf.Ticker(ticker)
    info = t.fast_info
    try:
        return {
            "ticker": ticker,
            "last_price": info.last_price,
            "previous_close": info.previous_close,
            "change_pct": ((info.last_price - info.previous_close) / info.previous_close * 100)
            if info.previous_close else 0.0,
            "day_high": info.day_high,
            "day_low": info.day_low,
            "year_high": info.year_high,
            "year_low": info.year_low,
            "market_cap": getattr(info, "market_cap", None),
        }
    except Exception:
        return None


def _df_to_candles(df: pd.DataFrame) -> list[Candle]:
    """Convert a yfinance DataFrame to Candle list."""
    # yfinance may return MultiIndex columns for single ticker
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.droplevel(1)

    candles = []
    for ts, row in df.iterrows():
        candles.append(Candle(
            timestamp=str(ts),
            open=float(row["Open"]),
            high=float(row["High"]),
            low=float(row["Low"]),
            close=float(row["Close"]),
            volume=float(row.get("Volume", 0) or 0),
        ))
    return candles
