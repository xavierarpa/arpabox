"""Configuration for TradingView analysis tools.

Yahoo Finance symbol mappings live in ``arpabox.data.yahoo``.
Re-exported here for backward compatibility.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from arpabox.config import (
    StrategyParams,
    BacktestParams,
    load_params_and_instruments,
)

# Re-export Yahoo-specific symbols from core for backward compat
from arpabox.data.yahoo import (  # noqa: F401
    DEFAULT_WATCHLIST,
    INTERVALS,
    POINT_VALUES,
    SYMBOL_MAP,
    get_point_value,
    resolve_ticker,
)

_HERE = Path(__file__).resolve().parent
_ETORO = _HERE.parent.parent / "etoro"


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
