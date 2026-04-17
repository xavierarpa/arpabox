"""Simulator API — config + run endpoints for bar-by-bar strategy replay."""

import asyncio
import json
import logging
import os
import re
import subprocess
import sys
from functools import partial
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..core.config import get_settings

router = APIRouter(tags=["simulator"])
logger = logging.getLogger(__name__)

# ── Constants (shared with backtest) ──────────────────────────

TIMEFRAME_MAP: dict[str, str] = {
    "1m": "OneMinute",
    "5m": "FiveMinutes",
    "15m": "FifteenMinutes",
    "30m": "ThirtyMinutes",
    "1H": "OneHour",
    "4H": "FourHours",
    "1D": "OneDay",
    "1W": "OneWeek",
}

SOURCES = {"etoro", "yahoo", "mt5"}

SOURCE_CWD: dict[str, str] = {
    "etoro": "scripts/platforms/etoro",
    "yahoo": "scripts/platforms/tradingview",
    "mt5": "scripts/platforms/metatrader5",
}

SESSIONS = {"always", "strict", "extended"}

SAFE_SYMBOL = re.compile(r"^[\w.\-/]+$")
SAFE_SCRIPT = re.compile(r"^[\w\-.]+\.py$")

YAHOO_SYMBOLS: list[dict[str, str]] = [
    {"symbol": "GOLD", "label": "GOLD (GC=F)", "group": "Commodities"},
    {"symbol": "XAUUSD", "label": "XAUUSD (GC=F)", "group": "Commodities"},
    {"symbol": "BTC", "label": "BTC (BTC-USD)", "group": "Crypto"},
    {"symbol": "ETH", "label": "ETH (ETH-USD)", "group": "Crypto"},
    {"symbol": "SOL", "label": "SOL (SOL-USD)", "group": "Crypto"},
    {"symbol": "EURUSD", "label": "EURUSD (EURUSD=X)", "group": "Forex"},
    {"symbol": "GBPUSD", "label": "GBPUSD (GBPUSD=X)", "group": "Forex"},
    {"symbol": "USDJPY", "label": "USDJPY (USDJPY=X)", "group": "Forex"},
    {"symbol": "SPX500", "label": "SPX500 (^GSPC)", "group": "Indices"},
    {"symbol": "NSDQ100", "label": "NSDQ100 (^NDX)", "group": "Indices"},
    {"symbol": "DJI", "label": "DJI (^DJI)", "group": "Indices"},
    {"symbol": "AAPL", "label": "AAPL", "group": "Stocks"},
    {"symbol": "TSLA", "label": "TSLA", "group": "Stocks"},
    {"symbol": "NVDA", "label": "NVDA", "group": "Stocks"},
    {"symbol": "MSFT", "label": "MSFT", "group": "Stocks"},
    {"symbol": "AMZN", "label": "AMZN", "group": "Stocks"},
    {"symbol": "META", "label": "META", "group": "Stocks"},
    {"symbol": "GOOG", "label": "GOOG", "group": "Stocks"},
]


# ── Models ────────────────────────────────────────────────────


class SimulatorConfigResponse(BaseModel):
    sources: list[dict[str, Any]]
    symbols: dict[str, list[dict[str, str]]]
    scripts: list[str]
    timeframes: list[str]
    sessions: list[dict[str, str]]
    defaults: dict[str, Any]


class SimulatorRunRequest(BaseModel):
    source: str
    symbol: str
    strategy: str
    period: str = "1H"
    count: int = Field(default=1000, ge=10, le=50000)
    capital: float = Field(default=10_000, ge=100)
    risk_pct: float = Field(default=0.01, ge=0.001, le=1.0)
    max_trades: int = Field(default=3, ge=1, le=50)
    session: str = "always"
    use_cache: bool = True
    strategy_inputs: dict[str, Any] = Field(default_factory=dict)


class SimulatorTrade(BaseModel):
    id: int
    dir: str
    entry_bar: int
    exit_bar: int | None = None
    entry_price: float
    exit_price: float | None = None
    sl: float
    tp: float | None = None
    pnl: float = 0.0
    pips: float = 0.0


class SimulatorBar(BaseModel):
    index: int
    indicators: dict[str, float | None] = Field(default_factory=dict)
    signals: list[dict[str, Any]] = Field(default_factory=list)
    active_trades: list[int] = Field(default_factory=list)
    equity: float = 0.0


class SimulatorCandle(BaseModel):
    t: str
    o: float
    h: float
    l: float
    c: float
    v: float


class SimulatorSummary(BaseModel):
    total_trades: int = 0
    won: int = 0
    lost: int = 0
    win_rate: float = 0.0
    pnl: float = 0.0
    profit_factor: float = 0.0
    max_drawdown: float = 0.0


class SimulatorRunResponse(BaseModel):
    candles: list[SimulatorCandle]
    bars: list[SimulatorBar]
    trades: list[SimulatorTrade]
    summary: SimulatorSummary


# ── Helpers ───────────────────────────────────────────────────

def _load_instruments(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    result: list[dict[str, str]] = []
    for inst in data.get("instruments", []):
        alias = inst.get("alias", "")
        label = f"{inst['symbol']} ({alias})" if alias else inst["symbol"]
        result.append({
            "symbol": inst["symbol"],
            "label": label,
            "group": inst.get("type", ""),
        })
    return result


# ── Endpoints ─────────────────────────────────────────────────


@router.get("/simulator/config")
async def get_simulator_config() -> SimulatorConfigResponse:
    """Return available sources, symbols, scripts, timeframes for the simulator form."""
    settings = get_settings()
    cfg = settings.arpabox_config
    root = settings.workspace_root
    bt = cfg.get("backtest", {})

    sources = [
        {"id": "etoro", "label": "eToro API", "enabled": True},
        {"id": "yahoo", "label": "Yahoo Finance", "enabled": True},
        {"id": "mt5", "label": "MetaTrader 5", "enabled": True},
    ]

    symbols: dict[str, list[dict[str, str]]] = {
        "etoro": _load_instruments(
            root / "scripts" / "platforms" / "etoro" / "config" / "instruments.json"
        ),
        "yahoo": YAHOO_SYMBOLS,
        "mt5": _load_instruments(
            root / "scripts" / "platforms" / "metatrader5" / "config" / "instruments.json"
        ),
    }

    py_dir = root / "scripts" / "pines" / "py"
    scripts: list[str] = []
    if py_dir.is_dir():
        scripts = sorted(
            f.name for f in py_dir.glob("*.py") if not f.name.startswith("__")
        )

    sessions = [
        {"value": "always", "label": "Always — no filter, 24/7"},
        {"value": "strict", "label": "Strict — London 09-10 + NY 15:30-16:30 UTC"},
        {"value": "extended", "label": "Extended — London 07-11 + NY 13:30-18 UTC"},
    ]

    defaults = {
        "source": bt.get("source", "etoro"),
        "period": bt.get("period", "1H"),
        "count": bt.get("count", 1000),
        "capital": bt.get("capital", 10_000),
        "risk_pct": bt.get("risk_pct", 0.01),
        "max_trades": bt.get("max_trades", 3),
        "session": bt.get("session", "always"),
        "use_cache": bt.get("use_cache", True),
    }

    return SimulatorConfigResponse(
        sources=sources,
        symbols=symbols,
        scripts=scripts,
        timeframes=list(TIMEFRAME_MAP.keys()),
        sessions=sessions,
        defaults=defaults,
    )


@router.post("/simulator/run")
async def run_simulator(req: SimulatorRunRequest) -> SimulatorRunResponse:
    """Run a single-symbol backtest and return bar-by-bar results for replay."""
    if req.source not in SOURCES:
        raise HTTPException(400, f"Invalid source: {req.source}")
    if not SAFE_SYMBOL.match(req.symbol):
        raise HTTPException(400, f"Invalid symbol: {req.symbol}")
    if not SAFE_SCRIPT.match(req.strategy):
        raise HTTPException(400, f"Invalid strategy: {req.strategy}")
    if req.session not in SESSIONS:
        raise HTTPException(400, f"Invalid session: {req.session}")
    if req.period not in TIMEFRAME_MAP:
        raise HTTPException(400, f"Invalid period: {req.period}")

    settings = get_settings()
    root = settings.workspace_root
    cwd = root / SOURCE_CWD.get(req.source, SOURCE_CWD["etoro"])

    period_internal = TIMEFRAME_MAP[req.period]

    # Build command — single symbol backtest
    if req.source == "yahoo":
        cmd = [
            sys.executable, "-m", "tools.main",
            "backtest", req.symbol,
            "--period", req.period,
            "--count", str(req.count),
            "--capital", str(req.capital),
            "--risk-pct", str(req.risk_pct),
            "--max-trades", str(req.max_trades),
            "--session", req.session,
            "--strategy", req.strategy,
        ]
    else:
        cmd = [
            sys.executable, "-m", "tools",
            "bot", "backtest",
            "--period", period_internal,
            "--symbol", req.symbol,
            "--count", str(req.count),
            "--capital", str(req.capital),
            "--risk-pct", str(req.risk_pct),
            "--max-trades", str(req.max_trades),
            "--session", req.session,
            "--strategy", req.strategy,
        ]

    if not req.use_cache:
        cmd.append("--no-cache")

    logger.info("Simulator run: %s (cwd=%s)", " ".join(cmd), cwd)

    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}

    try:
        loop = asyncio.get_running_loop()
        result = await asyncio.wait_for(
            loop.run_in_executor(
                None,
                partial(
                    subprocess.run,
                    cmd,
                    capture_output=True,
                    cwd=str(cwd),
                    timeout=300,
                    env=env,
                ),
            ),
            timeout=310,
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "Simulation timed out (300s)")
    except FileNotFoundError:
        raise HTTPException(500, "Python executable not found")

    if result.returncode != 0:
        stderr = result.stderr.decode(errors="replace")
        logger.error("Simulator failed (exit=%d): %s", result.returncode, stderr[:500])
        raise HTTPException(
            500,
            f"Strategy execution failed (exit {result.returncode}): {stderr[:300]}",
        )

    # Parse output — find the run directory and read results
    stdout = result.stdout.decode(errors="replace")

    # Locate backtest output directory from stdout or by finding latest run
    candles, bars, trades, summary = _parse_backtest_output(
        root, req.source, req.symbol, stdout
    )

    return SimulatorRunResponse(
        candles=candles,
        bars=bars,
        trades=trades,
        summary=summary,
    )


def _parse_backtest_output(
    root: Path,
    source: str,
    symbol: str,
    stdout: str,
) -> tuple[list[SimulatorCandle], list[SimulatorBar], list[SimulatorTrade], SimulatorSummary]:
    """Parse backtest results from log files into simulator response format."""
    platform_map = {"etoro": "etoro", "yahoo": "tradingview", "mt5": "metatrader5"}
    platform = platform_map.get(source, source)
    bt_root = root / "logs" / platform / "backtest"

    # Find latest run directory
    run_dir = _find_latest_run(bt_root)
    if not run_dir:
        return [], [], [], SimulatorSummary()

    # Read candles
    candles: list[SimulatorCandle] = []
    candle_file = run_dir / symbol / "candles.json"
    if candle_file.exists():
        with open(candle_file, encoding="utf-8") as f:
            raw = json.load(f)
        for c in raw:
            candles.append(SimulatorCandle(
                t=c.get("t", ""),
                o=c.get("o", 0),
                h=c.get("h", 0),
                l=c.get("l", 0),
                c=c.get("c", 0),
                v=c.get("v", 0),
            ))

    # Read trades
    trades: list[SimulatorTrade] = []
    trades_file = run_dir / "trades.jsonl"
    if trades_file.exists():
        with open(trades_file, encoding="utf-8") as f:
            for i, line in enumerate(f):
                line = line.strip()
                if not line:
                    continue
                try:
                    t = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if t.get("symbol") != symbol:
                    continue
                trades.append(SimulatorTrade(
                    id=i + 1,
                    dir=t.get("dir", "LONG"),
                    entry_bar=_find_bar_index(candles, t.get("t_in", "")),
                    exit_bar=_find_bar_index(candles, t.get("t_out", "")) if t.get("t_out") else None,
                    entry_price=t.get("entry", 0),
                    exit_price=t.get("exit"),
                    sl=t.get("sl", [{}])[0].get("p", 0) if isinstance(t.get("sl"), list) and t.get("sl") else 0,
                    pnl=t.get("pnl", 0),
                    pips=t.get("pips", 0),
                ))

    # Build per-bar state
    bars = _build_bars(candles, trades)

    # Build summary
    summary = _build_summary(trades)

    return candles, bars, trades, summary


def _find_latest_run(bt_root: Path) -> Path | None:
    """Find the most recently modified backtest run directory."""
    if not bt_root.is_dir():
        return None
    dirs = [d for d in bt_root.iterdir() if d.is_dir()]
    if not dirs:
        return None
    return max(dirs, key=lambda d: d.stat().st_mtime)


def _find_bar_index(candles: list[SimulatorCandle], timestamp: str) -> int:
    """Find the candle index closest to a timestamp."""
    if not timestamp or not candles:
        return 0
    for i, c in enumerate(candles):
        if c.t >= timestamp:
            return i
    return len(candles) - 1


def _build_bars(
    candles: list[SimulatorCandle],
    trades: list[SimulatorTrade],
) -> list[SimulatorBar]:
    """Build per-bar state from candles and trades."""
    bars: list[SimulatorBar] = []
    equity = 10_000.0  # Will be overridden by actual capital

    for i in range(len(candles)):
        active_trades: list[int] = []
        signals: list[dict[str, Any]] = []

        for t in trades:
            # Trade active on this bar
            exit_bar = t.exit_bar if t.exit_bar is not None else len(candles)
            if t.entry_bar <= i < exit_bar:
                active_trades.append(t.id)

            # Signal on entry bar
            if t.entry_bar == i:
                signals.append({
                    "type": "entry",
                    "dir": t.dir,
                    "price": t.entry_price,
                    "trade_id": t.id,
                })

            # Signal on exit bar
            if t.exit_bar == i:
                signals.append({
                    "type": "exit",
                    "dir": t.dir,
                    "price": t.exit_price,
                    "trade_id": t.id,
                    "pnl": t.pnl,
                })

        bars.append(SimulatorBar(
            index=i,
            active_trades=active_trades,
            signals=signals,
            equity=equity,
        ))

    return bars


def _build_summary(trades: list[SimulatorTrade]) -> SimulatorSummary:
    """Compute summary stats from trades."""
    if not trades:
        return SimulatorSummary()

    completed = [t for t in trades if t.exit_bar is not None]
    won = [t for t in completed if t.pnl > 0]
    lost = [t for t in completed if t.pnl <= 0]
    total_profit = sum(t.pnl for t in won)
    total_loss = abs(sum(t.pnl for t in lost))
    pf = total_profit / total_loss if total_loss > 0 else 0.0

    # Max drawdown
    equity = 0.0
    peak = 0.0
    max_dd = 0.0
    for t in completed:
        equity += t.pnl
        if equity > peak:
            peak = equity
        dd = peak - equity
        if dd > max_dd:
            max_dd = dd

    return SimulatorSummary(
        total_trades=len(completed),
        won=len(won),
        lost=len(lost),
        win_rate=len(won) / len(completed) if completed else 0.0,
        pnl=sum(t.pnl for t in completed),
        profit_factor=round(pf, 2),
        max_drawdown=round(max_dd, 2),
    )
