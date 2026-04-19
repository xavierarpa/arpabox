"""Shared configuration dataclasses and loader helpers.

Platform-specific modules define their own *Keys* dataclass and
``load_config()`` function, but reuse these common parameter classes.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class StrategyParams:
    fib_levels: list[float] = field(default_factory=lambda: [0.5, 0.618, 0.764])
    risk_pct: float = 0.01
    max_trades_per_day: int = 3
    zone_tolerance_pct: float = 0.30


@dataclass
class SessionParams:
    london_start: str = "09:00"
    london_end: str = "10:00"
    newyork_start: str = "15:30"
    newyork_end: str = "16:30"
    timezone: str = "Europe/London"
    session_mode: str = "strict"  # "strict" | "extended" | "always"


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


_DEFAULTS_PATH = Path(__file__).resolve().parent / "defaults" / "parameters.json"

_KNOWN_PARAM_KEYS = {"strategy", "sessions", "agent", "backtest"}


def load_params_and_instruments(
    root: Path,
) -> tuple[StrategyParams, SessionParams, AgentParams, BacktestParams, list[dict], dict]:
    """Load parameters.json + instruments.json from ``root / config /``.

    Core defaults from ``arpabox/defaults/parameters.json`` are loaded first,
    then platform-specific ``root/config/parameters.json`` overlays on top.

    Returns (strategy, sessions, agent, backtest, instruments, extras).
    ``extras`` contains any top-level keys not consumed (e.g. ``mt5``).
    """
    # 1. Core defaults
    raw: dict = {}
    if _DEFAULTS_PATH.exists():
        with open(_DEFAULTS_PATH) as f:
            raw = json.load(f)

    # 2. Platform overrides
    params_path = root / "config" / "parameters.json"
    if params_path.exists():
        with open(params_path) as f:
            platform = json.load(f)
        for key, val in platform.items():
            if key in raw and isinstance(raw[key], dict) and isinstance(val, dict):
                raw[key].update(val)
            else:
                raw[key] = val

    strat = StrategyParams(**{k: v for k, v in raw.get("strategy", {}).items()
                              if k in StrategyParams.__dataclass_fields__})
    sess = SessionParams(**{k: v for k, v in raw.get("sessions", {}).items()
                            if k in SessionParams.__dataclass_fields__})
    ag = AgentParams(**{k: v for k, v in raw.get("agent", {}).items()
                        if k in AgentParams.__dataclass_fields__})
    bt = BacktestParams(**{k: v for k, v in raw.get("backtest", {}).items()
                           if k in BacktestParams.__dataclass_fields__})

    extras = {k: v for k, v in raw.items() if k not in _KNOWN_PARAM_KEYS}

    instr_path = root / "config" / "instruments.json"
    instruments: list[dict] = []
    if instr_path.exists():
        with open(instr_path) as f:
            data = json.load(f)
        instruments = data.get("instruments", data) if isinstance(data, dict) else data

    return strat, sess, ag, bt, instruments, extras
