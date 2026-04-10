"""Configuration and symbol mappings for TradingView tools.

Maps ArpaBox instrument names to Yahoo Finance tickers.
Reuses strategy parameters via core ``load_params_and_instruments``.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from arpabox.config import (
    StrategyParams,
    BacktestParams,
    AgentParams,
    load_params_and_instruments,
)

# Resolve project root paths
_HERE = Path(__file__).resolve().parent
_ETORO = _HERE.parent.parent / "Etoro"

# Yahoo Finance ticker mappings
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

# Intervals that Yahoo supports, mapped to our labels
INTERVALS = {
    "1h": "1h",
    "4h": "1h",       # fetch 1h then resample
    "1d": "1d",
    "1wk": "1wk",
}

# Point values per asset type (for lot sizing)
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

# Default watchlist
DEFAULT_WATCHLIST = ["GOLD", "BTC", "ETH", "EURUSD", "GBPUSD", "SPX500", "NSDQ100"]


@dataclass
class ToolsConfig:
    """Merged config for TradingView tools."""
    strategy: StrategyParams = field(default_factory=StrategyParams)
    backtest: BacktestParams = field(default_factory=BacktestParams)
    # TV-specific
    ma_period: int = 500
    llm_base_url: str = "http://localhost:11434"
    llm_model: str = "llama3.1:8b"
    llm_min_confidence: float = 0.6


def load_config() -> ToolsConfig:
    """Load config from Etoro parameters.json via core loader, else defaults."""
    try:
        strategy, _session, agent, backtest, _instruments = load_params_and_instruments(_ETORO)
    except Exception:
        return ToolsConfig()

    return ToolsConfig(
        strategy=strategy,
        backtest=backtest,
        llm_base_url=agent.llm_base_url,
        llm_model=agent.llm_model,
    )


def resolve_ticker(symbol: str) -> str:
    """Convert user symbol to Yahoo Finance ticker."""
    upper = symbol.upper().replace(" ", "")
    if upper in SYMBOL_MAP:
        return SYMBOL_MAP[upper]
    # If already a valid Yahoo ticker (e.g. AAPL, ^GSPC), pass through
    return symbol


def get_point_value(ticker: str) -> float:
    """Get point value for position sizing."""
    return POINT_VALUES.get(ticker, 1.0)
