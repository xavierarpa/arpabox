"""ArpaBox analysis on any symbol using Yahoo Finance data.

Thin wrapper: downloads candles via yfinance, delegates the full analysis
pipeline (MA500 → Trend → Box → Bubble → Structure → Signals) to
``arpabox.analysis.analyze_candles()``.
"""

from __future__ import annotations

from typing import Sequence

# Re-export core types so existing consumers keep working:
#   from .analyzer import AnalysisResult, BoxSnapshot, SignalSnapshot
from arpabox.analysis import (              # noqa: F401
    AnalysisResult,
    BoxSnapshot,
    SignalSnapshot,
    analyze_candles,
)

from .config import ToolsConfig, load_config, resolve_ticker
from .data import fetch_candles


def analyze(
    symbol: str,
    period: str = "5y",
    cfg: ToolsConfig | None = None,
) -> AnalysisResult:
    """Run full ArpaBox analysis on a symbol.

    Parameters
    ----------
    symbol : instrument name (e.g. "GOLD", "BTC", "EURUSD", "SPX500")
    period : lookback for data download (default 5y)
    cfg : optional config override
    """
    cfg = cfg or load_config()
    ticker = resolve_ticker(symbol)

    try:
        candles = fetch_candles(ticker, period=period, interval="1d")
    except Exception as e:
        r = AnalysisResult(symbol=symbol)
        r.error = f"Data fetch failed: {e}"
        return r

    result = analyze_candles(
        symbol=symbol,
        candles=candles,
        strategy=cfg.strategy,
        ma_period=cfg.ma_period,
    )
    return result


def analyze_multi(
    symbols: Sequence[str],
    period: str = "5y",
    cfg: ToolsConfig | None = None,
) -> list[AnalysisResult]:
    """Analyze multiple symbols sequentially."""
    cfg = cfg or load_config()
    return [analyze(s, period, cfg) for s in symbols]
