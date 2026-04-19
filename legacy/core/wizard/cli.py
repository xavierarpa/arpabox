"""Entry point for the ArpaBox wizard."""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

import questionary

from arpabox.wizard import backtest, cockpit, logs_menu, operate, tools_menu, ui
from arpabox.wizard.config import WizardConfig, load_config


def main() -> None:
    """Entry point: ``arpabox`` or ``python -m wizard``."""
    parser = argparse.ArgumentParser(
        prog="arpabox",
        description="ArpaBox CLI — interactive trading wizard",
    )
    sub = parser.add_subparsers(dest="command")

    # Subcomando: arpabox backtest [--quick] [--source ...] [--symbols ...]
    bt = sub.add_parser("backtest", help="Launch backtest")
    bt.add_argument(
        "--quick", action="store_true",
        help="Use arpabox.toml defaults without prompting",
    )
    bt.add_argument("--source", type=str, help="Data source: etoro, yahoo, mt5")
    bt.add_argument("--symbols", type=str, help="Symbol(s) separated by comma")
    bt.add_argument("--range-period", type=str, dest="range_period", help="Range by period: 1d, 1mo, 1y, etc.")
    bt.add_argument("--from-date", type=str, dest="from_date", help="Start date YYYY-MM-DD")
    bt.add_argument("--to-date", type=str, dest="to_date", help="End date YYYY-MM-DD")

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

    # Interactive wizard (loop until Exit / Ctrl+C)
    os.system("cls" if os.name == "nt" else "clear")
    ui.banner()

    while True:
        try:
            choice = questionary.select(
                "What do you want to do?",
                choices=[
                    questionary.Choice("📊 Backtest",      value="backtest"),
                    questionary.Choice("🤖 Operate",       value="operate"),
                    questionary.Choice("📄 Reports",       value="logs"),
                    questionary.Choice("�  Cockpit",       value="cockpit"),
                    questionary.Choice("�🔧 Tools",         value="tools"),
                    questionary.Choice("⚙  Settings",      value="config"),
                    questionary.Choice("✕  Exit",          value="exit"),
                ],
            ).ask()

            if choice is None or choice == "exit":
                ui.info("Goodbye!")
                break

            if choice == "backtest":
                backtest.run(cfg)
            elif choice == "operate":
                operate.run(cfg)
            elif choice == "logs":
                logs_menu.run(cfg)
            elif choice == "cockpit":
                cockpit.run(cfg)
            elif choice == "tools":
                tools_menu.run(cfg)
            elif choice == "config":
                _config_menu(cfg)

        except KeyboardInterrupt:
            ui.console.print()
            ui.info("Goodbye!")
            break


# ── Configuration ────────────────────────────────────────────────────────────────────

def _config_menu(cfg: WizardConfig) -> None:
    """Configuration submenu."""
    choice = questionary.select(
        "What to configure?",
        choices=[
            questionary.Choice("📝 Edit arpabox.toml",       value="edit"),
            questionary.Choice("📂 View current paths",     value="paths"),
            questionary.Choice("🔍 Verify dependencies",    value="check"),
            questionary.Choice("← Back",                    value="back"),
        ],
    ).ask()

    if choice is None or choice == "back":
        return

    if choice == "edit":
        toml_path = cfg.root / "arpabox.toml"
        if not toml_path.exists():
            ui.error("arpabox.toml not found — create it at the workspace root")
            return
        subprocess.run(["code", str(toml_path)], shell=True)
    elif choice == "paths":
        ui.summary_table(
            {
                "Workspace root": str(cfg.root),
                "Default platform": cfg.default_platform,
                "MT5 terminal": cfg.mt5_terminal_path or "(not configured)",
                "Pines dir": cfg.pines_dir,
                "SubIndicators dir": cfg.sub_indicators_dir,
                "Python output": cfg.python_output_dir,
                "MQL5 output": cfg.mql5_output_dir,
                "Manifest": cfg.manifest,
                "Logs": cfg.logs_base,
                "Deploy indicators": cfg.deploy_mt5_indicators,
                "Deploy experts": cfg.deploy_mt5_experts,
            },
            title="Configured paths",
        )
    elif choice == "check":
        _check_deps()


def _check_deps() -> None:
    """Verifies basic environment dependencies."""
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
            ui.error(f"{name}: not found")


def _version(module: str) -> str:
    """Attempts to import a module and returns its version."""
    try:
        mod = __import__(module)
        return getattr(mod, "__version__", "installed")
    except ImportError:
        return ""
