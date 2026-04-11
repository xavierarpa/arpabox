"""Configuration loader — merges .env + parameters.json for MetaTrader 5."""

from __future__ import annotations

import json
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
class MT5Keys:
    account: int | None = None
    password: str = ""
    server: str = ""
    path: str = ""


@dataclass
class AppConfig:
    keys: MT5Keys = field(default_factory=MT5Keys)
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

    # MT5 credentials from .env or parameters.json
    raw_account = os.getenv("MT5_ACCOUNT", "")
    keys = MT5Keys(
        account=int(raw_account) if raw_account.strip() else None,
        password=os.getenv("MT5_PASSWORD", ""),
        server=os.getenv("MT5_SERVER", ""),
        path=os.getenv("MT5_PATH", ""),
    )

    strat, sess, ag, bt, instruments = load_params_and_instruments(_ROOT)

    # MT5 settings from parameters.json (fallback)
    params_path = _ROOT / "config" / "parameters.json"
    if params_path.exists():
        with open(params_path) as f:
            raw = json.load(f)
        mt5_cfg = raw.get("mt5", {})
        if not keys.account and mt5_cfg.get("account"):
            keys.account = mt5_cfg["account"]
        if not keys.password and mt5_cfg.get("password"):
            keys.password = mt5_cfg["password"]
        if not keys.server and mt5_cfg.get("server"):
            keys.server = mt5_cfg["server"]
        if not keys.path and mt5_cfg.get("path"):
            keys.path = mt5_cfg["path"]

    return AppConfig(
        keys=keys,
        strategy=strat,
        sessions=sess,
        agent=ag,
        backtest=bt,
        instruments=instruments,
    )
