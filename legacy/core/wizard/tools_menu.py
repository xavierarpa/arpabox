"""Tools menu: Pine Tools, Deploy, Clean."""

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
    """Environment with PYTHONPATH pointing to scripts/tools for pine-tools."""
    tools_dir = str(cfg.resolve("scripts/tools"))
    env = os.environ.copy()
    env["PYTHONPATH"] = tools_dir + os.pathsep + env.get("PYTHONPATH", "")
    return env


def run(cfg: WizardConfig) -> None:
    """Main tools menu."""
    choice = questionary.select(
        "Tool",
        choices=[
            questionary.Choice("🌲 Pine Tools",     value="pine"),
            questionary.Choice("📦 Deploy to MT5",   value="deploy"),
            questionary.Choice("🧹 Clean logs",    value="clean_logs"),
            questionary.Choice("🧹 Clean caches",  value="clean_caches"),
            questionary.Choice("← Back",           value="back"),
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
    """Pine Tools submenu."""
    tool = questionary.select(
        "What to do?",
        choices=[
            questionary.Choice("pines2pine — Merge Pines", value="pines2pine"),
            questionary.Choice("pine2py    — Pine → Python",  value="pine2py"),
            questionary.Choice("pine2mq5   — Pine → MQL5",    value="pine2mq5"),
            questionary.Choice("pine2ts    — Pine → TypeScript", value="pine2ts"),
            questionary.Choice("← Back",                    value="back"),
        ],
    ).ask()

    if tool is None or tool == "back":
        return

    if tool == "pines2pine":
        _pines2pine(cfg)
    elif tool in ("pine2py", "pine2mq5", "pine2ts"):
        _pine_convert(tool, cfg)


def _pines2pine(cfg: WizardConfig) -> None:
    """Run pines2pine merge: select .pine files → select output → merge."""
    # Step 1 — Select .pine files to merge (scan all subdirs under pines_dir)
    pines_dir = cfg.resolve(cfg.pines_dir)

    pine_files = sorted(
        f for f in pines_dir.rglob("*.pine")
        if f.parent != pines_dir  # skip top-level outputs
    ) if pines_dir.exists() else []
    if not pine_files:
        ui.error(f"No .pine files found in {pines_dir}")
        return

    file_choices = [
        questionary.Choice(str(f.relative_to(cfg.root)), value=str(f), checked=True)
        for f in pine_files
    ]
    selected = questionary.checkbox(
        "Select .pine files to merge",
        choices=file_choices,
    ).ask()

    if selected is None or len(selected) < 2:
        if selected is not None and len(selected) < 2:
            ui.error("Need at least 2 .pine files to merge")
        return

    # Step 2 — Select output .pine (top-level files in pines_dir)
    output_files = sorted(
        f for f in pines_dir.iterdir()
        if f.suffix == ".pine" and f.is_file()
    )
    if not output_files:
        ui.error(f"No .pine output targets found in {pines_dir}")
        return

    output_choices = [
        questionary.Choice(str(f.relative_to(cfg.root)), value=str(f.relative_to(cfg.root)))
        for f in output_files
    ]
    output = questionary.select("Output .pine to overwrite", choices=output_choices).ask()
    if output is None:
        return

    # Resolve relative paths for CLI
    rel_files = [str(Path(f).relative_to(cfg.root)) for f in selected]

    cmd: list[str] = [sys.executable, "-m", "pines2pine", "merge", *rel_files, "-o", output]
    ui.info(" ".join(cmd))
    ui.console.print()
    subprocess.run(cmd, cwd=str(cfg.root), env=_pine_env(cfg))
    ui.console.print()



def _pine_convert_file(tool: str, pine_path: str, cfg: WizardConfig) -> None:
    """Run pine2py, pine2mq5, or pine2ts on a specific .pine file (no interactive selection)."""
    src_path = Path(pine_path)
    pines_dir = cfg.resolve(cfg.pines_dir)
    pines_base = pines_dir.parent  # scripts/pines/

    if tool == "pine2py":
        out_dir = pines_base / "py"
        out_file = out_dir / src_path.with_suffix(".py").name
    elif tool == "pine2ts":
        out_dir = pines_base / "ts"
        out_file = out_dir / src_path.with_suffix(".ts").name
    else:  # pine2mq5
        mq5_target = questionary.select(
            "MQL5 destination folder",
            choices=["indicators", "experts"],
        ).ask()
        if mq5_target is None:
            return
        out_dir = pines_base / "mq5" / mq5_target
        out_file = out_dir / src_path.with_suffix(".mq5").name

    out_dir.mkdir(parents=True, exist_ok=True)
    cmd: list[str] = [sys.executable, "-m", tool, "convert", pine_path, "-o", str(out_file)]
    ui.info(" ".join(cmd))
    ui.console.print()
    subprocess.run(cmd, cwd=str(cfg.root), env=_pine_env(cfg))
    ui.console.print()


def _pine_convert(tool: str, cfg: WizardConfig) -> None:
    """Run pine2py or pine2mq5 convert on a .pine file."""
    pines_dir = cfg.resolve(cfg.pines_dir)
    pine_files = sorted(pines_dir.rglob("*.pine")) if pines_dir.exists() else []

    if not pine_files:
        ui.error(f"No .pine files found in {pines_dir}")
        return

    # Paths relative to workspace root for readability
    choices = [
        questionary.Choice(str(f.relative_to(cfg.root)), value=str(f))
        for f in pine_files
    ]
    selected = questionary.select("Input .pine file", choices=choices).ask()
    if selected is None:
        return

    # Calculate correct output folder: scripts/pines/py/ or scripts/pines/mq5/indicators/
    src_path = Path(selected)
    pines_base = pines_dir.parent  # scripts/pines/
    if tool == "pine2py":
        out_dir = pines_base / "py"
        out_file = out_dir / src_path.with_suffix(".py").name
    elif tool == "pine2ts":
        out_dir = pines_base / "ts"
        out_file = out_dir / src_path.with_suffix(".ts").name
    else:  # pine2mq5
        mq5_target = questionary.select(
            "MQL5 destination folder",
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
    """Copy indicators and EAs to the MetaTrader 5 folder."""
    if not cfg.mt5_terminal_path:
        ui.error("mt5.terminal_path not configured in arpabox.toml")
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
            ui.error(f"Not found: {src_file}")
            continue
        dest_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_file, dest_dir / src_file.name)
        ui.success(f"  {src_file.name} → {dest_dir}")
        count += 1

    if count:
        ui.success(f"{count} file(s) deployed to MT5.")
    else:
        ui.error("No files were deployed.")


# ── Clean ────────────────────────────────────────────────────────────────────

def _clean(what: str, cfg: WizardConfig) -> None:
    """Clean logs or caches by invoking existing scripts."""
    if what == "logs":
        targets = ["etoro", "metatrader5", "tradingview", "All"]
    else:
        targets = ["etoro", "metatrader5", "All"]

    target = questionary.select(f"Which {what} to clean?", choices=targets).ask()
    if target is None:
        return

    if not questionary.confirm(f"Are you sure you want to clean {what} from {target}?", default=False).ask():
        return

    script = "clean_logs.py" if what == "logs" else "clean_caches.py"
    cmd: list[str] = [sys.executable, str(cfg.resolve(f"scripts/tools/{script}")), target]
    ui.info(" ".join(cmd))
    ui.console.print()
    subprocess.run(cmd)
    ui.console.print()
