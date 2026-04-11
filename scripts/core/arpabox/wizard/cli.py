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

    # Subcomando: arpabox backtest [--quick] [--source ...] [--symbols ...]
    bt = sub.add_parser("backtest", help="Lanzar backtest")
    bt.add_argument(
        "--quick", action="store_true",
        help="Usa defaults de arpabox.toml sin preguntas",
    )
    bt.add_argument("--source", type=str, help="Fuente de datos: etoro, yahoo, mt5")
    bt.add_argument("--symbols", type=str, help="Símbolo(s) separados por coma")
    bt.add_argument("--range-period", type=str, dest="range_period", help="Rango por periodo: 1d, 1mo, 1y, etc.")
    bt.add_argument("--from-date", type=str, dest="from_date", help="Fecha inicio YYYY-MM-DD")
    bt.add_argument("--to-date", type=str, dest="to_date", help="Fecha fin YYYY-MM-DD")

    args = parser.parse_args()
    cfg = load_config()

    # Modo directo: arpabox backtest [--quick] [--source ...] [--symbols ...]
    if args.command == "backtest":
        overrides: dict[str, object] = {}
        if getattr(args, "source", None):
            overrides["source"] = args.source
        if getattr(args, "symbols", None):
            overrides["symbols"] = [s.strip() for s in args.symbols.split(",")]
        if getattr(args, "range_period", None):
            overrides["range_mode"] = "period"
            overrides["range_period"] = args.range_period
        if getattr(args, "from_date", None):
            overrides["range_mode"] = "dates"
            overrides["range_start"] = args.from_date
        if getattr(args, "to_date", None):
            overrides["range_end"] = args.to_date
        backtest.run(
            cfg,
            quick=getattr(args, "quick", False),
            overrides=overrides or None,
        )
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
        subprocess.run(["code", str(toml_path)], shell=True)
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
