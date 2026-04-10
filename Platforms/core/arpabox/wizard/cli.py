"""Entry point del wizard ArpaBox."""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

import questionary

from arpabox.wizard import backtest, logs_menu, operate, tools_menu, ui
from arpabox.wizard.config import WizardConfig, load_config


def main() -> None:
    """Punto de entrada: ``arpabox`` o ``python -m wizard``."""
    parser = argparse.ArgumentParser(
        prog="arpabox",
        description="ArpaBox CLI — wizard interactivo de trading",
    )
    sub = parser.add_subparsers(dest="command")

    # Subcomando: arpabox backtest [--quick]
    bt = sub.add_parser("backtest", help="Lanzar backtest")
    bt.add_argument(
        "--quick", action="store_true",
        help="Usa defaults de arpabox.toml sin preguntas",
    )

    args = parser.parse_args()
    cfg = load_config()

    # Modo directo: arpabox backtest [--quick]
    if args.command == "backtest":
        backtest.run(cfg, quick=getattr(args, "quick", False))
        return

    # Wizard interactivo (loop hasta Salir / Ctrl+C)
    os.system("cls" if os.name == "nt" else "clear")
    ui.banner()

    while True:
        try:
            choice = questionary.select(
                "¿Qué quieres hacer?",
                choices=[
                    questionary.Choice("📊 Backtest",      value="backtest"),
                    questionary.Choice("🤖 Operar",        value="operate"),
                    questionary.Choice("� Reportes",      value="logs"),
                    questionary.Choice("�🔧 Herramientas",  value="tools"),
                    questionary.Choice("⚙  Configuración", value="config"),
                    questionary.Choice("✕  Salir",         value="exit"),
                ],
            ).ask()

            if choice is None or choice == "exit":
                ui.info("¡Hasta luego!")
                break

            if choice == "backtest":
                backtest.run(cfg)
            elif choice == "operate":
                operate.run(cfg)
            elif choice == "logs":
                logs_menu.run(cfg)
            elif choice == "tools":
                tools_menu.run(cfg)
            elif choice == "config":
                _config_menu(cfg)

        except KeyboardInterrupt:
            ui.console.print()
            ui.info("¡Hasta luego!")
            break


# ── Configuración ────────────────────────────────────────────────────────────

def _config_menu(cfg: WizardConfig) -> None:
    """Submenú de configuración."""
    choice = questionary.select(
        "¿Qué configurar?",
        choices=[
            questionary.Choice("📝 Editar arpabox.toml",    value="edit"),
            questionary.Choice("📂 Ver rutas actuales",      value="paths"),
            questionary.Choice("🔍 Verificar dependencias",  value="check"),
            questionary.Choice("← Volver",                   value="back"),
        ],
    ).ask()

    if choice is None or choice == "back":
        return

    if choice == "edit":
        toml_path = cfg.root / "arpabox.toml"
        if not toml_path.exists():
            ui.error("No existe arpabox.toml — créalo en la raíz del workspace")
            return
        subprocess.run(["code", str(toml_path)])
    elif choice == "paths":
        ui.summary_table(
            {
                "Raíz workspace": str(cfg.root),
                "Plataforma default": cfg.default_platform,
                "MT5 terminal": cfg.mt5_terminal_path or "(no configurado)",
                "Pines dir": cfg.pines_dir,
                "SubIndicators dir": cfg.sub_indicators_dir,
                "Python output": cfg.python_output_dir,
                "MQL5 output": cfg.mql5_output_dir,
                "Manifest": cfg.manifest,
                "Logs": cfg.logs_base,
                "Deploy indicators": cfg.deploy_mt5_indicators,
                "Deploy experts": cfg.deploy_mt5_experts,
            },
            title="Rutas configuradas",
        )
    elif choice == "check":
        _check_deps()


def _check_deps() -> None:
    """Verifica dependencias básicas del entorno."""
    checks: list[tuple[str, str]] = [
        ("Python", f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"),
        ("questionary", _version("questionary")),
        ("rich", _version("rich")),
        ("pydantic", _version("pydantic")),
        ("httpx", _version("httpx")),
    ]
    for name, ver in checks:
        if ver:
            ui.success(f"{name} {ver}")
        else:
            ui.error(f"{name}: no encontrado")


def _version(module: str) -> str:
    """Intenta importar un módulo y devuelve su versión."""
    try:
        mod = __import__(module)
        return getattr(mod, "__version__", "instalado")
    except ImportError:
        return ""
