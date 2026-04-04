"""Configuration and symbol mappings for TradingView tools.

Maps ArpaBox instrument names to Yahoo Finance tickers.
Reuses strategy parameters from Etoro/config/parameters.json.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

# Resolve project root paths
_HERE = Path(__file__).resolve().parent
_ETORO = _HERE.parent.parent / "Etoro"
_PARAMS_PATH = _ETORO / "config" / "parameters.json"

# Yahoo Finance ticker mappings
SYMBOL_MAP: dict[str, str] = {
    # Commodities
    "GOLD": "GC=F",
    "XAUUSD": "GC=F",
    # Crypto
    "BTC": "BTC-USD",
    "BTCUSD": "BTC-USD",
    "ETH": "ETH-USD",
    "ETHUSD": "ETH-USD",
    "SOL": "SOL-USD",
    "SOLUSD": "SOL-USD",
    # Forex
    "EURUSD": "EURUSD=X",
    "GBPUSD": "GBPUSD=X",
    "USDJPY": "USDJPY=X",
    # Indices
    "SPX500": "^GSPC",
    "US500": "^GSPC",
    "NSDQ100": "^NDX",
    "NAS100": "^NDX",
    "DJI": "^DJI",
    # Stocks (pass-through)
    "AAPL": "AAPL",
    "TSLA": "TSLA",
    "NVDA": "NVDA",
    "MSFT": "MSFT",
    "AMZN": "AMZN",
    "META": "META",
    "GOOG": "GOOG",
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
    "BTC-USD": 1.0,
    "ETH-USD": 1.0,
    "SOL-USD": 1.0,
    "EURUSD=X": 10.0,
    "GBPUSD=X": 10.0,
    "USDJPY=X": 10.0,
    "^GSPC": 1.0,
    "^NDX": 1.0,
    "^DJI": 1.0,
}

# Default watchlist
DEFAULT_WATCHLIST = ["GOLD", "BTC", "ETH", "EURUSD", "GBPUSD", "SPX500", "NSDQ100"]


@dataclass
class ToolsConfig:
    """Merged config for TradingView tools."""
    # Strategy params (loaded from Etoro)
    swing_lookback: int = 5
    confirm_ratio: float = 0.50
    breakout_buffer_points: float = 0.0
    max_build_bars: int = 200
    min_box_height_points: float = 0.0
    fib_levels: list[float] = field(default_factory=lambda: [0.5, 0.618, 0.764])
    risk_pct: float = 0.01
    ma_period: int = 500
    # Backtest
    initial_capital: float = 10_000.0
    mc_iterations: int = 10_000
    # LLM
    llm_base_url: str = "http://localhost:11434"
    llm_model: str = "llama3.1:8b"
    llm_min_confidence: float = 0.6


def load_config() -> ToolsConfig:
    """Load config from Etoro parameters.json if available, else defaults."""
    cfg = ToolsConfig()
    if _PARAMS_PATH.exists():
        with open(_PARAMS_PATH) as f:
            data = json.load(f)
        s = data.get("strategy", {})
        cfg.swing_lookback = s.get("swing_lookback", cfg.swing_lookback)
        cfg.confirm_ratio = s.get("confirm_ratio", cfg.confirm_ratio)
        cfg.breakout_buffer_points = s.get("breakout_buffer_points", cfg.breakout_buffer_points)
        cfg.max_build_bars = s.get("max_build_bars", cfg.max_build_bars)
        cfg.min_box_height_points = s.get("min_box_height_points", cfg.min_box_height_points)
        cfg.fib_levels = s.get("fib_levels", cfg.fib_levels)
        cfg.risk_pct = s.get("risk_pct", cfg.risk_pct)
        bt = data.get("backtest", {})
        cfg.initial_capital = bt.get("initial_capital", cfg.initial_capital)
        cfg.mc_iterations = bt.get("mc_iterations", cfg.mc_iterations)
        a = data.get("agent", {})
        cfg.llm_base_url = a.get("llm_base_url", cfg.llm_base_url)
        cfg.llm_model = a.get("llm_model", cfg.llm_model)
    return cfg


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
