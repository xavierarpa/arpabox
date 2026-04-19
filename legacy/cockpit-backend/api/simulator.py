"""Simulator API — direct Python execution, zero disk writes."""

import asyncio
import json
import logging
import os
import re
import uuid
from functools import partial
from pathlib import Path
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..core.config import get_settings

# ArpaBox core (editable install)
from arpabox.backtest.candle_cache import CandleCache
from arpabox.backtest.candle_parser import parse_candles
from arpabox.backtest.runner import run_pine_strategy
from arpabox.data.yahoo import (
    fetch_candles as yahoo_fetch_candles,
    get_point_value as yahoo_point_value,
    resample_to_4h,
    resolve_ticker,
)
from arpabox.strategy.types import Candle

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

SOURCES = {"etoro", "yahoo"}

SESSIONS = {"always", "strict", "extended"}

ETORO_BASE_URL = "https://public-api.etoro.com/api/v1"

YAHOO_INTERVAL: dict[str, str] = {
    "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m",
    "1H": "60m", "4H": "60m", "1D": "1d", "1W": "1wk",
}

BARS_PER_TRADING_DAY: dict[str, float] = {
    "1m": 390, "5m": 78, "15m": 26, "30m": 13,
    "1H": 7, "4H": 2, "1D": 1, "1W": 0.2,
}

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
    strategy: str = ""  # empty = manual mode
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


def _is_strategy_pine(pine_path: Path) -> bool:
    """Check if a .pine file declares strategy() (not indicator())."""
    try:
        with open(pine_path, encoding="utf-8") as f:
            for line in f:
                stripped = line.strip()
                if stripped.startswith("strategy("):
                    return True
                if stripped.startswith("indicator("):
                    return False
    except OSError:
        return False
    return False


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
    ]

    symbols: dict[str, list[dict[str, str]]] = {
        "etoro": _load_instruments(
            root / "scripts" / "platforms" / "etoro" / "config" / "instruments.json"
        ),
        "yahoo": YAHOO_SYMBOLS,
    }

    # Only list strategy scripts (not indicators)
    pine_dir = root / "scripts" / "pines" / "pine"
    py_dir = root / "scripts" / "pines" / "py"
    scripts: list[str] = []
    if py_dir.is_dir():
        for f in sorted(py_dir.glob("*.py")):
            if f.name.startswith("__"):
                continue
            # Check if corresponding .pine declares strategy()
            pine_file = pine_dir / f.name.replace(".py", ".pine")
            if pine_file.exists() and _is_strategy_pine(pine_file):
                scripts.append(f.name)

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
    """Fetch candles + run strategy in-process. Zero disk writes."""
    if req.source not in SOURCES:
        raise HTTPException(400, f"Invalid source: {req.source}")
    if not SAFE_SYMBOL.match(req.symbol):
        raise HTTPException(400, f"Invalid symbol: {req.symbol}")
    if req.strategy and not SAFE_SCRIPT.match(req.strategy):
        raise HTTPException(400, f"Invalid strategy: {req.strategy}")
    if req.session not in SESSIONS:
        raise HTTPException(400, f"Invalid session: {req.session}")
    if req.period not in TIMEFRAME_MAP:
        raise HTTPException(400, f"Invalid period: {req.period}")

    settings = get_settings()
    root = settings.workspace_root

    # 1. Fetch candles (no logs written)
    candles = await _fetch_candles(req, root)
    if not candles:
        raise HTTPException(400, "No candle data returned. Check symbol/period.")

    # Ensure ascending time order (eToro API returns descending)
    candles.sort(key=lambda c: c.timestamp)

    logger.info(
        "Simulator: %s %s — %d candles, strategy=%s",
        req.source, req.symbol, len(candles), req.strategy or "Manual",
    )

    sim_candles = [
        SimulatorCandle(
            t=c.timestamp, o=c.open, h=c.high,
            l=c.low, c=c.close, v=c.volume,
        )
        for c in candles
    ]

    # Manual mode: just return candles, no strategy execution
    if not req.strategy:
        bars = _build_bars(sim_candles, [])
        return SimulatorRunResponse(
            candles=sim_candles, bars=bars, trades=[], summary=SimulatorSummary(),
        )

    # 2. Resolve point value
    pv = _get_point_value(req.source, req.symbol, root)

    # 3. Run strategy (sync → executor, no logs written)
    overrides = req.strategy_inputs if req.strategy_inputs else None
    loop = asyncio.get_running_loop()
    try:
        bt_result = await asyncio.wait_for(
            loop.run_in_executor(
                None,
                partial(
                    run_pine_strategy,
                    candles,
                    req.capital,
                    pv,
                    req.risk_pct,
                    overrides,
                    req.strategy,
                ),
            ),
            timeout=120,
        )
    except FileNotFoundError as exc:
        raise HTTPException(400, f"Strategy file not found: {exc}")
    except Exception as exc:
        logger.exception("Strategy execution failed")
        raise HTTPException(500, f"Strategy error: {exc}")

    # 4. Convert to simulator response
    sim_trades = _convert_trades(bt_result.trades, sim_candles, pv)
    bars = _build_bars(sim_candles, sim_trades)
    summary = _build_summary(sim_trades)

    return SimulatorRunResponse(
        candles=sim_candles, bars=bars, trades=sim_trades, summary=summary,
    )


# ── Data fetching (no disk writes) ────────────────────────────


async def _fetch_candles(req: SimulatorRunRequest, root: Path) -> list[Candle]:
    """Fetch candles from the requested source."""
    if req.source == "yahoo":
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            None, partial(_fetch_yahoo, req.symbol, req.period, req.count),
        )
    if req.source == "etoro":
        return await _fetch_etoro(req.symbol, req.period, req.count, req.use_cache, root)
    raise HTTPException(400, f"Source '{req.source}' not supported in simulator")


def _fetch_yahoo(symbol: str, period: str, count: int) -> list[Candle]:
    """Fetch from Yahoo Finance. Handles 4H via 1H resample."""
    ticker = resolve_ticker(symbol)
    needs_4h = period == "4H"
    fetch_count = count * 5 if needs_4h else count
    yahoo_period = _estimate_yahoo_period(period, fetch_count)
    interval = YAHOO_INTERVAL.get(period, "1d")

    candles = yahoo_fetch_candles(ticker, period=yahoo_period, interval=interval)
    if needs_4h:
        candles = resample_to_4h(candles)
    return candles[-count:]


async def _fetch_etoro(
    symbol: str, period: str, count: int, use_cache: bool, root: Path,
) -> list[Candle]:
    """Fetch from eToro: cache first, then direct API call."""
    etoro_period = TIMEFRAME_MAP.get(period, "OneHour")
    cache_dir = root / "logs" / "etoro" / "cache" / "candles"

    # Try cache
    if use_cache and cache_dir.is_dir():
        cache = CandleCache(cache_dir)
        cached = cache.get(symbol, etoro_period, count)
        if cached:
            logger.info("Simulator etoro cache hit: %s %s", symbol, etoro_period)
            return parse_candles(cached)[-count:]

    # Resolve instrument ID
    iid, _pv = _resolve_etoro_instrument(root, symbol)
    if not iid:
        raise HTTPException(
            400,
            f"Symbol '{symbol}' not in etoro instruments.json. "
            "Use Yahoo source or run a backtest first to populate cache.",
        )

    # Need API keys
    api_key = os.getenv("ETORO_API_KEY", "")
    user_key = os.getenv("ETORO_USER_KEY_DEMO", "")
    if not api_key or not user_key:
        raise HTTPException(
            400,
            "eToro API keys not set (ETORO_API_KEY / ETORO_USER_KEY_DEMO). "
            "Use Yahoo source or run a backtest first to populate cache.",
        )

    # Direct API call
    url = (
        f"{ETORO_BASE_URL}/market-data/instruments/{iid}"
        f"/history/candles/desc/{etoro_period}/{count}"
    )
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(url, headers={
            "x-api-key": api_key,
            "x-user-key": user_key,
            "x-request-id": str(uuid.uuid4()),
        })
        if resp.status_code != 200:
            raise HTTPException(502, f"eToro API error {resp.status_code}")
        data = resp.json()

    # Flatten nested response: {"candles": [{"candles": [...]}]}
    raw_candles: list[dict[str, Any]] = []
    for group in data.get("candles", []):
        raw_candles.extend(group.get("candles", []))

    # Persist to cache for next time
    if use_cache:
        cache_dir.mkdir(parents=True, exist_ok=True)
        cache = CandleCache(cache_dir)
        cache.put(symbol, etoro_period, raw_candles)

    return parse_candles(raw_candles)[-count:]


def _estimate_yahoo_period(interval_key: str, count: int) -> str:
    """Estimate yahoo `period` param from interval key and candle count."""
    bpd = BARS_PER_TRADING_DAY.get(interval_key, 7)
    days = count / bpd if bpd > 0 else count * 7
    days *= 1.5  # buffer for weekends / holidays
    if days <= 5:
        return "5d"
    if days <= 30:
        return "1mo"
    if days <= 90:
        return "3mo"
    if days <= 180:
        return "6mo"
    if days <= 365:
        return "1y"
    if days <= 730:
        return "2y"
    if days <= 1825:
        return "5y"
    return "max"


# ── Instrument helpers ────────────────────────────────────────


def _resolve_etoro_instrument(root: Path, symbol: str) -> tuple[int | None, float]:
    """Resolve eToro symbol → (instrument_id, point_value)."""
    path = root / "scripts" / "platforms" / "etoro" / "config" / "instruments.json"
    if not path.exists():
        return None, 1.0
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    for inst in data.get("instruments", []):
        if inst.get("symbol") == symbol or inst.get("alias") == symbol:
            return inst.get("instrument_id"), inst.get("point_value", 1.0)
    return None, 1.0


def _get_point_value(source: str, symbol: str, root: Path) -> float:
    """Get point value for position sizing."""
    if source == "yahoo":
        return yahoo_point_value(resolve_ticker(symbol))
    if source == "etoro":
        _, pv = _resolve_etoro_instrument(root, symbol)
        return pv
    return 1.0


def _convert_trades(
    trades: list[Any],
    candles: list[SimulatorCandle],
    point_value: float,
) -> list[SimulatorTrade]:
    """Convert BacktestResult.trades → SimulatorTrade list."""
    result: list[SimulatorTrade] = []
    for i, t in enumerate(trades):
        sign = 1.0 if t.direction == "LONG" else -1.0
        raw_pnl = (t.exit_price - t.entry_price) * sign if t.exit_price else 0.0
        pips = raw_pnl / point_value if point_value else 0.0
        result.append(SimulatorTrade(
            id=i + 1,
            dir=t.direction,
            entry_bar=_find_bar_index(candles, t.entry_time),
            exit_bar=_find_bar_index(candles, t.exit_time) if t.exit_time else None,
            entry_price=t.entry_price,
            exit_price=t.exit_price,
            sl=t.sl[0].p if t.sl else 0.0,
            tp=t.tp[0].p if t.tp else None,
            pnl=round(raw_pnl, 2),
            pips=round(pips, 1),
        ))
    return result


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


# ── Save simulation as report ────────────────────────────────

SAFE_REPORT_NAME = re.compile(r"^[\w\- ]+$")


class SaveReportRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    symbol: str
    candles: list[SimulatorCandle]
    trades: list[dict[str, Any]]  # Merged strategy + manual trades (frontend format)
    summary: dict[str, Any]
    capital: float = 10_000


class SaveReportResponse(BaseModel):
    platform: str
    run_id: str


@router.post("/simulator/save-report")
async def save_report(req: SaveReportRequest) -> SaveReportResponse:
    """Save a simulator session as a backtest report on disk."""
    if not SAFE_REPORT_NAME.match(req.name):
        raise HTTPException(400, "Invalid report name. Use letters, numbers, spaces, hyphens, underscores.")

    settings = get_settings()
    logs_root = settings.workspace_root / settings.arpabox_config.get("logs", {}).get("base_dir", "logs")

    from datetime import datetime, timezone
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d_%H%M")
    run_id = f"{ts}_{req.name}"

    run_dir = logs_root / "simulator" / "backtest" / run_id
    sym_dir = run_dir / req.symbol
    sym_dir.mkdir(parents=True, exist_ok=True)

    # 1. candles.json
    candle_dicts = [c.model_dump() for c in req.candles]
    with open(sym_dir / "candles.json", "w", encoding="utf-8") as f:
        json.dump(candle_dicts, f)

    # 2. trades.jsonl — convert from simulator format to log format
    with open(sym_dir / "trades.jsonl", "w", encoding="utf-8") as f:
        for t in req.trades:
            entry_bar = t.get("entry_bar", 0)
            exit_bar = t.get("exit_bar")
            t_in = req.candles[entry_bar].t if entry_bar < len(req.candles) else ""
            t_out = req.candles[exit_bar].t if exit_bar is not None and exit_bar < len(req.candles) else ""
            reason = t.get("status", t.get("reason", ""))
            # Build SL/TP arrays from history or fallback to single value
            sl_history = t.get("sl_history", [])
            tp_history = t.get("tp_history", [])
            if sl_history:
                sl_arr = [{"t": req.candles[m["bar"]].t if m["bar"] < len(req.candles) else t_in, "p": m["price"]} for m in sl_history]
            else:
                sl_arr = [{"t": t_in, "p": t.get("sl", 0)}]
            if tp_history:
                tp_arr = [{"t": req.candles[m["bar"]].t if m["bar"] < len(req.candles) else t_in, "p": m["price"]} for m in tp_history]
            else:
                tp_arr = [{"t": t_in, "p": t["tp"]}] if t.get("tp") is not None else []

            log_trade = {
                "dir": t.get("dir", "LONG"),
                "entry": t.get("entry_price", 0),
                "exit": t.get("exit_price"),
                "t_in": t_in,
                "t_out": t_out,
                "reason": reason,
                "sl": sl_arr,
                "tp": tp_arr,
                "pnl": t.get("pnl", 0),
            }
            f.write(json.dumps(log_trade) + "\n")

    # 3. summary.json — match backtest log format
    s = req.summary
    completed = [t for t in req.trades if t.get("exit_bar") is not None]
    wins = [t for t in completed if (t.get("pnl") or 0) > 0]
    losses = [t for t in completed if (t.get("pnl") or 0) <= 0]
    total_pnl = sum(t.get("pnl", 0) for t in completed)
    win_pnls = [t["pnl"] for t in wins]
    loss_pnls = [t["pnl"] for t in losses]
    avg_win = sum(win_pnls) / len(win_pnls) if win_pnls else 0.0
    avg_loss = sum(loss_pnls) / len(loss_pnls) if loss_pnls else 0.0
    win_rate = len(wins) / len(completed) if completed else 0.0
    gross_profit = sum(p for p in win_pnls)
    gross_loss = abs(sum(p for p in loss_pnls))
    pf = gross_profit / gross_loss if gross_loss > 0 else 0.0

    summary_data = {
        "metrics": {
            "total_trades": len(completed),
            "wins": len(wins),
            "losses": len(losses),
            "win_rate": round(win_rate, 4),
            "avg_win": round(avg_win, 2),
            "avg_loss": round(avg_loss, 2),
            "profit_factor": round(pf, 4),
            "expectancy": round(avg_win * win_rate + avg_loss * (1 - win_rate), 2) if completed else 0,
            "max_drawdown_pct": 0.0,
            "max_drawdown_abs": 0.0,
            "net_pnl": round(total_pnl, 2),
            "worst_instrument_drawdown_pct": 0.0,
            "avg_sharpe_ratio": 0.0,
            "sharpe_ratio": 0.0,
            "risk_of_ruin": 0.0,
            "kelly_fraction": 0.0,
        },
        "initial_capital": req.capital,
        "final_equity": round(req.capital + total_pnl, 2),
        "trade_stats": {"sl_moved_to_be": 0, "sl_trailed": 0},
    }
    with open(sym_dir / "summary.json", "w", encoding="utf-8") as f:
        json.dump(summary_data, f, indent=2)

    # 4. Consolidated summary at run root
    with open(run_dir / "summary.json", "w", encoding="utf-8") as f:
        consolidated = {
            "instruments": 1,
            "period": "Simulator",
            "candles": len(req.candles),
            "initial_capital_per_instrument": req.capital,
            "total_initial_capital": req.capital,
            "total_final_equity": round(req.capital + total_pnl, 2),
            "metrics": summary_data["metrics"],
            "trade_stats": summary_data["trade_stats"],
        }
        json.dump(consolidated, f, indent=2)

    return SaveReportResponse(platform="simulator", run_id=run_id)
