"""Abstract ArpaBox trading agent — platform-agnostic core loop.

Subclasses implement ``_get_candles()``, ``_parse_candles()`` and
``_init_platform()`` / ``_shutdown_platform()`` to adapt to Etoro, MT5, etc.
The entire analysis → signal → LLM → order pipeline lives here.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import StrategyParams, SessionParams, AgentParams, BacktestParams
from .execution.base import OpenPosition, OrderManagerBase, PositionManagerBase
from .execution.portfolio_tracker import PortfolioTracker
from .llm_bridge import LLMBridge, LLMVerdict
from .logging_arpa.logger import StructuredLogger
from .logging_arpa.schemas import AnalysisLog, ErrorLog, SignalLog, StateLog
from .safeguards import Safeguards
from .scheduler import Scheduler
from .strategy.box_engine import BoxConfig, BoxEngine, BoxPhase, Candle
from .strategy.bubble_engine import BubbleBoxEngine, BubbleConfig
from .strategy.structure_engine import StructureBoxEngine, StructConfig
from .strategy.invalidation import check_invalidation
from .strategy.ma500 import calculate_ma500
from .strategy.risk import build_fragmented_entries, calculate_lot_size
from .strategy.session_filter import in_trading_session
from .strategy.signals import Signal, detect_signal_a, detect_signal_b
from .strategy.trend import Trend, get_trend


class ArpaBoxAgentBase(ABC):
    """Platform-agnostic trading agent implementing the ArpaBox strategy."""

    # Subclasses must set these in __init__:
    orders: OrderManagerBase
    positions: PositionManagerBase
    logger: StructuredLogger
    tracker: PortfolioTracker
    safeguards: Any  # Safeguards instance — set by subclass

    def __init__(
        self,
        *,
        strategy: StrategyParams,
        sessions: SessionParams,
        agent: AgentParams,
        backtest: BacktestParams,
        instruments: list[dict],
        logs_root: Path,
        use_llm: bool = False,
        llm_can_execute: bool = False,
    ):
        self.strategy = strategy
        self.sessions = sessions
        self.agent_params = agent
        self.backtest_params = backtest
        self.instruments = instruments
        self.use_llm = use_llm
        self.llm_can_execute = llm_can_execute

        self.scheduler = Scheduler(agent.cycle_interval_seconds)
        self._box_engines: dict[str, BoxEngine] = {}
        self._cycle_count = 0

        # LLM bridge (lazy init)
        self.llm: LLMBridge | None = None
        if self.use_llm:
            self.llm = LLMBridge(
                base_url=agent.llm_base_url,
                model=agent.llm_model,
            )

    # -- abstract hooks (implement per platform) -------------------------

    @abstractmethod
    async def _init_platform(self) -> None:
        """Platform-specific initialisation (connect, login, resolve instruments, sync capital…)."""

    @abstractmethod
    async def _shutdown_platform(self) -> None:
        """Close platform connections."""

    @abstractmethod
    async def _get_candles(self, symbol: str, interval: str, count: int) -> list[Candle]:
        """Fetch candles for *symbol* and return a list of ``Candle``."""

    @abstractmethod
    def _resolve_symbol(self, instr: dict) -> str:
        """Return the platform-native symbol identifier from an instrument dict."""

    @abstractmethod
    async def _place_market(self, signal: Signal, symbol: str, lot: float, instr: dict) -> Any | None:
        """Place a market order through the platform's OrderManager.  Return id."""

    @abstractmethod
    async def _place_limits(self, orders: list, symbol: str, instr: dict) -> list[Any]:
        """Place fragmented limit orders through the platform.  Return ids."""

    def _position_extras(self, symbol: str, instr: dict) -> dict[str, Any]:
        """Return extra metadata to store in ``OpenPosition.extras``.

        Override in platforms that need to stash extra IDs (e.g. Etoro's
        ``instrument_id``).
        """
        return {}

    # -- lifecycle -------------------------------------------------------

    async def start(self) -> None:
        await self._init_platform()

        if self.llm:
            ok = await self.llm.is_available()
            mode = "agent (LLM)" if self.use_llm else "bot"
            print(f"[ArpaBox] Mode: {mode} | LLM: {'connected' if ok else 'NOT available'}")
            if not ok and self.use_llm and not self.llm_can_execute:
                print("[ArpaBox] LLM not reachable. Agent mode requires a running LLM. Exiting.")
                return
        else:
            print("[ArpaBox] Mode: bot (deterministic)")

        await self.scheduler.start(self._cycle)

    async def stop(self) -> None:
        self.scheduler.stop()
        await self.positions.close_all("Agent stopped")
        if self.llm:
            await self.llm.close()
        await self._shutdown_platform()

    # -- main cycle ------------------------------------------------------

    async def _cycle(self) -> None:
        self._cycle_count += 1
        now = datetime.now(timezone.utc)
        print(f"\n{'='*60}")
        print(f"🔄 [Ciclo {self._cycle_count}] {now.strftime('%H:%M:%S UTC')}")

        block = self.safeguards.check()
        if block:
            print(f"   ⏸️  Pausado: {block}")
            self._log_state(paused=True, reason=block)
            return

        if not in_trading_session(now, self.sessions.timezone,
                                   session_mode=self.sessions.session_mode):
            print(f"   ⏳ Fuera de sesión de trading ({self.sessions.session_mode}) — esperando próxima ventana")
            self._log_state(paused=False, reason="Outside trading session")
            return

        print(f"   ✅ Sesión activa — analizando {len(self.instruments)} instrumentos")

        for instr in self.instruments:
            symbol = self._resolve_symbol(instr)
            try:
                await self._process_instrument(symbol, instr)
            except Exception as exc:
                print(f"   ❌ Error en {symbol}: {exc}")
                self.logger.error(ErrorLog(
                    ts=now,
                    module="agent.cycle",
                    error_type=type(exc).__name__,
                    message=str(exc),
                    details={"instrument": symbol},
                ))

        self._log_state(paused=False)

    # -- per-instrument logic --------------------------------------------

    async def _process_instrument(self, symbol: str, instr: dict) -> None:
        now = datetime.now(timezone.utc)
        s = self.strategy

        candles_4h = await self._get_candles(symbol, "FourHours", 600)
        candles_1h = await self._get_candles(symbol, "OneHour", 600)

        if len(candles_4h) < 500 or len(candles_1h) < 500:
            print(f"   ⚠️  {symbol}: datos insuficientes (4H={len(candles_4h)}, 1H={len(candles_1h)})")
            return

        closes_4h = [c.close for c in candles_4h]
        ma500_4h = calculate_ma500(closes_4h, 500)
        highs_4h = [c.high for c in candles_4h]
        lows_4h = [c.low for c in candles_4h]
        trend = get_trend(closes_4h, highs_4h, lows_4h, ma500_4h)

        closes_1h = [c.close for c in candles_1h]
        ma500_1h = calculate_ma500(closes_1h, 500)

        engine = self._box_engines.get(symbol)
        if engine is None:
            engine = BoxEngine(BoxConfig(
                swing_lookback=s.swing_lookback,
                confirm_ratio=s.confirm_ratio,
                breakout_buffer_points=s.breakout_buffer_points,
                max_build_bars=s.max_build_bars,
                min_box_height_points=s.min_box_height_points,
            ))
            self._box_engines[symbol] = engine
        engine.process(candles_1h)
        box = engine.active_box

        self.logger.analysis(AnalysisLog(
            ts=now,
            instrument=symbol,
            timeframe="1H",
            trend=trend.value,
            ma500=ma500_1h[-1] if ma500_1h else 0.0,
            last_close=closes_1h[-1],
            box_phase=box.phase.value if box else None,
            box_top=box.top if box else None,
            box_bottom=box.bottom if box else None,
            box_mid50=box.mid50 if box else None,
            session_active=True,
        ))

        box_info = f"box={box.phase.value} [{box.bottom:.2f}—{box.top:.2f}]" if box else "sin caja"
        print(f"   📊 {symbol}: trend={trend.value}, MA500={ma500_1h[-1]:.2f}, close={closes_1h[-1]:.2f}, {box_info}")

        if trend == Trend.UNDEFINED or box is None or box.phase != BoxPhase.CONFIRMED:
            reason = []
            if trend == Trend.UNDEFINED:
                reason.append("tendencia indefinida")
            if box is None:
                reason.append("sin caja")
            elif box.phase != BoxPhase.CONFIRMED:
                reason.append(f"caja en {box.phase.value}")
            print(f"   ⏭️  {symbol}: skip — {', '.join(reason)}")
            return

        last_candle = candles_1h[-1]
        inv = check_invalidation(last_candle, box, trend, ma500_1h[-1], 0.0, 0.0)
        if inv is not None:
            await self.orders.cancel_all_pending(symbol)
            return

        has_pos = any(p.symbol == symbol for p in self.positions.positions.values())
        if has_pos:
            for pos in list(self.positions.positions.values()):
                if pos.symbol != symbol:
                    continue
                await self.positions.move_to_breakeven(pos, last_candle.close)
                await self.positions.trail_sl_with_box(pos, box)
            return

        if not self.tracker.can_trade():
            return

        recent = list(candles_1h[-2:])
        ma_recent = list(ma500_1h[-2:])

        sig = detect_signal_a(recent, box, trend, tolerance_pct=s.zone_tolerance_pct)
        if sig is None:
            sig = detect_signal_b(recent, box, trend, ma_recent)

        if sig is None:
            print(f"   🔍 {symbol}: caja CONFIRMED pero sin señal")
            return

        print(f"   🎯 {symbol}: ¡SEÑAL {sig.type.value}! dir={sig.direction.value} entry={sig.entry_price:.2f} sl={sig.sl_price:.2f}")

        pv = instr.get("point_value", 1.0)
        lot = calculate_lot_size(
            self.tracker.capital,
            sig.entry_price,
            sig.sl_price,
            point_value=pv,
            risk_pct=s.risk_pct,
        )
        if lot <= 0:
            return

        self.logger.signal(SignalLog(
            ts=now,
            instrument=symbol,
            signal_type=sig.type.value,
            direction=sig.direction.value,
            entry_price=sig.entry_price,
            sl_price=sig.sl_price,
            box_top=box.top,
            box_bottom=box.bottom,
            lot=lot,
        ))

        # LLM consultation
        if self.llm:
            llm_ctx = {
                "symbol": symbol,
                "trend": trend.value,
                "signal_type": sig.type.value,
                "direction": sig.direction.value,
                "entry": sig.entry_price,
                "sl": sig.sl_price,
                "box_top": box.top,
                "box_bottom": box.bottom,
                "box_mid50": box.mid50,
                "ma500_1h": ma500_1h[-1] if ma500_1h else 0.0,
                "last_close": closes_1h[-1],
                "lot": lot,
                "capital": self.tracker.capital,
            }
            verdict = await self.llm.evaluate_signal(llm_ctx)
            self.logger.info(f"[LLM] {symbol} {sig.type.value} → {verdict.verdict.value} "
                             f"(conf={verdict.confidence:.0%}): {verdict.reasoning}")

            if verdict.verdict == LLMVerdict.VETO:
                return
            if not self.llm_can_execute:
                return
            if verdict.verdict == LLMVerdict.ABSTAIN and verdict.confidence < 0.5:
                return

        # Place orders
        frag = build_fragmented_entries(sig, self.tracker.capital, 1.0, s.fib_levels, s.risk_pct)
        if len(frag) > 1:
            await self._place_limits(frag, symbol, instr)
        else:
            oid = await self._place_market(sig, symbol, lot, instr)
            if oid:
                self.positions.track(OpenPosition(
                    position_id=oid,
                    symbol=symbol,
                    direction=sig.direction,
                    entry_price=sig.entry_price,
                    current_sl=sig.sl_price,
                    lot=lot,
                    extras=self._position_extras(symbol, instr),
                ))

    # -- helpers ---------------------------------------------------------

    def _log_state(self, paused: bool = False, reason: str | None = None) -> None:
        self.logger.state(StateLog(
            ts=datetime.now(timezone.utc),
            cycle=self._cycle_count,
            environment=self.agent_params.environment,
            capital=self.tracker.capital,
            open_positions=len(self.positions.positions),
            daily_trades=self.tracker.daily_trades,
            daily_pnl=self.tracker.daily_pnl,
            paused=paused,
            pause_reason=reason,
        ))
