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
from .strategy.types import Box, BoxPhase, Candle, Direction
from .strategy.risk import calculate_lot_size
from .strategy.session_filter import in_trading_session
from .strategy.signals import Signal, SignalType
from .strategy.trend import Trend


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
        self._pine_engine: Any = None  # PineEngine, inicializado lazy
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

    # -- PineEngine setup ------------------------------------------------

    def _get_pine_engine(self) -> Any:
        """Inicializa PineEngine lazy (una sola instancia compartida)."""
        if self._pine_engine is not None:
            return self._pine_engine

        from .backtest.runner import _ensure_pine_imports
        if not _ensure_pine_imports():
            raise ImportError("pine2py no disponible — verifica tools/pine2py/")

        from tools.pine2py.pine_engine import PineEngine

        ws_root = Path(__file__).resolve().parent.parent.parent.parent
        strategy_path = ws_root / "Scripts" / "pines" / "py" / "ArpaBox_Strategy.py"
        if not strategy_path.exists():
            raise FileNotFoundError(f"ArpaBox_Strategy.py no encontrado en {strategy_path}")

        s = self.strategy
        overrides: dict[str, Any] = {
            "▸ Risk Management::Riesgo % por trade": s.risk_pct * 100,
        }

        self._pine_engine = PineEngine(
            str(strategy_path),
            overrides=overrides,
            strategy_mode=True,
            initial_capital=self.tracker.capital,
            point_value=1.0,
        )
        return self._pine_engine

    # -- per-instrument logic --------------------------------------------

    @staticmethod
    def _unwrap(val: Any) -> Any:
        """Extraer valor escalar de un estado Pine que puede ser lista (series) o float."""
        if isinstance(val, list):
            return val[-1] if val else None
        if hasattr(val, "current"):  # Series object
            return val.current
        return val

    async def _process_instrument(self, symbol: str, instr: dict) -> None:
        now = datetime.now(timezone.utc)
        s = self.strategy

        candles_1h = await self._get_candles(symbol, "OneHour", 600)
        if len(candles_1h) < 500:
            print(f"   ⚠️  {symbol}: datos insuficientes (1H={len(candles_1h)})")
            return

        # Ejecutar PineEngine con ArpaBox_Strategy.py (fuente de verdad)
        engine = self._get_pine_engine()
        candle_dicts = [
            {"o": c.open, "h": c.high, "l": c.low, "c": c.close, "v": c.volume, "t": c.timestamp}
            for c in candles_1h
        ]
        result = engine.run(candle_dicts)
        st = result.strategy_state

        # Extraer análisis del estado de la estrategia Pine
        ma_bullish = st.get("maBullish", False)
        ma_bearish = st.get("maBearish", False)
        if ma_bullish and not ma_bearish:
            trend = Trend.BULLISH
        elif ma_bearish and not ma_bullish:
            trend = Trend.BEARISH
        else:
            trend = Trend.UNDEFINED

        ma500_series = st.get("ma500")
        ma500_val = float(self._unwrap(ma500_series) or 0.0)

        last_close = candles_1h[-1].close
        bx_phase = st.get("bx_phase", 0)
        bx_top = self._unwrap(st.get("bx_top"))
        bx_bottom = self._unwrap(st.get("bx_bottom"))
        bx_dir = st.get("bx_dir", 0)

        phase_map = {0: None, 1: "BUILDING", 2: "CONFIRMED"}
        phase_str = phase_map.get(bx_phase)
        box_mid50 = (bx_top + bx_bottom) / 2 if bx_top and bx_bottom else None

        self.logger.analysis(AnalysisLog(
            ts=now,
            instrument=symbol,
            timeframe="1H",
            trend=trend.value,
            ma500=ma500_val,
            last_close=last_close,
            box_phase=phase_str,
            box_top=bx_top,
            box_bottom=bx_bottom,
            box_mid50=box_mid50,
            session_active=True,
        ))

        box_info = f"box={phase_str} [{bx_bottom:.2f}—{bx_top:.2f}]" if bx_top and bx_bottom and phase_str else "sin caja"
        print(f"   📊 {symbol}: trend={trend.value}, MA500={ma500_val:.2f}, close={last_close:.2f}, {box_info}")

        # Gestión de posiciones existentes
        has_pos = any(p.symbol == symbol for p in self.positions.positions.values())
        if has_pos:
            pine_box = None
            if bx_phase == 2 and bx_top and bx_bottom:
                pine_box = Box(
                    top=bx_top,
                    bottom=bx_bottom,
                    phase=BoxPhase.CONFIRMED,
                    direction=Direction.UP_BOX if bx_dir == 1 else Direction.DOWN_BOX,
                )
            for pos in list(self.positions.positions.values()):
                if pos.symbol != symbol:
                    continue
                await self.positions.move_to_breakeven(pos, last_close)
                if pine_box is not None:
                    await self.positions.trail_sl_with_box(pos, pine_box)
            return

        # Sin señales pendientes → nada que hacer
        pending = result.pending_entries
        if not pending:
            if bx_phase == 2:
                print(f"   🔍 {symbol}: caja CONFIRMED pero sin señal")
            return

        if not self.tracker.can_trade():
            return

        # Construir Signal desde el estado del PineEngine
        sig_dir = st.get("sig_dir", 0)
        sig_entry = self._unwrap(st.get("sig_entry"))
        sig_sl = self._unwrap(st.get("sig_sl"))
        sig_pending_a = st.get("sig_pendingA", False)

        if sig_entry is None or sig_sl is None or sig_dir == 0:
            return

        direction = Trend.BULLISH if sig_dir == 1 else Trend.BEARISH
        sig_type = SignalType.SIGNAL_A if sig_pending_a or any("SigA" in eid for eid in pending) else SignalType.SIGNAL_B

        # Construir Box adapter para Signal (requerido por la interfaz)
        pine_box = Box(
            top=bx_top or 0.0,
            bottom=bx_bottom or 0.0,
            phase=BoxPhase.CONFIRMED if bx_phase == 2 else BoxPhase.BUILDING,
            direction=Direction.UP_BOX if bx_dir == 1 else Direction.DOWN_BOX,
        )

        sig = Signal(
            type=sig_type,
            direction=direction,
            entry_price=float(sig_entry),
            sl_price=float(sig_sl),
            box=pine_box,
            timestamp=str(now),
        )

        print(f"   🎯 {symbol}: ¡SEÑAL {sig.type.value}! dir={sig.direction.value} entry={sig.entry_price:.2f} sl={sig.sl_price:.2f}")

        pv = instr.get("point_value", 1.0)
        n_entries = len(pending)
        lot = calculate_lot_size(
            self.tracker.capital,
            sig.entry_price,
            sig.sl_price,
            point_value=pv,
            risk_pct=s.risk_pct / n_entries,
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
            box_top=pine_box.top,
            box_bottom=pine_box.bottom,
            lot=lot * n_entries,
        ))

        # Consulta LLM
        if self.llm:
            llm_ctx = {
                "symbol": symbol,
                "trend": trend.value,
                "signal_type": sig.type.value,
                "direction": sig.direction.value,
                "entry": sig.entry_price,
                "sl": sig.sl_price,
                "box_top": pine_box.top,
                "box_bottom": pine_box.bottom,
                "box_mid50": box_mid50 or 0.0,
                "ma500_1h": ma500_val,
                "last_close": last_close,
                "lot": lot * n_entries,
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

        # Colocar órdenes — usar niveles de entrada del PineEngine directamente
        if n_entries > 1:
            # Entradas fragmentadas: Pine ya calculó los niveles (SigA_50, SigA_618, SigA_764)
            from .strategy.risk import FragmentedOrder
            frag_orders: list[FragmentedOrder] = []
            for eid, entry in pending.items():
                limit_price = entry.get("limit") or sig.entry_price
                sl_dist = abs(float(limit_price) - sig.sl_price)
                if sl_dist == 0:
                    continue
                frag_lot = calculate_lot_size(
                    self.tracker.capital,
                    float(limit_price),
                    sig.sl_price,
                    point_value=pv,
                    risk_pct=s.risk_pct / n_entries,
                )
                if frag_lot <= 0:
                    continue
                otype = "BUY_LIMIT" if direction == Trend.BULLISH else "SELL_LIMIT"
                frag_orders.append(FragmentedOrder(
                    level=float(limit_price),
                    sl=sig.sl_price,
                    lot=frag_lot,
                    order_type=otype,
                ))
            if frag_orders:
                await self._place_limits(frag_orders, symbol, instr)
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
