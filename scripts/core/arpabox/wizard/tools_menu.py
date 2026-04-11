"""Menú de herramientas: Pine Tools, Deploy, Clean."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

import questionary

from arpabox.wizard import ui
from arpabox.wizard.config import WizardConfig


def _pine_env(cfg: WizardConfig) -> dict[str, str]:
    """Entorno con PYTHONPATH apuntando a scripts/tools para pine-tools."""
    tools_dir = str(cfg.resolve("scripts/tools"))
    env = os.environ.copy()
    env["PYTHONPATH"] = tools_dir + os.pathsep + env.get("PYTHONPATH", "")
    return env


def run(cfg: WizardConfig) -> None:
    """Menú principal de herramientas."""
    choice = questionary.select(
        "Herramienta",
        choices=[
            questionary.Choice("🌲 Pine Tools",     value="pine"),
            questionary.Choice("📦 Deploy to MT5",   value="deploy"),
            questionary.Choice("🧹 Limpiar logs",    value="clean_logs"),
            questionary.Choice("🧹 Limpiar cachés",  value="clean_caches"),
            questionary.Choice("← Volver",           value="back"),
        ],
    ).ask()

    if choice is None or choice == "back":
        return

    if choice == "pine":
        _pine_tools(cfg)
    elif choice == "deploy":
        _deploy_mt5(cfg)
    elif choice == "clean_logs":
        _clean("logs", cfg)
    elif choice == "clean_caches":
        _clean("caches", cfg)


# ── Pine Tools ───────────────────────────────────────────────────────────────

def _pine_tools(cfg: WizardConfig) -> None:
    """Submenú de Pine Tools."""
    tool = questionary.select(
        "¿Qué hacer?",
        choices=[
            questionary.Choice("pines2pine — Fusionar Pines", value="pines2pine"),
            questionary.Choice("pine2py    — Pine → Python",  value="pine2py"),
            questionary.Choice("pine2mq5   — Pine → MQL5",    value="pine2mq5"),
            questionary.Choice("← Volver",                    value="back"),
        ],
    ).ask()

    if tool is None or tool == "back":
        return

    if tool == "pines2pine":
        _pines2pine(cfg)
    elif tool in ("pine2py", "pine2mq5"):
        _pine_convert(tool, cfg)


def _pines2pine(cfg: WizardConfig) -> None:
    """Ejecuta pines2pine merge o scan."""
    action = questionary.select(
        "Acción",
        choices=[
            questionary.Choice("merge — Fusionar",          value="merge"),
            questionary.Choice("scan  — Escanear símbolos", value="scan"),
        ],
    ).ask()
    if action is None:
        return

    # Buscar manifiestos JSON en la carpeta de pines
    pines_dir = cfg.resolve(cfg.pines_dir)
    manifests = sorted(pines_dir.rglob("manifest.json")) if pines_dir.exists() else []

    if not manifests:
        ui.error(f"No se encontraron manifest.json en {pines_dir}")
        return

    choices = [
        questionary.Choice(str(f.relative_to(cfg.root)), value=str(f))
        for f in manifests
    ]
    manifest = questionary.select("Manifiesto JSON", choices=choices).ask()
    if manifest is None:
        return

    cmd: list[str] = [sys.executable, "-m", "pines2pine", action, manifest]
    ui.info(" ".join(cmd))
    ui.console.print()
    subprocess.run(cmd, cwd=str(cfg.root), env=_pine_env(cfg))
    ui.console.print()


def _pine_convert(tool: str, cfg: WizardConfig) -> None:
    """Ejecuta pine2py o pine2mq5 convert sobre un archivo .pine."""
    pines_dir = cfg.resolve(cfg.pines_dir)
    pine_files = sorted(pines_dir.rglob("*.pine")) if pines_dir.exists() else []

    if not pine_files:
        ui.error(f"No se encontraron archivos .pine en {pines_dir}")
        return

    # Paths relativos a la raíz del workspace para mejor lectura
    choices = [
        questionary.Choice(str(f.relative_to(cfg.root)), value=str(f))
        for f in pine_files
    ]
    selected = questionary.select("Archivo .pine de entrada", choices=choices).ask()
    if selected is None:
        return

    # Calcular carpeta de salida correcta: scripts/pines/py/ o scripts/pines/mq5/indicators/
    src_path = Path(selected)
    pines_base = pines_dir.parent  # scripts/pines/
    if tool == "pine2py":
        out_dir = pines_base / "py"
        out_file = out_dir / src_path.with_suffix(".py").name
    else:  # pine2mq5
        mq5_target = questionary.select(
            "Carpeta destino en MQL5",
            choices=["indicators", "experts"],
        ).ask()
        if mq5_target is None:
            return
        out_dir = pines_base / "mq5" / mq5_target
        out_file = out_dir / src_path.with_suffix(".mq5").name
    out_dir.mkdir(parents=True, exist_ok=True)

    cmd: list[str] = [sys.executable, "-m", tool, "convert", selected, "-o", str(out_file)]

    ui.info(" ".join(cmd))
    ui.console.print()
    subprocess.run(cmd, cwd=str(cfg.root), env=_pine_env(cfg))
    ui.console.print()


# ── Deploy to MT5 ───────────────────────────────────────────────────────────

def _deploy_mt5(cfg: WizardConfig) -> None:
    """Copia indicadores y EAs a la carpeta de MetaTrader 5."""
    if not cfg.mt5_terminal_path:
        ui.error("mt5.terminal_path no configurado en arpabox.toml")
        return

    mt5 = Path(cfg.mt5_terminal_path)
    src = cfg.resolve("scripts/pines/mq5")

    copies: list[tuple[Path, Path]] = [
        (src / "indicators" / "ArpaBox_Indicator.mq5", mt5 / cfg.deploy_mt5_indicators),
        (src / "experts" / "ArpaBox_Strategy.mq5",     mt5 / cfg.deploy_mt5_experts),
    ]

    count = 0
    for src_file, dest_dir in copies:
        if not src_file.exists():
            ui.error(f"No encontrado: {src_file}")
            continue
        dest_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_file, dest_dir / src_file.name)
        ui.success(f"  {src_file.name} → {dest_dir}")
        count += 1

    if count:
        ui.success(f"{count} archivo(s) desplegados a MT5.")
    else:
        ui.error("No se desplegó ningún archivo.")


# ── Clean ────────────────────────────────────────────────────────────────────

def _clean(what: str, cfg: WizardConfig) -> None:
    """Limpia logs o cachés invocando los scripts existentes."""
    if what == "logs":
        targets = ["etoro", "metatrader5", "tradingview", "All"]
    else:
        targets = ["etoro", "metatrader5", "All"]

    target = questionary.select(f"¿Qué {what} limpiar?", choices=targets).ask()
    if target is None:
        return

    if not questionary.confirm(f"¿Seguro que quieres limpiar {what} de {target}?", default=False).ask():
        return

    script = "clean_logs.py" if what == "logs" else "clean_caches.py"
    cmd: list[str] = [sys.executable, str(cfg.resolve(f"scripts/tools/{script}")), target]
    ui.info(" ".join(cmd))
    ui.console.print()
    subprocess.run(cmd)
    ui.console.print()
