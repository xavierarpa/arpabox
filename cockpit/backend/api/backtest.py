"""Backtest API — config defaults, symbols, scripts, and execution."""

import asyncio
import json
import logging
import os
import re
import subprocess
import sys
from functools import partial
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..core.config import get_settings

router = APIRouter(tags=["backtest"])
logger = logging.getLogger(__name__)

# ── Constants ────────────────────────────────────────────────────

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

RANGE_CAPABILITIES: dict[str, list[str]] = {
    "etoro": ["count"],
    "yahoo": ["count", "period", "dates"],
    "mt5": ["count", "dates"],
}

SESSIONS = {"always", "strict", "extended"}


# ── Yahoo inline symbols ─────────────────────────────────────────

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


# ── Request / Response models ────────────────────────────────────


class BacktestConfigResponse(BaseModel):
    """Pre-filled defaults + available options for the backtest form."""

    defaults: dict[str, Any]
    sources: list[dict[str, Any]]
    symbols: dict[str, list[dict[str, str]]]
    scripts: list[str]
    timeframes: list[str]
    sessions: list[dict[str, str]]
    range_capabilities: dict[str, list[str]]
    range_periods: list[str]


class BacktestRunRequest(BaseModel):
    source: str
    symbols: list[str] = Field(min_length=1)
    indicator: str = ""
    strategy: str = ""
    period: str = "1m"
    range_mode: str = "count"
    count: int = 1000
    range_period: str = "1y"
    range_start: str = ""
    range_end: str = ""
    capital: float = 10_000
    risk_pct: float = 0.01
    max_trades: int = 3
    session: str = "always"
    use_cache: bool = True


class BacktestRunResponse(BaseModel):
    exit_code: int
    stdout: str
    stderr: str


# ── Helpers ──────────────────────────────────────────────────────

SAFE_SYMBOL = re.compile(r"^[\w.\-/]+$")
SAFE_SCRIPT = re.compile(r"^[\w\-.]+\.py$")


def _load_instruments(path: Path) -> list[dict[str, str]]:
    """Load instruments from a JSON config file."""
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


def _resolve_period(tv_notation: str) -> str:
    """Convert TV notation (1m, 5m, 1H, ...) to internal name."""
    return TIMEFRAME_MAP.get(tv_notation, "OneMinute")


# ── Endpoints ────────────────────────────────────────────────────


@router.get("/backtest/config")
async def get_backtest_config() -> BacktestConfigResponse:
    """Return form defaults, available sources, symbols, scripts, etc."""
    settings = get_settings()
    cfg = settings.arpabox_config
    root = settings.workspace_root
    bt = cfg.get("backtest", {})

    # Defaults from arpabox.toml
    defaults = {
        "source": bt.get("source", "etoro"),
        "symbols": bt.get("symbols", ["GOLD.24-7"]),
        "period": bt.get("period", "1m"),
        "count": bt.get("count", 1000),
        "range_mode": bt.get("range_mode", "count"),
        "range_period": bt.get("range_period", "1y"),
        "range_start": bt.get("range_start", ""),
        "range_end": bt.get("range_end", ""),
        "capital": bt.get("capital", 10_000),
        "risk_pct": bt.get("risk_pct", 0.01),
        "max_trades": bt.get("max_trades", 3),
        "session": bt.get("session", "always"),
        "use_cache": bt.get("use_cache", True),
    }

    # Sources
    sources = [
        {"id": "etoro", "label": "eToro API", "enabled": True},
        {"id": "yahoo", "label": "Yahoo Finance", "enabled": True},
        {"id": "mt5", "label": "MetaTrader 5", "enabled": True},
    ]

    # Symbols per source
    symbols: dict[str, list[dict[str, str]]] = {
        "etoro": _load_instruments(
            root / "scripts" / "platforms" / "etoro" / "config" / "instruments.json"
        ),
        "yahoo": YAHOO_SYMBOLS,
        "mt5": _load_instruments(
            root / "scripts" / "platforms" / "metatrader5" / "config" / "instruments.json"
        ),
    }

    # Available Python scripts (transpiled from Pine)
    py_dir = root / "scripts" / "pines" / "py"
    scripts: list[str] = []
    if py_dir.is_dir():
        scripts = sorted(
            f.name for f in py_dir.glob("*.py") if not f.name.startswith("__")
        )

    # Sessions
    sessions = [
        {"value": "always", "label": "Always — no filter, 24/7"},
        {"value": "strict", "label": "Strict — London 09-10 + NY 15:30-16:30 UTC"},
        {"value": "extended", "label": "Extended — London 07-11 + NY 13:30-18 UTC"},
    ]

    return BacktestConfigResponse(
        defaults=defaults,
        sources=sources,
        symbols=symbols,
        scripts=scripts,
        timeframes=list(TIMEFRAME_MAP.keys()),
        sessions=sessions,
        range_capabilities=RANGE_CAPABILITIES,
        range_periods=["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "max"],
    )


@router.post("/backtest/run")
async def run_backtest(req: BacktestRunRequest) -> BacktestRunResponse:
    """Execute a backtest and return stdout/stderr."""
    # Validate source
    if req.source not in SOURCES:
        raise HTTPException(400, f"Invalid source: {req.source}")

    # Validate symbols
    for sym in req.symbols:
        if not SAFE_SYMBOL.match(sym):
            raise HTTPException(400, f"Invalid symbol: {sym}")

    # Validate scripts
    for script in [req.indicator, req.strategy]:
        if script and not SAFE_SCRIPT.match(script):
            raise HTTPException(400, f"Invalid script name: {script}")

    # Validate session
    if req.session not in SESSIONS:
        raise HTTPException(400, f"Invalid session: {req.session}")

    # Validate period
    if req.period not in TIMEFRAME_MAP:
        raise HTTPException(400, f"Invalid period: {req.period}")

    settings = get_settings()
    root = settings.workspace_root
    cwd = root / SOURCE_CWD.get(req.source, SOURCE_CWD["etoro"])

    # Build command based on source
    if req.source == "yahoo":
        cmd = _build_cmd_yahoo(req)
    elif req.source == "mt5":
        cmd = _build_cmd_mt5(req)
    else:
        cmd = _build_cmd_etoro(req)

    logger.info("Running backtest: %s (cwd=%s)", " ".join(cmd), cwd)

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
                    timeout=600,
                    env=env,
                ),
            ),
            timeout=610,
        )
        return BacktestRunResponse(
            exit_code=result.returncode,
            stdout=result.stdout.decode(errors="replace"),
            stderr=result.stderr.decode(errors="replace"),
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "Backtest timed out (600s)")
    except FileNotFoundError:
        raise HTTPException(500, "Python executable not found")


def _build_cmd_etoro(req: BacktestRunRequest) -> list[str]:
    """Build eToro CLI command."""
    period_internal = _resolve_period(req.period)
    cmd = [
        sys.executable, "-m", "tools",
        "bot", "backtest",
        "--period", period_internal,
        "--symbol", *req.symbols,
        "--capital", str(req.capital),
        "--risk-pct", str(req.risk_pct),
        "--max-trades", str(req.max_trades),
        "--session", req.session,
    ]

    if req.range_mode == "count":
        cmd.extend(["--count", str(req.count)])
    elif req.range_mode == "period":
        cmd.extend(["--range-period", req.range_period])
    elif req.range_mode == "dates":
        cmd.extend(["--from", req.range_start])
        if req.range_end:
            cmd.extend(["--to", req.range_end])

    if not req.use_cache:
        cmd.append("--no-cache")

    if req.indicator:
        cmd.extend(["--indicator", req.indicator])
    if req.strategy:
        cmd.extend(["--strategy", req.strategy])

    return cmd


def _build_cmd_mt5(req: BacktestRunRequest) -> list[str]:
    """Build MT5 CLI command."""
    period_internal = _resolve_period(req.period)
    cmd = [
        sys.executable, "-m", "tools",
        "bot", "backtest",
        "--period", period_internal,
        "--capital", str(req.capital),
        "--risk-pct", str(req.risk_pct),
        "--max-trades", str(req.max_trades),
        "--session", req.session,
    ]

    if req.range_mode == "count":
        cmd.extend(["--count", str(req.count)])
    elif req.range_mode == "dates":
        cmd.extend(["--from", req.range_start])
        if req.range_end:
            cmd.extend(["--to", req.range_end])

    return cmd


def _build_cmd_yahoo(req: BacktestRunRequest) -> list[str]:
    """Build Yahoo/TradingView CLI command."""
    cmd = [
        sys.executable, "-m", "tools.main",
        "backtest", *req.symbols,
        "--period", req.period,
        "--capital", str(req.capital),
        "--risk-pct", str(req.risk_pct),
        "--max-trades", str(req.max_trades),
        "--session", req.session,
    ]

    if req.range_mode == "count":
        cmd.extend(["--count", str(req.count)])
    elif req.range_mode == "period":
        cmd.extend(["--range-period", req.range_period])
    elif req.range_mode == "dates":
        cmd.extend(["--from", req.range_start])
        if req.range_end:
            cmd.extend(["--to", req.range_end])

    if not req.use_cache:
        cmd.append("--no-cache")

    if req.indicator:
        cmd.extend(["--indicator", req.indicator])
    if req.strategy:
        cmd.extend(["--strategy", req.strategy])

    return cmd
