"""ArpaBox Trading Agent — Etoro platform entry point.

Usage:
    # Bot (determinístico, sin LLM):
    python -m tools bot backtest                   # backtest offline
    python -m tools bot demo                       # opera en demo
    python -m tools bot real                       # opera en real

    # Agent (con LLM):
    python -m tools agent analyze                  # solo analiza, no opera
    python -m tools agent backtest                 # backtest con LLM commentary
    python -m tools agent demo                     # opera en demo si LLM aprueba
    python -m tools agent real                     # opera en real si LLM aprueba
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

# --- project root (Etoro/) ---
_ROOT = Path(__file__).resolve().parent.parent
# --- logs root (arpabox/logs/etoro/) ---
_LOGS = _ROOT.parent.parent / "logs" / "etoro"

from .config import AppConfig, load_config
from .execution.order_manager import OrderManager
from .execution.position_manager import PositionManager
from .lib.etoro_client import EtoroClient
from .lib.instrument_cache import InstrumentCache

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
    """Etoro-specific implementation of the ArpaBox trading agent."""

    def __init__(self, cfg: AppConfig, use_llm: bool = False, llm_can_execute: bool = False):
        env = cfg.agent.environment
        user_key = cfg.keys.user_key_demo if env == "demo" else cfg.keys.user_key_real

        self.client = EtoroClient(cfg.keys.api_key, user_key)
        self.cache = InstrumentCache()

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
        if not self.cache.resolved():
            await self.cache.resolve_all(self.client)

    async def _shutdown_platform(self) -> None:
        await self.client.close()

    async def _get_candles(self, symbol: str, interval: str, count: int) -> list[Candle]:
        iid = self.cache.get_id(symbol)
        if iid is None:
            return []
        raw = await self.client.get_candles(iid, interval=interval, count=count)
        return _parse_candles(raw)

    def _resolve_symbol(self, instr: dict) -> str:
        return instr["symbol"]

    async def _place_market(self, signal: Signal, symbol: str, lot: float, instr: dict) -> Any | None:
        iid = self.cache.get_id(symbol)
        return await self.orders.place_market_order(signal, symbol, lot, instrument_id=iid)

    async def _place_limits(self, orders: list, symbol: str, instr: dict) -> list[Any]:
        iid = self.cache.get_id(symbol)
        return await self.orders.place_limit_orders(orders, symbol, instrument_id=iid)

    def _position_extras(self, symbol: str, instr: dict) -> dict[str, Any]:
        return {"instrument_id": self.cache.get_id(symbol)}


# ---------------------------------------------------------------------------
# Candle parsing helper (Etoro-specific nested format)
# ---------------------------------------------------------------------------


def _parse_candles(raw) -> list[Candle]:
    outer = raw.get("candles", []) if isinstance(raw, dict) else raw
    if outer and isinstance(outer[0], dict) and "candles" in outer[0]:
        data = outer[0]["candles"]
    else:
        data = outer
    candles: list[Candle] = []
    for r in data:
        candles.append(Candle(
            timestamp=str(r.get("timestamp", r.get("fromDate", ""))),
            open=float(r.get("open", r.get("Open", 0))),
            high=float(r.get("high", r.get("High", 0))),
            low=float(r.get("low", r.get("Low", 0))),
            close=float(r.get("close", r.get("Close", 0))),
            volume=float(r.get("volume", 0) or 0),
        ))
    return candles


# ---------------------------------------------------------------------------
# Backtest runner (Etoro data download + shared pipeline)
# ---------------------------------------------------------------------------


async def run_backtest(cfg: AppConfig, period: str = "OneHour", count: int = 1000,
                       use_llm: bool = False,
                       no_cache: bool = False,
                       indicator: str = "ArpaBox_Indicator.py",
                       strategy: str = "ArpaBox_Strategy.py") -> None:
    from .backtest.data_downloader import download_candles, parse_candles
    from arpabox.backtest.runner import run_backtest_pipeline
    from arpabox.backtest.candle_cache import CandleCache

    candle_cache = CandleCache(_LOGS / "cache" / "candles")

    client = EtoroClient(cfg.keys.api_key, cfg.keys.user_key_demo)
    cache = InstrumentCache()
    symbols = [i["symbol"] for i in cfg.instruments]
    if not cache.resolved(symbols):
        await cache.resolve_all(client, symbols)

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

    # Download candles for each instrument (con cache)
    instruments_candles: dict[str, list] = {}
    instruments_config: dict[str, dict] = {}
    for instr in cfg.instruments:
        symbol = instr["symbol"]
        iid = cache.get_id(symbol)
        if iid is None:
            print(f"[SKIP] {symbol} — no instrument_id")
            continue
        raw = None if no_cache else candle_cache.get(symbol, period, count)
        if raw is not None:
            print(f"[CACHE HIT] {symbol} ({period} ×{count})")
        else:
            raw = await download_candles(client, iid, period=period, count=count)
            if not raw:
                print(f"[SKIP] {symbol} — API devolvió 0 velas")
                continue
            candle_cache.put(symbol, period, raw)
            print(f"[DOWNLOAD] {symbol} ({period} ×{count}) — cached")
        # eToro API devuelve velas en orden descendente (más reciente primero).
        # El engine requiere orden ascendente (más antiguo primero).
        instruments_candles[symbol] = list(reversed(parse_candles(raw)))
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
        indicator_file=indicator,
        strategy_file=strategy,
    )


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main() -> None:
    parser = argparse.ArgumentParser(description="ArpaBox eToro Trading Agent")
    sub = parser.add_subparsers(dest="mode", required=True)

    # --- Bot subcommand ---
    bot_p = sub.add_parser("bot", help="Bot determinístico (sin LLM)")
    bot_p.add_argument("env", choices=["backtest", "demo", "real"],
                       help="Entorno de ejecución")
    bot_p.add_argument("--period", default="OneHour",
                       choices=["OneMinute", "FiveMinutes", "FifteenMinutes",
                                "ThirtyMinutes", "OneHour", "FourHours", "OneDay", "OneWeek"],
                       help="Intervalo de velas para backtest (default: OneHour)")
    bot_p.add_argument("--count", type=int, default=1000,
                       help="Número de velas a descargar (max 1000)")
    bot_p.add_argument("--risk-pct", type=float, default=0.01,
                       help="Risk %% por trade (default: 0.01)")
    bot_p.add_argument("--capital", type=float, default=10_000,
                       help="Capital inicial backtest (default: 10000)")
    bot_p.add_argument("--max-trades", type=int, default=3,
                       help="Max trades por día (default: 3)")
    bot_p.add_argument("--session", default="always",
                       choices=["strict", "extended", "always"],
                       help="Filtro horario: strict, extended, always (default)")
    bot_p.add_argument("--no-cache", action="store_true",
                       help="Ignorar cache de velas y descargar siempre")
    bot_p.add_argument("--indicator", default="ArpaBox_Indicator.py",
                       help="Archivo .py del indicador en Scripts/pines/py/ (default: ArpaBox_Indicator.py)")
    bot_p.add_argument("--strategy", default="ArpaBox_Strategy.py",
                       help="Archivo .py de la estrategia en Scripts/pines/py/ (default: ArpaBox_Strategy.py)")
    bot_p.add_argument("--engine", nargs="+",
                       default=["box", "bubble", "structure", "pivot"],
                       help="Engines a ejecutar (default: todos)")
    bot_p.add_argument("--symbol", nargs="+", default=None,
                       help="Filtrar por símbolo(s) (default: todos los configurados)")

    # --- Agent subcommand ---
    agent_p = sub.add_parser("agent", help="Agent con LLM (Ollama)")
    agent_p.add_argument("env", choices=["analyze", "backtest", "demo", "real"],
                         help="Entorno de ejecución (analyze = solo observa)")
    agent_p.add_argument("--period", default="OneHour",
                         choices=["OneMinute", "FiveMinutes", "FifteenMinutes",
                                  "ThirtyMinutes", "OneHour", "FourHours", "OneDay", "OneWeek"],
                         help="Intervalo de velas para backtest (default: OneHour)")
    agent_p.add_argument("--count", type=int, default=1000,
                         help="Número de velas a descargar (max 1000)")
    agent_p.add_argument("--risk-pct", type=float, default=0.01,
                       help="Risk %% por trade (default: 0.01)")
    agent_p.add_argument("--capital", type=float, default=10_000,
                       help="Capital inicial backtest (default: 10000)")
    agent_p.add_argument("--max-trades", type=int, default=3,
                       help="Max trades por día (default: 3)")
    agent_p.add_argument("--session", default="always",
                       choices=["strict", "extended", "always"],
                       help="Filtro horario: strict, extended, always (default)")
    agent_p.add_argument("--no-cache", action="store_true",
                       help="Ignorar cache de velas y descargar siempre")

    # Expand space-separated args (VS Code promptString packs them as one string)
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

    # Filtrar instrumentos por --symbol si se especifica
    if hasattr(args, "symbol") and args.symbol:
        requested = set(args.symbol)
        cfg.instruments = [
            i for i in cfg.instruments if i["symbol"] in requested
        ]
        missing = requested - {i["symbol"] for i in cfg.instruments}
        if missing:
            print(f"[WARN] Símbolos no encontrados: {', '.join(missing)}")
        if not cfg.instruments:
            print("[ERROR] Ningún símbolo válido.")
            sys.exit(1)

    if env == "backtest":
        asyncio.run(run_backtest(cfg, period=args.period,
                                 count=min(args.count, 1000), use_llm=use_llm,
                                 no_cache=args.no_cache,
                                 indicator=args.indicator,
                                 strategy=args.strategy))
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
