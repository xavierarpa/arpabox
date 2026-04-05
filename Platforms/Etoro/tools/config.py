"""Configuration loader — merges .env + parameters.json (Etoro)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

from arpabox.config import (
    AgentParams,
    BacktestParams,
    SessionParams,
    StrategyParams,
    load_params_and_instruments,
)

_ROOT = Path(__file__).resolve().parent.parent


@dataclass
class EtoroKeys:
    api_key: str = ""
    user_key_demo: str = ""
    user_key_real: str = ""


@dataclass
class AppConfig:
    keys: EtoroKeys = field(default_factory=EtoroKeys)
    strategy: StrategyParams = field(default_factory=StrategyParams)
    sessions: SessionParams = field(default_factory=SessionParams)
    agent: AgentParams = field(default_factory=AgentParams)
    backtest: BacktestParams = field(default_factory=BacktestParams)
    instruments: list[dict] = field(default_factory=list)


def load_config(env_file: Path | None = None) -> AppConfig:
    """Load .env secrets + config/parameters.json + config/instruments.json."""
    env_path = env_file or _ROOT / "config" / ".env"
    if env_path.exists():
        load_dotenv(env_path)

    keys = EtoroKeys(
        api_key=os.getenv("ETORO_API_KEY", ""),
        user_key_demo=os.getenv("ETORO_USER_KEY_DEMO", ""),
        user_key_real=os.getenv("ETORO_USER_KEY_REAL", ""),
    )

    strat, sess, ag, bt, instruments = load_params_and_instruments(_ROOT)

    return AppConfig(
        keys=keys,
        strategy=strat,
        sessions=sess,
        agent=ag,
        backtest=bt,
        instruments=instruments,
    )
