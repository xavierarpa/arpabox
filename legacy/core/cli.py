"""Shared CLI builder for trading platform agents.

Provides the common ``bot`` / ``agent`` subcommands and config-override
logic so each platform only defines its own *AgentClass* and
*run_backtest* function.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from typing import Any, Callable, Coroutine

from arpabox.config import (
    AgentParams,
    BacktestParams,
    SessionParams,
    StrategyParams,
)

# Candle period choices shared across all platforms
PERIOD_CHOICES = [
    "OneMinute", "FiveMinutes", "FifteenMinutes", "ThirtyMinutes",
    "OneHour", "FourHours", "OneDay", "OneWeek",
]


def build_platform_parser(
    platform_name: str,
    *,
    extra_bot_args: Callable[[argparse.ArgumentParser], None] | None = None,
    extra_agent_args: Callable[[argparse.ArgumentParser], None] | None = None,
) -> argparse.ArgumentParser:
    """Build the standard bot/agent CLI for a trading platform.

    Parameters
    ----------
    platform_name : shown in ``--help``
    extra_bot_args : callback to add platform-specific args to the bot sub-parser
    extra_agent_args : callback to add platform-specific args to the agent sub-parser
    """
    parser = argparse.ArgumentParser(description=f"ArpaBox {platform_name} Trading Agent")
    sub = parser.add_subparsers(dest="mode", required=True)

    # --- Bot subcommand ---
    bot_p = sub.add_parser("bot", help="Deterministic bot (no LLM)")
    bot_p.add_argument("env", choices=["backtest", "demo", "real"],
                       help="Execution environment")
    _add_common_args(bot_p)
    if extra_bot_args:
        extra_bot_args(bot_p)

    # --- Agent subcommand ---
    agent_p = sub.add_parser("agent", help="Agent with LLM (Ollama)")
    agent_p.add_argument("env", choices=["analyze", "backtest", "demo", "real"],
                         help="Execution environment (analyze = observe only)")
    _add_common_args(agent_p)
    if extra_agent_args:
        extra_agent_args(agent_p)

    return parser


def _add_common_args(p: argparse.ArgumentParser) -> None:
    """Add arguments shared by both bot and agent sub-parsers."""
    p.add_argument("--period", default="OneHour", choices=PERIOD_CHOICES,
                   help="Candle interval for backtest (default: OneHour)")
    p.add_argument("--count", type=int, default=1000,
                   help="Number of candles to download (max 1000)")
    p.add_argument("--risk-pct", type=float, default=0.01,
                   help="Risk %% per trade (default: 0.01)")
    p.add_argument("--capital", type=float, default=10_000,
                   help="Initial backtest capital (default: 10000)")
    p.add_argument("--max-trades", type=int, default=3,
                   help="Max trades per day (default: 3)")
    p.add_argument("--session", default="always",
                   choices=["strict", "extended", "always"],
                   help="Session filter: strict, extended, always (default)")


def parse_args(parser: argparse.ArgumentParser) -> argparse.Namespace:
    """Parse sys.argv with VS Code space-expansion workaround."""
    raw = sys.argv[1:]
    expanded: list[str] = []
    for a in raw:
        parts = a.split()
        expanded.extend(parts if parts else [])
    return parser.parse_args(expanded)


def apply_config_overrides(cfg: Any, args: argparse.Namespace) -> None:
    """Apply CLI flag values onto config objects.

    Expects ``cfg`` to have: ``strategy``, ``backtest``, ``sessions``, ``agent``.
    """
    cfg.strategy.risk_pct = args.risk_pct
    cfg.strategy.max_trades_per_day = args.max_trades
    cfg.backtest.initial_capital = args.capital
    cfg.sessions.session_mode = args.session
    if args.env in ("demo", "real"):
        cfg.agent.environment = args.env


def run_agent_main(
    *,
    AgentClass: type,
    run_backtest_fn: Callable[..., Coroutine],
    cfg: Any,
    args: argparse.Namespace,
    backtest_kwargs: dict[str, Any] | None = None,
) -> None:
    """Standard main loop: dispatch to backtest, analyze, or live agent.

    Parameters
    ----------
    AgentClass : platform-specific ArpaBoxAgent subclass
    run_backtest_fn : async function(cfg, ...) that runs the backtest
    cfg : AppConfig with loaded keys/strategy/sessions/agent/etc.
    args : parsed CLI args (must have .mode, .env, .period, .count)
    backtest_kwargs : extra kwargs forwarded to run_backtest_fn
    """
    use_llm = args.mode == "agent"
    env = args.env
    extra = backtest_kwargs or {}

    if env == "backtest":
        asyncio.run(run_backtest_fn(cfg, period=args.period,
                                    count=args.count, use_llm=use_llm,
                                    **extra))
    elif env == "analyze":
        agent = AgentClass(cfg, use_llm=True, llm_can_execute=False)
        try:
            asyncio.run(agent.start())
        except KeyboardInterrupt:
            asyncio.run(agent.stop())
    else:
        agent = AgentClass(cfg, use_llm=use_llm, llm_can_execute=use_llm)
        try:
            asyncio.run(agent.start())
        except KeyboardInterrupt:
            asyncio.run(agent.stop())
