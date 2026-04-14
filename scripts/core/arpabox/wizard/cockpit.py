"""Cockpit menu: launch frontend, backend, or both."""

from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

import questionary

from arpabox.wizard import ui
from arpabox.wizard.config import WizardConfig


def run(cfg: WizardConfig) -> None:
    """Cockpit submenu."""
    choice = questionary.select(
        "Cockpit",
        choices=[
            questionary.Choice("🚀 Frontend + Backend", value="both"),
            questionary.Choice("🌐 Frontend only",      value="frontend"),
            questionary.Choice("⚡ Backend only",        value="backend"),
            questionary.Choice("← Back",                value="back"),
        ],
    ).ask()

    if choice is None or choice == "back":
        return

    if choice == "both":
        _start_backend(cfg)
        _start_frontend(cfg)
    elif choice == "frontend":
        _start_frontend(cfg)
    elif choice == "backend":
        _start_backend(cfg)


def _start_frontend(cfg: WizardConfig) -> None:
    """Launch Angular dev server (ng serve) via npm start."""
    frontend_dir = cfg.resolve("cockpit/frontend")
    if not frontend_dir.exists():
        ui.error(f"Frontend directory not found: {frontend_dir}")
        return

    npm = shutil.which("npm")
    if npm is None:
        ui.error("npm not found — install Node.js first")
        return

    ui.info(f"Starting frontend at http://localhost:4200 ...")
    subprocess.Popen(
        [npm, "start"],
        cwd=str(frontend_dir),
        shell=(sys.platform == "win32"),
    )
    ui.success("Frontend process started")


def _start_backend(cfg: WizardConfig) -> None:
    """Launch FastAPI backend via uvicorn."""
    cockpit_dir = cfg.resolve("cockpit")
    if not (cockpit_dir / "backend").exists():
        ui.error(f"Backend directory not found: {cockpit_dir / 'backend'}")
        return

    ui.info("Starting backend at http://localhost:8000 ...")
    subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "backend.main:create_app", "--factory",
         "--reload", "--port", "8000"],
        cwd=str(cockpit_dir),
    )
    ui.success("Backend process started")
