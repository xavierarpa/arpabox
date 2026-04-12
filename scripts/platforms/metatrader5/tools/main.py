"""ArpaBox MetaTrader 5 Trading Agent — main entry point.

Usage:
    # Bot (deterministic, no LLM):
    python -m tools bot backtest                   # offline backtest
    python -m tools bot demo                       # trade on demo
    python -m tools bot real                       # trade on real

    # Agent (with LLM):
    python -m tools agent analyze                  # analyze only, no trading
    python -m tools agent backtest                 # backtest with LLM commentary
    python -m tools agent demo                     # trade on demo if LLM approves
    python -m tools agent real                     # trade on real if LLM approves
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

# --- project root (MetaTrader 5/) ---
_ROOT = Path(__file__).resolve().parent.parent
# --- logs root (arpabox/logs/metatrader5/) ---
_LOGS = _ROOT.parent.parent.parent / "logs" / "metatrader5"

from .config import AppConfig, load_config
from .execution.order_manager import OrderManager
from .execution.position_manager import PositionManager
from .lib.mt5_client import MT5Client

from arpabox.agent import ArpaBoxAgentBase
from arpabox.execution.base import OpenPosition
from arpabox.execution.portfolio_tracker import PortfolioTracker
from arpabox.logging_arpa.logger import StructuredLogger
from arpabox.safeguards import Safeguards
from arpabox.strategy.types import Candle
from arpabox.strategy.signals import Signal
from arpabox.llm_bridge import LLMBridge


# ---------------------------------------------------------------------------
# Agent class (thin subclass)
# ---------------------------------------------------------------------------


class ArpaBoxAgent(ArpaBoxAgentBase):
    """MT5-specific implementation of the ArpaBox trading agent."""

    def __init__(self, cfg: AppConfig, use_llm: bool = False, llm_can_execute: bool = False):
        env = cfg.agent.environment

        self.client = MT5Client(
            account=cfg.keys.account,
            password=cfg.keys.password,
            server=cfg.keys.server,
            path=cfg.keys.path or None,
        )

        self.logger = StructuredLogger(_LOGS, env)
        self.tracker = PortfolioTracker(
            initial_capital=cfg.backtest.initial_capital,
            capital=cfg.backtest.initial_capital,
            max_trades_per_day=cfg.strategy.max_trades_per_day,
            daily_loss_limit_pct=cfg.agent.daily_loss_limit_pct,
        )
        self.orders = OrderManager(self.client, self.logger)
        self.positions = PositionManager(self.client, self.logger)
        self.safeguards = Safeguards(self.tracker, self.logger, cfg.agent.pause_hours_on_limit)

        super().__init__(
            strategy=cfg.strategy,
            sessions=cfg.sessions,
            agent=cfg.agent,
            backtest=cfg.backtest,
            instruments=cfg.instruments,
            logs_root=_LOGS,
            use_llm=use_llm,
            llm_can_execute=llm_can_execute,
        )

    # -- platform hooks --------------------------------------------------

    async def _init_platform(self) -> None:
        await self.client.initialize()
        await self.client.login()
        # Sync capital from account
        account = await self.client.get_account_info()
        real_balance = account.get("balance", self.tracker.initial_capital)
        self.tracker.capital = real_balance
        self.tracker.initial_capital = real_balance
        print(f"[MT5] Account: {account.get('login', '?')} | "
              f"Server: {account.get('server', '?')} | "
              f"Balance: {real_balance:.2f} {account.get('currency', 'USD')}")

    async def _shutdown_platform(self) -> None:
        await self.client.close()

    async def _get_candles(self, symbol: str, interval: str, count: int) -> list[Candle]:
        raw = await self.client.get_candles(symbol, interval, count)
        return _parse_candles(raw)

    def _resolve_symbol(self, instr: dict) -> str:
        return instr["symbol"]

    async def _place_market(self, signal: Signal, symbol: str, lot: float, instr: dict) -> Any | None:
        return await self.orders.place_market_order(signal, symbol, lot)

    async def _place_limits(self, orders: list, symbol: str, instr: dict) -> list[Any]:
        return await self.orders.place_limit_orders(orders, symbol)


# ---------------------------------------------------------------------------
# Candle parsing helper (MT5 flat list format)
# ---------------------------------------------------------------------------


def _parse_candles(raw: list[dict]) -> list[Candle]:
    candles: list[Candle] = []
    for r in raw:
        candles.append(Candle(
            timestamp=str(r.get("timestamp", "")),
            open=float(r.get("open", 0)),
            high=float(r.get("high", 0)),
            low=float(r.get("low", 0)),
            close=float(r.get("close", 0)),
            volume=float(r.get("volume", 0) or 0),
        ))
    return candles


# ---------------------------------------------------------------------------
# Backtest runner (MT5 data download + shared pipeline)
# ---------------------------------------------------------------------------


async def run_backtest(cfg: AppConfig, period: str = "OneHour", count: int = 1000,
                       use_llm: bool = False) -> None:
    from .backtest.data_downloader import download_candles, parse_candles
    from arpabox.backtest.runner import run_backtest_pipeline

    client = MT5Client(
        account=cfg.keys.account,
        password=cfg.keys.password,
        server=cfg.keys.server,
        path=cfg.keys.path or None,
    )
    await client.initialize()
    await client.login()

    llm: LLMBridge | None = None
    if use_llm:
        llm = LLMBridge(base_url=cfg.agent.llm_base_url, model=cfg.agent.llm_model)
        ok = await llm.is_available()
        print(f"[ArpaBox] Backtest mode: {'agent' if use_llm else 'bot'} | LLM: {'connected' if ok else 'NOT available'}")
        if not ok:
            print("[ArpaBox] LLM not reachable. Agent backtest requires a running LLM. Exiting.")
            await client.close()
            return
    else:
        print(f"[ArpaBox] Backtest mode: bot")

    # Download candles for each instrument
    instruments_candles: dict[str, list] = {}
    instruments_config: dict[str, dict] = {}
    for instr in cfg.instruments:
        symbol = instr["symbol"]
        info = await client.get_symbol_info(symbol)
        if info is None:
            print(f"[SKIP] {symbol} — not available in MT5 terminal")
            continue
        raw = await download_candles(client, symbol, period=period, count=count)
        instruments_candles[symbol] = parse_candles(raw)
        instruments_config[symbol] = instr

    await client.close()

    run_ts = datetime.now().strftime("%Y-%m-%d_%H%M")
    run_dir = _LOGS / "backtest" / f"{run_ts}_{period}"

    await run_backtest_pipeline(
        instruments_candles=instruments_candles,
        instruments_config=instruments_config,
        strategy=cfg.strategy,
        backtest=cfg.backtest,
        run_dir=run_dir,
        period=period,
        count=count,
        llm=llm,
    )


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main() -> None:
    parser = argparse.ArgumentParser(description="ArpaBox MetaTrader 5 Trading Agent")
    sub = parser.add_subparsers(dest="mode", required=True)

    # --- Bot subcommand ---
    bot_p = sub.add_parser("bot", help="Deterministic bot (no LLM)")
    bot_p.add_argument("env", choices=["backtest", "demo", "real"],
                       help="Execution environment")
    bot_p.add_argument("--period", default="OneHour",
                       choices=["OneMinute", "FiveMinutes", "FifteenMinutes",
                                "ThirtyMinutes", "OneHour", "FourHours", "OneDay", "OneWeek"],
                       help="Candle interval for backtest (default: OneHour)")
    bot_p.add_argument("--count", type=int, default=1000,
                       help="Number of candles to download")
    bot_p.add_argument("--risk-pct", type=float, default=0.01,
                       help="Risk %% per trade (default: 0.01)")
    bot_p.add_argument("--capital", type=float, default=10_000,
                       help="Initial backtest capital (default: 10000)")
    bot_p.add_argument("--max-trades", type=int, default=3,
                       help="Max trades per day (default: 3)")
    bot_p.add_argument("--session", default="always",
                       choices=["strict", "extended", "always"],
                       help="Session filter: strict, extended, always (default)")
    agent_p = sub.add_parser("agent", help="Agent with LLM (Ollama)")
    agent_p.add_argument("env", choices=["analyze", "backtest", "demo", "real"],
                         help="Execution environment (analyze = observe only)")
    agent_p.add_argument("--period", default="OneHour",
                         choices=["OneMinute", "FiveMinutes", "FifteenMinutes",
                                  "ThirtyMinutes", "OneHour", "FourHours", "OneDay", "OneWeek"],
                         help="Candle interval for backtest (default: OneHour)")
    agent_p.add_argument("--count", type=int, default=1000,
                         help="Number of candles to download")
    agent_p.add_argument("--risk-pct", type=float, default=0.01,
                       help="Risk %% per trade (default: 0.01)")
    agent_p.add_argument("--capital", type=float, default=10_000,
                       help="Initial backtest capital (default: 10000)")
    agent_p.add_argument("--max-trades", type=int, default=3,
                       help="Max trades per day (default: 3)")
    agent_p.add_argument("--session", default="always",
                       choices=["strict", "extended", "always"],
                       help="Session filter: strict, extended, always (default)")
    raw = sys.argv[1:]
    expanded = []
    for a in raw:
        parts = a.split()
        expanded.extend(parts if parts else [])
    args = parser.parse_args(expanded)
    cfg = load_config()

    use_llm = args.mode == "agent"
    env = args.env

    # CLI overrides
    cfg.strategy.risk_pct = args.risk_pct
    cfg.strategy.max_trades_per_day = args.max_trades
    cfg.backtest.initial_capital = args.capital
    cfg.sessions.session_mode = args.session
    if env in ("demo", "real"):
        cfg.agent.environment = env

    if env == "backtest":
        asyncio.run(run_backtest(cfg, period=args.period,
                                 count=args.count, use_llm=use_llm))
    elif env == "analyze":
        agent = ArpaBoxAgent(cfg, use_llm=True, llm_can_execute=False)
        try:
            asyncio.run(agent.start())
        except KeyboardInterrupt:
            asyncio.run(agent.stop())
    else:
        agent = ArpaBoxAgent(cfg, use_llm=use_llm, llm_can_execute=use_llm)
        try:
            asyncio.run(agent.start())
        except KeyboardInterrupt:
            asyncio.run(agent.stop())


if __name__ == "__main__":
    main()
