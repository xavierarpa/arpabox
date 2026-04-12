"""Interactive backtest flow."""

from __future__ import annotations

import re
import subprocess
import sys
from typing import Any

import questionary

from arpabox.wizard import ui
from arpabox.wizard.config import (
    DATA_SOURCES,
    RANGE_CAPABILITIES,
    RANGE_PERIODS,
    SESSIONS,
    TIMEFRAME_LABELS,
    WizardConfig,
    load_source_symbols,
    resolve_period,
)


def run(cfg: WizardConfig, *, quick: bool = False, overrides: dict[str, Any] | None = None) -> None:
    """Run the full or quick backtest flow."""
    if quick:
        params = _defaults_from_config(cfg)
        if overrides:
            params.update(overrides)
        _execute(cfg, params)
        return

    # 1. Data source
    source_choices: list[questionary.Choice] = []
    for key, meta in DATA_SOURCES.items():
        label = f"{meta['label']}    — {meta['desc']}"
        if meta["enabled"]:
            source_choices.append(questionary.Choice(label, value=key))
        else:
            source_choices.append(
                questionary.Choice(f"{label}  [coming soon]", value=key, disabled="coming soon")
            )

    default_source = cfg.backtest.source if cfg.backtest.source in DATA_SOURCES else "etoro"
    source = questionary.select(
        "Data source", choices=source_choices, default=default_source,
    ).ask()
    if source is None:
        return

    # 2. Symbol(s)
    symbols_data = load_source_symbols(cfg.root, source)

    # Group symbols for selection shortcuts
    groups: dict[str, list[str]] = {}
    for s in symbols_data:
        g = s.get("group", "")
        if g:
            groups.setdefault(g, []).append(s["symbol"])
    all_symbols = [s["symbol"] for s in symbols_data]

    symbol_choices: list[Any] = [
        questionary.Choice("★  All", value="__all__"),
        questionary.Choice("✏  Custom — type manually", value="__custom__"),
    ]

    current_group = ""
    for s in symbols_data:
        if s["group"] and s["group"] != current_group:
            current_group = s["group"]
            symbol_choices.append(questionary.Separator(f"── {current_group} ──"))
            symbol_choices.append(
                questionary.Choice(f"▸ {current_group} (todos)", value=f"__group_{current_group}__")
            )
        checked = s["symbol"] in cfg.backtest.symbols
        symbol_choices.append(questionary.Choice(s["label"], value=s["symbol"], checked=checked))

    raw_selected: list[str] | None = questionary.checkbox(
        "Symbol(s) to test (SPACE to toggle, ENTER to confirm)",
        choices=symbol_choices,
    ).ask()
    if raw_selected is None:
        return

    # Expandir atajos de grupo
    has_custom = "__custom__" in raw_selected
    if "__all__" in raw_selected:
        selected = list(all_symbols)
    else:
        expanded: list[str] = []
        for val in raw_selected:
            if val.startswith("__group_") and val.endswith("__"):
                group_name = val[8:-2]
                expanded.extend(groups.get(group_name, []))
            elif val not in ("__custom__", "__all__"):
                expanded.append(val)
        selected = list(dict.fromkeys(expanded))  # dedup preservando orden

    if has_custom:
        custom_input = questionary.text("Symbol(s) (comma-separated)").ask()
        if custom_input is None:
            return
        custom_symbols = [s.strip() for s in custom_input.split(",") if s.strip()]
        selected = selected + custom_symbols

    if not selected:
        ui.error("You must select at least one symbol.")
        return

    symbols: list[str] = selected

    # 3. Indicator and strategy (.py transpiled from Pine)
    python_dir = cfg.resolve(cfg.python_output_dir)
    py_files = sorted(f.name for f in python_dir.glob("*.py") if not f.name.startswith("__"))
    if not py_files:
        ui.error(f"No .py files found in {python_dir}")
        return

    indicator = questionary.select(
        "Indicator (.py)",
        choices=py_files,
        default=cfg.backtest.indicator if cfg.backtest.indicator in py_files else py_files[0],
    ).ask()
    if indicator is None:
        return

    strategy_file = questionary.select(
        "Strategy (.py)",
        choices=py_files,
        default=cfg.backtest.strategy if cfg.backtest.strategy in py_files else py_files[0],
    ).ask()
    if strategy_file is None:
        return

    # 4. Timeframe (TV notation: 1m, 5m, 15m, 30m, 1H, 4H, 1D, 1W)
    default_tf = cfg.backtest.period if cfg.backtest.period in TIMEFRAME_LABELS else "1m"
    period = questionary.select(
        "Timeframe", choices=TIMEFRAME_LABELS, default=default_tf,
    ).ask()
    if period is None:
        return

    # 5. Data range (filtered by source capability)
    capabilities = RANGE_CAPABILITIES.get(source, ["count"])

    range_mode = "count"
    count = cfg.backtest.count
    range_period = cfg.backtest.range_period
    range_start = ""
    range_end = ""

    if len(capabilities) == 1:
        # eToro: solo velas, sin preguntar modo
        range_mode = "count"
    else:
        range_choices: list[questionary.Choice] = []
        if "count" in capabilities:
            range_choices.append(
                questionary.Choice("By candle count          — Last N candles", value="count")
            )
        if "period" in capabilities:
            range_choices.append(
                questionary.Choice("By period               — 1d, 1mo, 3mo, 6mo, 1y, 2y, 5y, max", value="period")
            )
        if "dates" in capabilities:
            range_choices.append(
                questionary.Choice("By dates                — From/to specific date", value="dates")
            )

        default_rm = cfg.backtest.range_mode if cfg.backtest.range_mode in capabilities else capabilities[0]
        range_mode = questionary.select(
            "How to define the data range?", choices=range_choices, default=default_rm,
        ).ask()
        if range_mode is None:
            return

    if range_mode == "count":
        count_str = questionary.text(
            "Number of candles",
            default=str(cfg.backtest.count),
            validate=_validate_positive_int,
        ).ask()
        if count_str is None:
            return
        count = int(count_str)

    elif range_mode == "period":
        default_rp = cfg.backtest.range_period if cfg.backtest.range_period in RANGE_PERIODS else "1y"
        range_period = questionary.select(
            "Periodo", choices=RANGE_PERIODS, default=default_rp,
        ).ask()
        if range_period is None:
            return

    elif range_mode == "dates":
        range_start = questionary.text(
            "Start date (YYYY-MM-DD)",
            default=cfg.backtest.range_start,
            validate=_validate_date,
        ).ask()
        if range_start is None:
            return
        range_end = questionary.text(
            "End date (YYYY-MM-DD)  [empty = today]",
            default=cfg.backtest.range_end,
        ).ask()
        if range_end is None:
            return

    # 6. Capital & Risk
    capital = questionary.text(
        "Initial capital ($)",
        default=str(int(cfg.backtest.capital)),
        validate=_validate_number,
    ).ask()
    if capital is None:
        return

    risk = questionary.text(
        "Risk per trade (decimal, e.g.: 0.01 = 1%)",
        default=str(cfg.backtest.risk_pct),
        validate=_validate_number,
    ).ask()
    if risk is None:
        return

    # 7. Trading session
    session_choices = [
        questionary.Choice(s["label"], value=s["value"]) for s in SESSIONS
    ]
    session = questionary.select(
        "Trading session", choices=session_choices, default=cfg.backtest.session,
    ).ask()
    if session is None:
        return

    # 8. Max trades per day
    max_trades = questionary.text(
        "Max simultaneous trades",
        default=str(cfg.backtest.max_trades),
        validate=_validate_positive_int,
    ).ask()
    if max_trades is None:
        return

    # 9. Cache
    use_cache = questionary.confirm(
        "Use data cache?", default=cfg.backtest.use_cache,
    ).ask()
    if use_cache is None:
        return

    params: dict[str, Any] = {
        "source": source,
        "symbols": symbols,
        "indicator": indicator,
        "strategy": strategy_file,
        "period": period,
        "range_mode": range_mode,
        "count": count,
        "range_period": range_period,
        "range_start": range_start,
        "range_end": range_end,
        "capital": float(capital),
        "risk_pct": float(risk),
        "max_trades": int(max_trades),
        "session": session,
        "use_cache": use_cache,
    }

    # Range summary
    if range_mode == "count":
        range_display = f"{count} candles"
    elif range_mode == "period":
        range_display = f"Period: {range_period}"
    else:
        range_display = f"{range_start} → {range_end or 'today'}"

    source_label = DATA_SOURCES[source]["label"]
    ui.summary_table(
        {
            "Data source": source_label,
            "Symbol(s)": ", ".join(symbols),
            "Indicator": indicator,
            "Strategy": strategy_file,
            "Timeframe": period,
            "Range": range_display,
            "Capital": f"${params['capital']:,.0f}",
            "Risk": f"{params['risk_pct'] * 100:.1f}%",
            "Max trades/day": str(params["max_trades"]),
            "Session": session,
            "Cache": "Yes" if use_cache else "No",
        },
        title="Backtest Parameters",
    )

    if not questionary.confirm("Execute?", default=True).ask():
        return

    _execute(cfg, params)


# ── Helpers internos ─────────────────────────────────────────────────────────

def _defaults_from_config(cfg: WizardConfig) -> dict[str, Any]:
    """Build params dict from toml defaults (for --quick)."""
    return {
        "source": cfg.backtest.source,
        "symbols": list(cfg.backtest.symbols),
        "indicator": cfg.backtest.indicator,
        "strategy": cfg.backtest.strategy,
        "period": cfg.backtest.period,
        "range_mode": cfg.backtest.range_mode,
        "count": cfg.backtest.count,
        "range_period": cfg.backtest.range_period,
        "range_start": cfg.backtest.range_start,
        "range_end": cfg.backtest.range_end,
        "capital": cfg.backtest.capital,
        "risk_pct": cfg.backtest.risk_pct,
        "max_trades": cfg.backtest.max_trades,
        "session": cfg.backtest.session,
        "use_cache": cfg.backtest.use_cache,
    }


def _execute(cfg: WizardConfig, params: dict[str, Any]) -> None:
    """Build and execute the backtest command via subprocess."""
    source = params.get("source", cfg.backtest.source)
    meta = DATA_SOURCES.get(source)

    if not meta or not meta["enabled"]:
        ui.error(f"Data source not available: {source}")
        return

    cwd = cfg.resolve(meta["cwd"])
    symbols = params.get("symbols", list(cfg.backtest.symbols))

    if source == "yahoo":
        cmd = _build_cmd_tv(params, symbols)
    elif source == "mt5":
        cmd = _build_cmd_mt5(params, symbols)
    else:
        cmd = _build_cmd_etoro(params, symbols)

    ui.info(f"cd {cwd}")
    ui.info(" ".join(cmd))
    ui.console.print()

    result = subprocess.run(cmd, cwd=str(cwd))

    if result.returncode == 0:
        ui.success("Backtest completed.")
    else:
        ui.error(f"Backtest finished with code {result.returncode}.")


def _build_cmd_etoro(params: dict[str, Any], symbols: list[str]) -> list[str]:
    """Build command for eToro CLI: python -m tools bot backtest ..."""
    period_internal = resolve_period(params["period"])
    cmd: list[str] = [
        sys.executable, "-m", "tools",
        "bot", "backtest",
        "--period", period_internal,
        "--symbol", *symbols,
        "--capital", str(params["capital"]),
        "--risk-pct", str(params["risk_pct"]),
        "--max-trades", str(params["max_trades"]),
        "--session", params["session"],
    ]

    range_mode = params.get("range_mode", "count")
    if range_mode == "count":
        cmd.extend(["--count", str(params["count"])])
    elif range_mode == "period":
        cmd.extend(["--range-period", params["range_period"]])
    elif range_mode == "dates":
        cmd.extend(["--from", params["range_start"]])
        if params.get("range_end"):
            cmd.extend(["--to", params["range_end"]])

    if not params.get("use_cache", True):
        cmd.append("--no-cache")

    indicator = params.get("indicator")
    if indicator:
        cmd.extend(["--indicator", indicator])

    strategy = params.get("strategy")
    if strategy:
        cmd.extend(["--strategy", strategy])

    return cmd


def _build_cmd_mt5(params: dict[str, Any], symbols: list[str]) -> list[str]:
    """Build command for MT5 CLI: python -m tools bot backtest ..."""
    period_internal = resolve_period(params["period"])
    cmd: list[str] = [
        sys.executable, "-m", "tools",
        "bot", "backtest",
        "--period", period_internal,
        "--capital", str(params["capital"]),
        "--risk-pct", str(params["risk_pct"]),
        "--max-trades", str(params["max_trades"]),
        "--session", params["session"],
    ]

    range_mode = params.get("range_mode", "count")
    if range_mode == "count":
        cmd.extend(["--count", str(params["count"])])
    elif range_mode == "dates":
        cmd.extend(["--from", params["range_start"]])
        if params.get("range_end"):
            cmd.extend(["--to", params["range_end"]])

    return cmd


# Approximate yfinance period for a given candle count + timeframe
_COUNT_TO_YFINANCE_PERIOD: list[tuple[int, str]] = [
    (390,    "1d"),    # ~1 day of 1m bars
    (1_950,  "5d"),
    (8_500,  "1mo"),
    (25_000, "3mo"),
    (50_000, "6mo"),
    (100_000, "1y"),
    (200_000, "2y"),
    (500_000, "5y"),
]


def _count_to_yf_period(count: int) -> str:
    """Map a candle count to the smallest yfinance period that covers it."""
    for threshold, period in _COUNT_TO_YFINANCE_PERIOD:
        if count <= threshold:
            return period
    return "max"


def _build_cmd_tv(params: dict[str, Any], symbols: list[str]) -> list[str]:
    """Build command for TradingView CLI: python -m tools backtest ..."""
    cmd: list[str] = [
        sys.executable, "-m", "tools",
        "backtest",
        *symbols,
    ]

    range_mode = params.get("range_mode", "count")
    if range_mode == "count":
        cmd.extend(["--period", _count_to_yf_period(params["count"])])
    elif range_mode == "period":
        cmd.extend(["--period", params["range_period"]])
    elif range_mode == "dates":
        cmd.extend(["--start", params["range_start"]])
        if params.get("range_end"):
            cmd.extend(["--end", params["range_end"]])

    return cmd


def _validate_positive_int(v: str) -> bool | str:
    """Validator for questionary: positive integer."""
    return True if v.isdigit() and int(v) > 0 else "Positive number required"


def _validate_number(v: str) -> bool | str:
    """Validator for questionary: valid number."""
    try:
        float(v)
        return True
    except ValueError:
        return "Invalid number"


def _validate_date(v: str) -> bool | str:
    """Validator for questionary: date YYYY-MM-DD."""
    if re.match(r"^\d{4}-\d{2}-\d{2}$", v):
        return True
    return "Required format: YYYY-MM-DD"
