"""Shared platform config loader.

Each platform defines its own *Keys* dataclass and a ``load_keys()``
function.  The boilerplate of loading ``.env``, calling
``load_params_and_instruments()``, and assembling an ``AppConfig`` is
handled here.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import TypeVar

from dotenv import load_dotenv

from arpabox.config import (
    AgentParams,
    BacktestParams,
    SessionParams,
    StrategyParams,
    load_params_and_instruments,
)

K = TypeVar("K")


@dataclass
class AppConfigBase:
    """Base config shared by all trading platforms.

    Platforms can subclass to add ``keys`` with their own Keys type, or
    use ``GenericAppConfig`` directly.
    """
    strategy: StrategyParams = field(default_factory=StrategyParams)
    sessions: SessionParams = field(default_factory=SessionParams)
    agent: AgentParams = field(default_factory=AgentParams)
    backtest: BacktestParams = field(default_factory=BacktestParams)
    instruments: list[dict] = field(default_factory=list)


def load_platform_config(
    root: Path,
    env_file: Path | None = None,
) -> tuple[StrategyParams, SessionParams, AgentParams, BacktestParams, list[dict], dict]:
    """Load .env + parameters.json + instruments.json from a platform root.

    Returns the five common config components plus a dict of extra keys
    from parameters.json (e.g. ``mt5``).  The caller is responsible for
    building the platform-specific *Keys* from ``os.getenv()`` after this call.
    """
    env_path = env_file or root / "config" / ".env"
    if env_path.exists():
        load_dotenv(env_path)

    return load_params_and_instruments(root)
