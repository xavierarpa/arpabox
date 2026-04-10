"""Flujo de backtest interactivo."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path
from typing import Any

import questionary

from arpabox.wizard import ui
from arpabox.wizard.config import (
    PLATFORMS,
    SESSIONS,
    TIMEFRAME_LABELS,
    WizardConfig,
    resolve_period,
)


def run(cfg: WizardConfig, *, quick: bool = False) -> None:
    """Ejecuta el flujo de backtest completo o quick."""
    if quick:
        _execute(cfg, _defaults_from_config(cfg))
        return

    # 1. Plataforma
    platform_choices: list[questionary.Choice] = []
    for name, meta in PLATFORMS.items():
        if meta["enabled"]:
            platform_choices.append(questionary.Choice(name, value=name))
        else:
            platform_choices.append(
                questionary.Choice(f"{name}  [próximamente]", value=name, disabled="próximamente")
            )

    platform = questionary.select("Plataforma", choices=platform_choices).ask()
    if platform is None:
        return

    # 2. Indicador y estrategia (.py transpilados desde Pine)
    python_dir = cfg.resolve(cfg.python_output_dir)
    py_files = sorted(f.name for f in python_dir.glob("*.py") if not f.name.startswith("__"))
    if not py_files:
        ui.error(f"No se encontraron archivos .py en {python_dir}")
        return

    indicator = questionary.select(
        "Indicador (.py)",
        choices=py_files,
        default=cfg.backtest.indicator if cfg.backtest.indicator in py_files else py_files[0],
    ).ask()
    if indicator is None:
        return

    strategy_file = questionary.select(
        "Estrategia (.py)",
        choices=py_files,
        default=cfg.backtest.strategy if cfg.backtest.strategy in py_files else py_files[0],
    ).ask()
    if strategy_file is None:
        return

    # 3. Timeframe (notación TV: 1m, 5m, 15m, 30m, 1H, 4H, 1D, 1W)
    default_tf = cfg.backtest.period if cfg.backtest.period in TIMEFRAME_LABELS else "1m"
    period = questionary.select(
        "Timeframe", choices=TIMEFRAME_LABELS, default=default_tf,
    ).ask()
    if period is None:
        return

    # 4. Número de velas
    count = questionary.text(
        "Número de velas",
        default=str(cfg.backtest.count),
        validate=_validate_positive_int,
    ).ask()
    if count is None:
        return

    # 5. Capital inicial
    capital = questionary.text(
        "Capital inicial",
        default=str(int(cfg.backtest.capital)),
        validate=_validate_number,
    ).ask()
    if capital is None:
        return

    # 6. Riesgo por trade
    risk = questionary.text(
        "Riesgo por trade (decimal, ej: 0.01 = 1%)",
        default=str(cfg.backtest.risk_pct),
        validate=_validate_number,
    ).ask()
    if risk is None:
        return

    # 7. Sesión horaria
    session_choices = [
        questionary.Choice(s["label"], value=s["value"]) for s in SESSIONS
    ]
    session = questionary.select(
        "Sesión horaria", choices=session_choices, default=cfg.backtest.session,
    ).ask()
    if session is None:
        return

    # 8. Cache
    use_cache = questionary.confirm(
        "¿Usar caché de datos?", default=cfg.backtest.use_cache,
    ).ask()
    if use_cache is None:
        return

    params: dict[str, Any] = {
        "platform": platform,
        "indicator": indicator,
        "strategy": strategy_file,
        "period": period,
        "count": int(count),
        "capital": float(capital),
        "risk_pct": float(risk),
        "max_trades": cfg.backtest.max_trades,
        "session": session,
        "use_cache": use_cache,
    }

    # Resumen pre-ejecución
    ui.summary_table(
        {
            "Plataforma": platform,
            "Indicador": indicator,
            "Estrategia": strategy_file,
            "Timeframe": period,
            "Velas": str(params["count"]),
            "Capital": f"${params['capital']:,.0f}",
            "Riesgo": f"{params['risk_pct'] * 100:.1f}%",
            "Max trades/día": str(params["max_trades"]),
            "Sesión": session,
            "Cache": "Sí" if use_cache else "No",
        },
        title="Parámetros del Backtest",
    )

    if not questionary.confirm("¿Ejecutar?", default=True).ask():
        return

    _execute(cfg, params)


# ── Helpers internos ─────────────────────────────────────────────────────────

def _defaults_from_config(cfg: WizardConfig) -> dict[str, Any]:
    """Construye params dict desde los defaults del toml (para --quick)."""
    return {
        "platform": cfg.default_platform,
        "indicator": cfg.backtest.indicator,
        "strategy": cfg.backtest.strategy,
        "period": cfg.backtest.period,
        "count": cfg.backtest.count,
        "capital": cfg.backtest.capital,
        "risk_pct": cfg.backtest.risk_pct,
        "max_trades": cfg.backtest.max_trades,
        "session": cfg.backtest.session,
        "use_cache": cfg.backtest.use_cache,
    }


def _execute(cfg: WizardConfig, params: dict[str, Any]) -> None:
    """Construye y ejecuta el comando de backtest via subprocess."""
    platform = params.get("platform", cfg.default_platform)
    meta = PLATFORMS.get(platform)

    if not meta or not meta["enabled"]:
        ui.error(f"Plataforma no disponible: {platform}")
        return

    cwd = cfg.resolve(meta["cwd"])
    period_internal = resolve_period(params["period"])

    cmd: list[str] = [
        sys.executable, "-m", "tools",
        "bot", "backtest",
        "--period", period_internal,
        "--count", str(params["count"]),
        "--capital", str(params["capital"]),
        "--risk-pct", str(params["risk_pct"]),
        "--max-trades", str(params["max_trades"]),
        "--session", params["session"],
    ]

    if not params.get("use_cache", True):
        cmd.append("--no-cache")

    indicator = params.get("indicator")
    if indicator:
        cmd.extend(["--indicator", indicator])

    strategy = params.get("strategy")
    if strategy:
        cmd.extend(["--strategy", strategy])

    ui.info(f"cd {cwd}")
    ui.info(" ".join(cmd))
    ui.console.print()

    result = subprocess.run(cmd, cwd=str(cwd))

    if result.returncode == 0:
        ui.success("Backtest completado.")
    else:
        ui.error(f"Backtest terminó con código {result.returncode}.")


def _is_number(v: str) -> bool:
    """Valida que un string sea un número (int o float)."""
    try:
        float(v)
        return True
    except ValueError:
        return False


def _validate_positive_int(v: str) -> bool | str:
    """Validator para questionary: entero positivo."""
    return True if v.isdigit() and int(v) > 0 else "Número positivo requerido"


def _validate_number(v: str) -> bool | str:
    """Validator para questionary: número válido."""
    return True if _is_number(v) else "Número inválido"
