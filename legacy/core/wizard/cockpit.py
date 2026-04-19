"""Cockpit menu: launch frontend, backend, or both."""

from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

import questionary

from arpabox.wizard import ui
from arpabox.wizard.config import WizardConfig

_IS_WIN = sys.platform == "win32"


def _kill_port(port: int) -> None:
    """Kill any process *listening* on *port*. Silently ignores errors."""
    if _IS_WIN:
        try:
            out = subprocess.check_output(
                f"netstat -ano -p TCP | findstr LISTENING | findstr :{port}",
                shell=True, text=True, stderr=subprocess.DEVNULL,
            )
            pids: set[str] = set()
            for line in out.strip().splitlines():
                parts = line.split()
                # Only match if the local address column ends with :port
                if len(parts) >= 5 and parts[1].endswith(f":{port}"):
                    pid = parts[-1]
                    if pid.isdigit():
                        pids.add(pid)
            for pid in pids:
                subprocess.run(
                    f"taskkill /F /PID {pid}",
                    shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                )
        except (subprocess.CalledProcessError, OSError):
            pass
    else:
        subprocess.run(
            f"lsof -ti:{port} -sTCP:LISTEN | xargs -r kill -9",
            shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )


def _spawn_in_terminal(title: str, cmd: str, cwd: str | Path) -> None:
    """Spawn *cmd* in a new, titled terminal window.

    On Windows uses ``cmd /k`` so the window stays open even if the
    process crashes — the user can read the error before closing.
    """
    if _IS_WIN:
        # String form avoids Python auto-escaping inner quotes in paths
        subprocess.Popen(
            f"cmd /k title {title} & {cmd}",
            cwd=str(cwd),
            creationflags=subprocess.CREATE_NEW_CONSOLE,
        )
    else:
        subprocess.Popen(
            cmd,
            cwd=str(cwd),
            shell=True,
            start_new_session=True,
        )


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

    _kill_port(4200)
    ui.info("Starting frontend at http://localhost:4200 ...")
    _spawn_in_terminal(
        title="ArpaBox Frontend",
        cmd=f'"{npm}" start',
        cwd=frontend_dir,
    )
    ui.success("Frontend process started")


def _start_backend(cfg: WizardConfig) -> None:
    """Launch Hono backend via Node.js."""
    backend_dir = cfg.resolve("cockpit/backend")
    if not backend_dir.exists():
        ui.error(f"Backend directory not found: {backend_dir}")
        return

    node = shutil.which("node")
    if node is None:
        ui.error("node not found — install Node.js first")
        return

    if not (backend_dir / "dist" / "index.js").exists():
        ui.error("Backend not built — run 'npm run build' in cockpit/backend first")
        return

    _kill_port(8000)
    ui.info("Starting backend at http://localhost:8000 ...")
    _spawn_in_terminal(
        title="ArpaBox Backend",
        cmd=f'"{node}" dist/index.js',
        cwd=backend_dir,
    )
    ui.success("Backend process started")
