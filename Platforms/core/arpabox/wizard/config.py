"""Carga arpabox.toml y define constantes del wizard."""

from __future__ import annotations

import json
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

if sys.version_info >= (3, 11):
    import tomllib
else:
    try:
        import tomli as tomllib  # type: ignore[no-redef]
    except ImportError as exc:
        raise SystemExit("Python 3.11+ requerido (o instala 'tomli')") from exc


# ── Timeframe: notación TV → strings internos del core ──────────────────────

TIMEFRAME_MAP: dict[str, str] = {
    "1m":  "OneMinute",
    "5m":  "FiveMinutes",
    "15m": "FifteenMinutes",
    "30m": "ThirtyMinutes",
    "1H":  "OneHour",
    "4H":  "FourHours",
    "1D":  "OneDay",
    "1W":  "OneWeek",
}

TIMEFRAME_LABELS: list[str] = list(TIMEFRAME_MAP.keys())


# ── Plataformas (usado por operate, logs_menu) ──────────────────────────────

PLATFORMS: dict[str, dict[str, Any]] = {
    "Etoro":        {"enabled": True,  "cwd": "Platforms/Etoro"},
    "MetaTrader 5": {"enabled": False, "cwd": "Platforms/MetaTrader 5"},
    "TradingView":  {"enabled": False, "cwd": "Platforms/TradingView"},
}


# ── Fuentes de datos (backtest) ─────────────────────────────────────────────

DATA_SOURCES: dict[str, dict[str, Any]] = {
    "etoro": {
        "label": "eToro API",
        "desc": "Public REST, OHLCV directas",
        "enabled": True,
        "cwd": "Platforms/Etoro",
    },
    "yahoo": {
        "label": "Yahoo Finance",
        "desc": "Gratis, sin API key (yfinance)",
        "enabled": True,
        "cwd": "Platforms/TradingView",
    },
    "mt5": {
        "label": "MetaTrader 5",
        "desc": "Terminal local MT5  [requiere MT5 abierto]",
        "enabled": True,
        "cwd": "Platforms/MetaTrader 5",
    },
    "csv": {
        "label": "CSV Local",
        "desc": "Carga tu propio dataset OHLCV",
        "enabled": False,
        "cwd": "",
    },
    "ibkr": {
        "label": "Interactive Brokers",
        "desc": "TWS API — datos institucionales",
        "enabled": False,
        "cwd": "Platforms/InteractiveBrokers",
    },
}

RANGE_CAPABILITIES: dict[str, list[str]] = {
    "etoro": ["count"],
    "yahoo": ["count", "period", "dates"],
    "mt5":   ["count", "dates"],
    "csv":   ["dates"],
    "ibkr":  ["count", "dates"],
}

RANGE_PERIODS: list[str] = ["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "max"]


# ── Sesiones y engines ──────────────────────────────────────────────────────

SESSIONS: list[dict[str, str]] = [
    {"value": "always",   "label": "always   — sin filtro, opera 24/7"},
    {"value": "strict",   "label": "strict   — Londres 09-10 + NY 15:30-16:30 UTC"},
    {"value": "extended", "label": "extended — Londres 07-11 + NY 13:30-18 UTC"},
]

ENGINES: list[str] = ["box", "bubble", "structure", "pivot"]


# ── Símbolos por fuente (Yahoo inline, eToro/MT5 desde JSON) ────────────────

_YAHOO_SYMBOLS: list[dict[str, str]] = [
    {"symbol": "GOLD",    "label": "GOLD          (GC=F)",      "group": "Commodities"},
    {"symbol": "SILVER",  "label": "SILVER        (SI=F)",      "group": "Commodities"},
    {"symbol": "OIL",     "label": "OIL           (CL=F)",      "group": "Commodities"},
    {"symbol": "NATGAS",  "label": "NATGAS        (NG=F)",      "group": "Commodities"},
    {"symbol": "COPPER",  "label": "COPPER        (HG=F)",      "group": "Commodities"},
    {"symbol": "BTC",     "label": "BTC           (BTC-USD)",    "group": "Crypto"},
    {"symbol": "ETH",     "label": "ETH           (ETH-USD)",    "group": "Crypto"},
    {"symbol": "SOL",     "label": "SOL           (SOL-USD)",    "group": "Crypto"},
    {"symbol": "XRP",     "label": "XRP           (XRP-USD)",    "group": "Crypto"},
    {"symbol": "BNB",     "label": "BNB           (BNB-USD)",    "group": "Crypto"},
    {"symbol": "ADA",     "label": "ADA           (ADA-USD)",    "group": "Crypto"},
    {"symbol": "EURUSD",  "label": "EURUSD        (EURUSD=X)",   "group": "Forex"},
    {"symbol": "USDJPY",  "label": "USDJPY        (JPY=X)",     "group": "Forex"},
    {"symbol": "GBPUSD",  "label": "GBPUSD        (GBPUSD=X)",   "group": "Forex"},
    {"symbol": "AUDUSD",  "label": "AUDUSD        (AUDUSD=X)",   "group": "Forex"},
    {"symbol": "USDCAD",  "label": "USDCAD        (CAD=X)",     "group": "Forex"},
    {"symbol": "USDCHF",  "label": "USDCHF        (CHF=X)",     "group": "Forex"},
    {"symbol": "NZDUSD",  "label": "NZDUSD        (NZDUSD=X)",   "group": "Forex"},
    {"symbol": "SPX500",  "label": "SPX500        (^GSPC)",      "group": "Indices"},
    {"symbol": "NSDQ100", "label": "NSDQ100       (^NDX)",       "group": "Indices"},
    {"symbol": "DJI",     "label": "DJI           (^DJI)",       "group": "Indices"},
    {"symbol": "DAX",     "label": "DAX           (^GDAXI)",     "group": "Indices"},
    {"symbol": "AAPL",    "label": "AAPL",                       "group": "Stocks"},
    {"symbol": "MSFT",    "label": "MSFT",                       "group": "Stocks"},
    {"symbol": "NVDA",    "label": "NVDA",                       "group": "Stocks"},
    {"symbol": "AMZN",    "label": "AMZN",                       "group": "Stocks"},
    {"symbol": "GOOG",    "label": "GOOG",                       "group": "Stocks"},
    {"symbol": "META",    "label": "META",                       "group": "Stocks"},
    {"symbol": "TSLA",    "label": "TSLA",                       "group": "Stocks"},
]


def load_source_symbols(root: Path, source: str) -> list[dict[str, str]]:
    """Carga la lista de símbolos para una fuente de datos.

    Retorna lista de dicts con keys: symbol, label, group.
    """
    if source == "etoro":
        path = root / "Platforms" / "Etoro" / "config" / "instruments.json"
        if not path.exists():
            return []
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        result: list[dict[str, str]] = []
        for inst in data.get("instruments", []):
            alias = inst.get("alias", "")
            label = f"{inst['symbol']}        ({alias})" if alias else inst["symbol"]
            result.append({
                "symbol": inst["symbol"],
                "label": label,
                "group": inst.get("type", ""),
            })
        return result

    if source == "mt5":
        path = root / "Platforms" / "MetaTrader 5" / "config" / "instruments.json"
        if not path.exists():
            return []
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return [
            {
                "symbol": inst["symbol"],
                "label": f"{inst['symbol']}        {inst.get('description', '')}",
                "group": "",
            }
            for inst in data.get("instruments", [])
        ]

    if source == "yahoo":
        return list(_YAHOO_SYMBOLS)

    return []


# ── Dataclasses de config ───────────────────────────────────────────────────

@dataclass
class BacktestDefaults:
    source: str = "etoro"
    symbols: list[str] = field(default_factory=lambda: ["GOLD.24-7"])
    period: str = "1m"
    count: int = 1000
    range_mode: str = "count"
    range_period: str = "1y"
    range_start: str = ""
    range_end: str = ""
    capital: float = 10_000
    risk_pct: float = 0.01
    max_trades: int = 3
    session: str = "always"
    use_cache: bool = True
    indicator: str = "ArpaBox_Indicator.py"
    strategy: str = "ArpaBox_Strategy.py"


@dataclass
class WizardConfig:
    root: Path = field(default_factory=Path.cwd)
    default_platform: str = "Etoro"
    backtest: BacktestDefaults = field(default_factory=BacktestDefaults)
    mt5_terminal_path: str = ""
    pines_dir: str = "Scripts/Pines"
    sub_indicators_dir: str = "Scripts/Pines/SubIndicators"
    python_output_dir: str = "Scripts/Python"
    mql5_output_dir: str = "Scripts/MQL5"
    manifest: str = "tools/pines2pine/manifest.json"
    logs_base: str = "Logs"
    deploy_mt5_indicators: str = "Indicators/ArpaBox"
    deploy_mt5_experts: str = "Experts/ArpaBox"
    raw: dict[str, Any] = field(default_factory=lambda: {})

    def resolve(self, relative: str) -> Path:
        """Resuelve un path relativo desde la raíz del workspace."""
        return self.root / relative


# ── Carga ────────────────────────────────────────────────────────────────────

def _find_workspace_root() -> Path:
    """Busca arpabox.toml subiendo desde cwd, luego desde la ubicación del paquete."""
    # 1. Subir desde cwd
    current = Path.cwd()
    for parent in [current, *current.parents]:
        if (parent / "arpabox.toml").exists():
            return parent

    # 2. Subir desde la ubicación del paquete (editable install)
    pkg_dir = Path(__file__).resolve().parent  # .../Platforms/core/arpabox/wizard
    for parent in pkg_dir.parents:
        if (parent / "arpabox.toml").exists():
            return parent

    return current


def load_config(root: Path | None = None) -> WizardConfig:
    """Lee arpabox.toml desde la raíz del workspace."""
    if root is None:
        root = _find_workspace_root()

    toml_path = root / "arpabox.toml"
    if not toml_path.exists():
        return WizardConfig(root=root)

    with open(toml_path, "rb") as f:
        data = tomllib.load(f)

    general = data.get("general", {})
    bt = data.get("backtest", {})
    mt5 = data.get("mt5", {})
    pine = data.get("pine_tools", {})
    logs = data.get("logs", {})
    deploy = data.get("deploy", {})

    bt_defaults = BacktestDefaults(
        source=bt.get("source", "etoro"),
        symbols=bt.get("symbols", ["GOLD.24-7"]),
        period=bt.get("period", "1m"),
        count=bt.get("count", 1000),
        range_mode=bt.get("range_mode", "count"),
        range_period=bt.get("range_period", "1y"),
        range_start=bt.get("range_start", ""),
        range_end=bt.get("range_end", ""),
        capital=bt.get("capital", 10_000),
        risk_pct=bt.get("risk_pct", 0.01),
        max_trades=bt.get("max_trades", 3),
        session=bt.get("session", "always"),
        use_cache=bt.get("use_cache", True),
        indicator=bt.get("indicator", "ArpaBox_Indicator.py"),
        strategy=bt.get("strategy", "ArpaBox_Strategy.py"),
    )

    return WizardConfig(
        root=root,
        default_platform=general.get("default_platform", "Etoro"),
        backtest=bt_defaults,
        mt5_terminal_path=mt5.get("terminal_path", ""),
        pines_dir=pine.get("pines_dir", "Scripts/Pines"),
        sub_indicators_dir=pine.get("sub_indicators_dir", "Scripts/Pines/SubIndicators"),
        python_output_dir=pine.get("python_output_dir", "Scripts/Python"),
        mql5_output_dir=pine.get("mql5_output_dir", "Scripts/MQL5"),
        manifest=pine.get("manifest", "tools/pines2pine/manifest.json"),
        logs_base=logs.get("base_dir", "Logs"),
        deploy_mt5_indicators=deploy.get("mt5_indicators", "Indicators/ArpaBox"),
        deploy_mt5_experts=deploy.get("mt5_experts", "Experts/ArpaBox"),
        raw=data,
    )


def resolve_period(tv_label: str) -> str:
    """Convierte notación TV a string interno: '1m' → 'OneMinute', '4H' → 'FourHours'."""
    internal = TIMEFRAME_MAP.get(tv_label)
    if internal is None:
        raise ValueError(
            f"Timeframe desconocido: {tv_label!r}. Válidos: {TIMEFRAME_LABELS}"
        )
    return internal
