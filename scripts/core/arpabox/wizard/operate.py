"""Flujo de operación (demo / real)."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import questionary

from arpabox.wizard import ui
from arpabox.wizard.config import PLATFORMS, SESSIONS, WizardConfig


def run(cfg: WizardConfig) -> None:
    """Menú de operación: plataforma → modo → ejecutar."""
    # 1. Plataforma
    platform_choices = [
        questionary.Choice("Etoro", value="Etoro"),
        questionary.Choice(
            "MetaTrader 5  [próximamente]", value="MetaTrader 5", disabled="próximamente",
        ),
    ]
    platform = questionary.select("Plataforma", choices=platform_choices).ask()
    if platform is None:
        return

    # 2. Modo
    mode_choices = [
        questionary.Choice("Bot demo",                       value="demo"),
        questionary.Choice("Bot real       [próximamente]",  value="real",    disabled="próximamente"),
        questionary.Choice("Agent analyze  [próximamente]",  value="analyze", disabled="próximamente"),
        questionary.Choice("Agent operate  [próximamente]",  value="operate", disabled="próximamente"),
    ]
    mode = questionary.select("Modo", choices=mode_choices).ask()
    if mode is None:
        return

    if mode != "demo":
        ui.info(f"Modo '{mode}' próximamente.")
        return

    # 3. Engines (multi-select)
    from arpabox.wizard.config import ENGINES
    engine_choices = [
        questionary.Choice(f"{e.title()} Engine", value=e, checked=True)
        for e in ENGINES
    ]
    engines = questionary.checkbox("Engine(s)", choices=engine_choices).ask()
    if not engines:
        ui.error("Selecciona al menos un engine.")
        return

    # 4. Sesión horaria
    session_choices = [
        questionary.Choice(s["label"], value=s["value"]) for s in SESSIONS
    ]
    session = questionary.select(
        "Sesión horaria", choices=session_choices, default=cfg.backtest.session,
    ).ask()
    if session is None:
        return

    # Ejecutar bot demo
    meta = PLATFORMS.get(platform)
    if not meta:
        ui.error(f"Plataforma desconocida: {platform}")
        return

    cwd = cfg.resolve(meta["cwd"])
    cmd: list[str] = [
        sys.executable, "-m", "tools",
        "bot", "demo",
        "--session", session,
    ]

    ui.info(f"cd {cwd}")
    ui.info(" ".join(cmd))
    ui.info("Ctrl+C para detener el bot y volver al menú")
    ui.console.print()

    try:
        subprocess.run(cmd, cwd=str(cwd))
    except KeyboardInterrupt:
        ui.console.print()
        ui.info("Bot detenido.")
