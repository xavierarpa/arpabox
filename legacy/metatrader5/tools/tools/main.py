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
from arpabox.cli import (
    apply_config_overrides,
    build_platform_parser,
    parse_args,
    run_agent_main,
)
from arpabox.execution.portfolio_tracker import PortfolioTracker
from arpabox.logging_arpa.logger import StructuredLogger
from arpabox.safeguards import Safeguards
from arpabox.strategy.types import Candle
from arpabox.strategy.signals import Signal
from arpabox.llm_bridge import LLMBridge, setup_backtest_llm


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
        from arpabox.backtest.candle_parser import parse_candles
        raw = await self.client.get_candles(symbol, interval, count)
        return parse_candles(raw)

    def _resolve_symbol(self, instr: dict) -> str:
        return instr["symbol"]

    async def _place_market(self, signal: Signal, symbol: str, lot: float, instr: dict) -> Any | None:
        return await self.orders.place_market_order(signal, symbol, lot)

    async def _place_limits(self, orders: list, symbol: str, instr: dict) -> list[Any]:
        return await self.orders.place_limit_orders(orders, symbol)


# ---------------------------------------------------------------------------
# Backtest runner (MT5 data download + shared pipeline)
# ---------------------------------------------------------------------------


async def run_backtest(cfg: AppConfig, period: str = "OneHour", count: int = 1000,
                       use_llm: bool = False) -> None:
    from .backtest.data_downloader import download_candles
    from arpabox.backtest.candle_parser import parse_candles
    from arpabox.backtest.runner import run_backtest_pipeline

    client = MT5Client(
        account=cfg.keys.account,
        password=cfg.keys.password,
        server=cfg.keys.server,
        path=cfg.keys.path or None,
    )
    await client.initialize()
    await client.login()

    llm, ok = await setup_backtest_llm(use_llm, cfg.agent.llm_base_url, cfg.agent.llm_model)
    if not ok:
        await client.close()
        return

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
    parser = build_platform_parser("MetaTrader 5")
    args = parse_args(parser)
    cfg = load_config()

    apply_config_overrides(cfg, args)

    run_agent_main(
        AgentClass=ArpaBoxAgent,
        run_backtest_fn=run_backtest,
        cfg=cfg,
        args=args,
    )


if __name__ == "__main__":
    main()
