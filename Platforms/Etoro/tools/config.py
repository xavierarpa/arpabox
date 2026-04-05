"""Configuration loader — merges .env + parameters.json."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

_ROOT = Path(__file__).resolve().parent.parent


@dataclass
class EtoroKeys:
    api_key: str = ""
    user_key_demo: str = ""
    user_key_real: str = ""


@dataclass
class StrategyParams:
    engine_type: str = "box"  # "box", "bubble", "structure"
    swing_lookback: int = 5
    confirm_ratio: float = 0.50
    breakout_buffer_points: float = 0.0
    max_build_bars: int = 200
    min_box_height_points: float = 0.0
    structure_swing_lookback: int = 10
    structure_retrace_mode: str = "last"
    bubble_swing_lookback: int = 1
    bubble_confirm_ratio: float = 0.50
    bubble_max_build_bars: int = 30
    bubble_auto_confirm: bool = True
    fib_levels: list[float] = field(default_factory=lambda: [0.5, 0.618, 0.764])
    risk_pct: float = 0.01
    max_trades_per_day: int = 3
    rejection_wick_ratio: float = 2.0
    rejection_wick_body_ratio: float = 0.6
    zone_tolerance_pct: float = 0.30


@dataclass
class SessionParams:
    london_start: str = "09:00"
    london_end: str = "10:00"
    newyork_start: str = "15:30"
    newyork_end: str = "16:30"
    timezone: str = "Europe/London"


@dataclass
class AgentParams:
    cycle_interval_seconds: int = 300
    environment: str = "demo"
    daily_loss_limit_pct: float = 0.03
    pause_hours_on_limit: int = 24
    llm_base_url: str = "http://localhost:11434"
    llm_model: str = "llama3.1:8b"


@dataclass
class BacktestParams:
    initial_capital: float = 10_000.0
    monte_carlo_iterations: int = 10_000
    walk_forward_train_pct: float = 0.70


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

    params_path = _ROOT / "config" / "parameters.json"
    raw: dict = {}
    if params_path.exists():
        with open(params_path) as f:
            raw = json.load(f)

    strat = StrategyParams(**{k: v for k, v in raw.get("strategy", {}).items() if k in StrategyParams.__dataclass_fields__})
    sess = SessionParams(**{k: v for k, v in raw.get("sessions", {}).items() if k in SessionParams.__dataclass_fields__})
    ag = AgentParams(**{k: v for k, v in raw.get("agent", {}).items() if k in AgentParams.__dataclass_fields__})
    bt = BacktestParams(**{k: v for k, v in raw.get("backtest", {}).items() if k in BacktestParams.__dataclass_fields__})

    instr_path = _ROOT / "config" / "instruments.json"
    instruments: list[dict] = []
    if instr_path.exists():
        with open(instr_path) as f:
            data = json.load(f)
        # Support both [{...}] and {"instruments": [{...}]}
        instruments = data.get("instruments", data) if isinstance(data, dict) else data

    return AppConfig(
        keys=keys,
        strategy=strat,
        sessions=sess,
        agent=ag,
        backtest=bt,
        instruments=instruments,
    )
