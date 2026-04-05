"""ArpaBox Trading Agent — main entry point.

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
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence

# --- project root (Etoro/) ---
_ROOT = Path(__file__).resolve().parent.parent
# --- logs root (arpabox/Logs/Etoro/) ---
_LOGS = _ROOT.parent.parent / "Logs" / "Etoro"

from .config import AppConfig, load_config
from arpabox.safeguards import Safeguards
from arpabox.scheduler import Scheduler
from .execution.order_manager import OrderManager
from arpabox.execution.portfolio_tracker import PortfolioTracker
from .execution.position_manager import OpenPosition, PositionManager
from .lib.etoro_client import EtoroClient
from .lib.instrument_cache import InstrumentCache
from arpabox.logging_arpa.logger import StructuredLogger
from arpabox.logging_arpa.schemas import AnalysisLog, ErrorLog, SignalLog, StateLog
from arpabox.strategy.box_engine import BoxConfig, BoxEngine, BoxPhase, Candle
from arpabox.strategy.bubble_engine import BubbleBoxEngine, BubbleConfig
from arpabox.strategy.structure_engine import StructureBoxEngine, StructConfig
from arpabox.strategy.invalidation import check_invalidation
from arpabox.strategy.ma500 import calculate_ma500
from arpabox.strategy.risk import build_fragmented_entries, calculate_lot_size
from arpabox.strategy.session_filter import in_trading_session
from arpabox.strategy.signals import Signal, detect_signal_a, detect_signal_b
from arpabox.strategy.trend import Trend, get_trend
from arpabox.llm_bridge import LLMBridge, LLMVerdict


# ---------------------------------------------------------------------------
# Agent class
# ---------------------------------------------------------------------------


class ArpaBoxAgent:
    """Autonomous trading agent implementing the full ArpaBox strategy."""

    def __init__(self, cfg: AppConfig, use_llm: bool = False, llm_can_execute: bool = False):
        self.cfg = cfg
        self.use_llm = use_llm
        self.llm_can_execute = llm_can_execute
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
        self.scheduler = Scheduler(cfg.agent.cycle_interval_seconds)

        self._box_engines: dict[str, BoxEngine] = {}
        self._cycle_count = 0

        # LLM bridge (lazy init)
        self.llm: LLMBridge | None = None
        if self.use_llm:
            self.llm = LLMBridge(
                base_url=cfg.agent.llm_base_url,
                model=cfg.agent.llm_model,
            )

    # -- lifecycle -------------------------------------------------------

    async def start(self) -> None:
        """Resolve instruments and start the scheduler loop."""
        if not self.cache.resolved():
            await self.cache.resolve_all(self.client)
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
        await self.client.close()

    # -- main cycle -------------------------------------------------------

    async def _cycle(self) -> None:
        self._cycle_count += 1
        now = datetime.now(timezone.utc)
        print(f"\n{'='*60}")
        print(f"🔄 [Ciclo {self._cycle_count}] {now.strftime('%H:%M:%S UTC')}")

        # Safeguards
        block = self.safeguards.check()
        if block:
            print(f"   ⏸️  Pausado: {block}")
            self._log_state(paused=True, reason=block)
            return

        # Session filter
        if not in_trading_session(now, self.cfg.sessions.timezone):
            print(f"   ⏳ Fuera de sesión de trading — esperando próxima ventana")
            self._log_state(paused=False, reason="Outside trading session")
            return

        print(f"   ✅ Sesión activa — analizando {len(self.cfg.instruments)} instrumentos")

        # Process each instrument
        for instr in self.cfg.instruments:
            symbol = instr["symbol"]
            iid = self.cache.get_id(symbol)
            if iid is None:
                continue
            try:
                await self._process_instrument(symbol, iid)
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

    # -- per-instrument logic -------------------------------------------

    async def _process_instrument(self, symbol: str, instrument_id: int) -> None:
        now = datetime.now(timezone.utc)
        s = self.cfg.strategy

        # Fetch candles (4H for trend, 1H for signals)
        raw_4h = await self.client.get_candles(instrument_id, interval="FourHours", count=600)
        raw_1h = await self.client.get_candles(instrument_id, interval="OneHour", count=600)

        candles_4h = _parse_candles(raw_4h)
        candles_1h = _parse_candles(raw_1h)

        if len(candles_4h) < 500 or len(candles_1h) < 500:
            print(f"   ⚠️  {symbol}: datos insuficientes (4H={len(candles_4h)}, 1H={len(candles_1h)})")
            return

        # MA500 on 4H
        closes_4h = [c.close for c in candles_4h]
        ma500_4h = calculate_ma500(closes_4h, 500)

        # Trend
        highs_4h = [c.high for c in candles_4h]
        lows_4h = [c.low for c in candles_4h]
        trend = get_trend(closes_4h, highs_4h, lows_4h, ma500_4h)

        # MA500 on 1H
        closes_1h = [c.close for c in candles_1h]
        ma500_1h = calculate_ma500(closes_1h, 500)

        # Box engine on 1H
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

        # Log analysis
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

        # Invalidation check
        last_candle = candles_1h[-1]
        inv = check_invalidation(last_candle, box, trend, ma500_1h[-1], 0.0, 0.0)
        if inv is not None:
            await self.orders.cancel_all_pending(symbol)
            return

        # Already in position for this symbol?
        has_pos = any(p.symbol == symbol for p in self.positions.positions.values())
        if has_pos:
            # Manage existing
            for pos in list(self.positions.positions.values()):
                if pos.symbol != symbol:
                    continue
                await self.positions.move_to_breakeven(pos, last_candle.close)
                await self.positions.trail_sl_with_box(pos, box)
            return

        if not self.tracker.can_trade():
            return

        # Look for signals
        recent = list(candles_1h[-2:])
        ma_recent = list(ma500_1h[-2:])

        sig = detect_signal_a(recent, box, trend, tolerance_pct=s.zone_tolerance_pct)
        if sig is None:
            sig = detect_signal_b(recent, box, trend, ma_recent)

        if sig is None:
            print(f"   🔍 {symbol}: caja CONFIRMED pero sin señal")
            return

        print(f"   🎯 {symbol}: ¡SEÑAL {sig.type.value}! dir={sig.direction.value} entry={sig.entry_price:.2f} sl={sig.sl_price:.2f}")

        # Risk sizing — use per-instrument point_value from config
        instr_cfg = next((i for i in self.cfg.instruments if i["symbol"] == symbol), {})
        pv = instr_cfg.get("point_value", 1.0)
        lot = calculate_lot_size(
            self.tracker.capital,
            sig.entry_price,
            sig.sl_price,
            point_value=pv,
            risk_pct=s.risk_pct,
        )
        if lot <= 0:
            return

        # Log signal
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

        # --- LLM consultation (if enabled) ---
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
                return  # LLM vetoed — do not trade

            if not self.llm_can_execute:
                # Agent-only mode: analysis logged, no execution
                return

            # LLM approved (or abstained with high confidence) and execution is allowed
            if verdict.verdict == LLMVerdict.ABSTAIN and verdict.confidence < 0.5:
                return  # Low-confidence abstain — skip

        # Place orders (fragmented or single)
        frag = build_fragmented_entries(sig, self.tracker.capital, 1.0, s.fib_levels, s.risk_pct)
        if len(frag) > 1:
            ids = await self.orders.place_limit_orders(frag, instrument_id, symbol)
        else:
            oid = await self.orders.place_market_order(sig, instrument_id, symbol, lot)
            if oid:
                self.positions.track(OpenPosition(
                    position_id=oid,
                    instrument_id=instrument_id,
                    symbol=symbol,
                    direction=sig.direction,
                    entry_price=sig.entry_price,
                    current_sl=sig.sl_price,
                    lot=lot,
                ))

    # -- helpers ---------------------------------------------------------

    def _log_state(self, paused: bool = False, reason: str | None = None) -> None:
        self.logger.state(StateLog(
            ts=datetime.now(timezone.utc),
            cycle=self._cycle_count,
            environment=self.cfg.agent.environment,
            capital=self.tracker.capital,
            open_positions=len(self.positions.positions),
            daily_trades=self.tracker.daily_trades,
            daily_pnl=self.tracker.daily_pnl,
            paused=paused,
            pause_reason=reason,
        ))


# ---------------------------------------------------------------------------
# Candle parsing helper
# ---------------------------------------------------------------------------


def _parse_candles(raw) -> list[Candle]:
    # API returns {"interval": ..., "candles": [{"instrumentId": ..., "candles": [...]}]}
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
# Backtest runner
# ---------------------------------------------------------------------------


async def run_backtest(cfg: AppConfig, period: str = "OneHour", count: int = 1000,
                      use_llm: bool = False, engine_type: str | None = None) -> None:
    """Download data and run backtest with report generation.

    When use_llm=True, the LLM evaluates each signal during the backtest and
    its verdict is logged alongside the trade results.
    """
    from .backtest.data_downloader import download_candles, parse_candles
    from arpabox.backtest.engine import BacktestEngine
    from arpabox.backtest.report import generate_report, generate_consolidated_report

    mode_label = "agent" if use_llm else "bot"

    # Create timestamped run folder: Logs/Etoro/backtest/2026-04-04_1530_OneHour/
    run_ts = datetime.now().strftime("%Y-%m-%d_%H%M")
    run_dir = _LOGS / "backtest" / f"{run_ts}_{period}"
    run_dir.mkdir(parents=True, exist_ok=True)

    client = EtoroClient(cfg.keys.api_key, cfg.keys.user_key_demo)
    cache = InstrumentCache()
    if not cache.resolved():
        await cache.resolve_all(client)

    # LLM bridge (if agent backtest)
    llm: LLMBridge | None = None
    if use_llm:
        llm = LLMBridge(
            base_url=cfg.agent.llm_base_url,
            model=cfg.agent.llm_model,
        )
        ok = await llm.is_available()
        print(f"[ArpaBox] Backtest mode: {mode_label} | LLM: {'connected' if ok else 'NOT available'}")
        if not ok:
            print("[ArpaBox] LLM not reachable. Agent backtest requires a running LLM. Exiting.")
            await client.close()
            return
    else:
        print(f"[ArpaBox] Backtest mode: {mode_label}")

    box_cfg = BoxConfig(
        swing_lookback=cfg.strategy.swing_lookback,
        confirm_ratio=cfg.strategy.confirm_ratio,
        breakout_buffer_points=cfg.strategy.breakout_buffer_points,
        max_build_bars=cfg.strategy.max_build_bars,
        min_box_height_points=cfg.strategy.min_box_height_points,
    )

    # Resolve engine type: CLI flag > config > default
    etype = engine_type or cfg.strategy.engine_type or "box"

    struct_cfg = StructConfig(
        swing_lookback=cfg.strategy.structure_swing_lookback,
        retrace_mode=cfg.strategy.structure_retrace_mode,
    )
    bubble_cfg = BubbleConfig(
        swing_lookback=cfg.strategy.bubble_swing_lookback,
        confirm_ratio=cfg.strategy.bubble_confirm_ratio,
        max_build_bars=cfg.strategy.bubble_max_build_bars,
        auto_confirm=cfg.strategy.bubble_auto_confirm,
    )

    print(f"[RUN] {run_dir.name}  |  mode={mode_label}  engine={etype}  period={period}  count={count}")
    all_results = {}
    for instr in cfg.instruments:
        symbol = instr["symbol"]
        iid = cache.get_id(symbol)
        if iid is None:
            print(f"[SKIP] {symbol} — no instrument_id")
            continue

        print(f"[BACKTEST] {symbol} ...")
        raw = await download_candles(client, iid, period=period, count=count)
        candles = parse_candles(raw)

        pv = instr.get("point_value", 1.0)
        engine = BacktestEngine(
            capital=cfg.backtest.initial_capital,
            risk_pct=cfg.strategy.risk_pct,
            point_value=pv,
            box_cfg=box_cfg,
            max_trades_per_day=cfg.strategy.max_trades_per_day,
            engine_type=etype,
            struct_cfg=struct_cfg,
            bubble_cfg=bubble_cfg,
        )
        result = engine.run(candles)
        all_results[symbol] = result
        out = run_dir / symbol
        report = generate_report(result, out, cfg.backtest.monte_carlo_iterations)
        print(f"  → {len(result.trades)} trades, report: {report}")

    await client.close()

    # Consolidated report
    consolidated = generate_consolidated_report(run_dir, period, count)
    print(f"\n[DONE] Resultados en: {run_dir}")

    # --- LLM post-backtest analysis ---
    if llm:
        print(f"\n{'='*60}")
        print("🤖 [LLM] Analizando resultados del backtest...")
        summary = {}
        for sym, res in all_results.items():
            wins = [t for t in res.trades if t.pnl > 0]
            losses = [t for t in res.trades if t.pnl <= 0]
            summary[sym] = {
                "total_trades": len(res.trades),
                "wins": len(wins),
                "losses": len(losses),
                "win_rate": f"{len(wins)/len(res.trades)*100:.1f}%" if res.trades else "N/A",
                "total_pnl": round(sum(t.pnl for t in res.trades), 2),
                "final_equity": round(res.equity_curve[-1], 2) if res.equity_curve else 0,
                "max_drawdown_pct": _calc_max_dd(res.equity_curve),
            }
        analysis = await llm.analyze_market({
            "type": "backtest_review",
            "period": period,
            "candles": count,
            "results": summary,
        })
        print(analysis)

        # Save LLM analysis to file
        llm_path = run_dir / "llm_analysis.txt"
        with open(llm_path, "w", encoding="utf-8") as f:
            f.write(analysis)
        print(f"\n📄 Análisis LLM guardado: {llm_path}")
        print(f"{'='*60}")
        await llm.close()

    print(f"[REPORT] Reporte general: {consolidated}")

    # Open report in VS Code markdown preview
    import subprocess, shutil
    if consolidated and shutil.which("code"):
        subprocess.Popen(["code", str(consolidated)])


def _calc_max_dd(equity_curve: list[float]) -> str:
    """Calculate max drawdown percentage from equity curve."""
    if not equity_curve:
        return "N/A"
    peak = equity_curve[0]
    max_dd = 0.0
    for val in equity_curve:
        if val > peak:
            peak = val
        dd = (peak - val) / peak if peak > 0 else 0.0
        if dd > max_dd:
            max_dd = dd
    return f"{max_dd*100:.1f}%"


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
    bot_p.add_argument("--engine", default=None,
                       choices=["box", "bubble", "structure"],
                       help="Tipo de engine (default: usa parameters.json)")
    bot_p.add_argument("--risk-pct", type=float, default=None,
                       help="Override risk %% por trade (default: parameters.json)")
    bot_p.add_argument("--capital", type=float, default=None,
                       help="Override capital inicial backtest (default: parameters.json)")
    bot_p.add_argument("--max-trades", type=int, default=None,
                       help="Override max trades por día (default: parameters.json)")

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
    agent_p.add_argument("--engine", default=None,
                         choices=["box", "bubble", "structure"],
                         help="Tipo de engine (default: usa parameters.json)")
    agent_p.add_argument("--risk-pct", type=float, default=None,
                         help="Override risk %% por trade (default: parameters.json)")
    agent_p.add_argument("--capital", type=float, default=None,
                         help="Override capital inicial backtest (default: parameters.json)")
    agent_p.add_argument("--max-trades", type=int, default=None,
                         help="Override max trades por día (default: parameters.json)")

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

    # CLI overrides for backtest tuning
    if args.risk_pct is not None:
        cfg.strategy.risk_pct = args.risk_pct
    if args.max_trades is not None:
        cfg.strategy.max_trades_per_day = args.max_trades
    if args.capital is not None:
        cfg.backtest.initial_capital = args.capital

    # Override environment in config for demo/real
    if env in ("demo", "real"):
        cfg.agent.environment = env

    if env == "backtest":
        asyncio.run(run_backtest(cfg, period=args.period,
                                 count=min(args.count, 1000), use_llm=use_llm,
                                 engine_type=args.engine))
    elif env == "analyze":
        # Agent analyze-only: LLM on, execution off
        agent = ArpaBoxAgent(cfg, use_llm=True, llm_can_execute=False)
        try:
            asyncio.run(agent.start())
        except KeyboardInterrupt:
            asyncio.run(agent.stop())
    else:
        # demo / real — bot or agent with execution
        agent = ArpaBoxAgent(
            cfg,
            use_llm=use_llm,
            llm_can_execute=use_llm,  # agent can execute, bot always executes
        )
        try:
            asyncio.run(agent.start())
        except KeyboardInterrupt:
            asyncio.run(agent.stop())


if __name__ == "__main__":
    main()
