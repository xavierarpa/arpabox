"""Yahoo Finance data fetcher → ArpaBox Candle objects.

Provides OHLCV data for any symbol without API keys.
Supports resampling (e.g. 1h → 4h) for multi-timeframe analysis.
Includes symbol mapping (ArpaBox names → Yahoo tickers).
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import yfinance as yf

from arpabox.strategy.types import Candle

# ── Symbol Mapping ──────────────────────────────────────────────────────

SYMBOL_MAP: dict[str, str] = {
    # Commodities
    "GOLD": "GC=F",
    "XAUUSD": "GC=F",
    "SILVER": "SI=F",
    "XAGUSD": "SI=F",
    "OIL": "CL=F",
    "WTI": "CL=F",
    "NATGAS": "NG=F",
    "COPPER": "HG=F",
    # Crypto
    "BTC": "BTC-USD",
    "BTCUSD": "BTC-USD",
    "ETH": "ETH-USD",
    "ETHUSD": "ETH-USD",
    "SOL": "SOL-USD",
    "SOLUSD": "SOL-USD",
    "XRP": "XRP-USD",
    "XRPUSD": "XRP-USD",
    "BNB": "BNB-USD",
    "BNBUSD": "BNB-USD",
    "ADA": "ADA-USD",
    "ADAUSD": "ADA-USD",
    # Forex
    "EURUSD": "EURUSD=X",
    "GBPUSD": "GBPUSD=X",
    "USDJPY": "JPY=X",
    "AUDUSD": "AUDUSD=X",
    "USDCAD": "CAD=X",
    "USDCHF": "CHF=X",
    "NZDUSD": "NZDUSD=X",
    # Indices
    "SPX500": "^GSPC",
    "US500": "^GSPC",
    "NSDQ100": "^NDX",
    "NAS100": "^NDX",
    "DJI": "^DJI",
    "US30": "^DJI",
    "DAX": "^GDAXI",
    "GER40": "^GDAXI",
    # Stocks (pass-through)
    "AAPL": "AAPL",
    "MSFT": "MSFT",
    "NVDA": "NVDA",
    "AMZN": "AMZN",
    "GOOG": "GOOG",
    "META": "META",
    "TSLA": "TSLA",
}

INTERVALS = {
    "1h": "1h",
    "4h": "1h",  # fetch 1h then resample
    "1d": "1d",
    "1wk": "1wk",
}

POINT_VALUES: dict[str, float] = {
    "GC=F": 1.0,
    "SI=F": 1.0,
    "CL=F": 1.0,
    "NG=F": 1.0,
    "HG=F": 1.0,
    "BTC-USD": 1.0,
    "ETH-USD": 1.0,
    "SOL-USD": 1.0,
    "XRP-USD": 1.0,
    "BNB-USD": 1.0,
    "ADA-USD": 1.0,
    "EURUSD=X": 10.0,
    "GBPUSD=X": 10.0,
    "JPY=X": 10.0,
    "AUDUSD=X": 10.0,
    "CAD=X": 10.0,
    "CHF=X": 10.0,
    "NZDUSD=X": 10.0,
    "^GSPC": 1.0,
    "^NDX": 1.0,
    "^DJI": 1.0,
    "^GDAXI": 1.0,
}

DEFAULT_WATCHLIST = ["GOLD", "BTC", "ETH", "EURUSD", "GBPUSD", "SPX500", "NSDQ100"]


# ── Symbol Resolution ───────────────────────────────────────────────────


def resolve_ticker(symbol: str) -> str:
    """Convert user symbol to Yahoo Finance ticker."""
    upper = symbol.upper().replace(" ", "")
    if upper in SYMBOL_MAP:
        return SYMBOL_MAP[upper]
    return symbol


def get_point_value(ticker: str) -> float:
    """Get point value for position sizing."""
    return POINT_VALUES.get(ticker, 1.0)


# ── Data Fetching ───────────────────────────────────────────────────────


def fetch_candles(
    ticker: str,
    period: str = "2y",
    interval: str = "1d",
) -> list[Candle]:
    """Download OHLCV from Yahoo Finance and return Candle objects."""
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
    """Download candles for a specific date range."""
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


# ── Internal ────────────────────────────────────────────────────────────


def _df_to_candles(df: pd.DataFrame) -> list[Candle]:
    """Convert a yfinance DataFrame to Candle list."""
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
