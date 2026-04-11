"""Submenú para explorar y abrir reportes de backtest."""

from __future__ import annotations

import json
import webbrowser
from pathlib import Path

import questionary

from arpabox.wizard import ui
from arpabox.wizard.config import PLATFORMS, WizardConfig


def run(cfg: WizardConfig) -> None:
    """Menú principal de logs: elige plataforma → log → acción."""
    platform = _pick_platform(cfg)
    if platform is None:
        return

    while True:
        log_dir = _pick_log(cfg, platform)
        if log_dir is None:
            return
        _log_actions(log_dir)


# ── Helpers ──────────────────────────────────────────────────────────────────


def _pick_platform(cfg: WizardConfig) -> str | None:
    """Selecciona plataforma que tenga logs."""
    choices: list[questionary.Choice] = []
    for name in PLATFORMS:
        backtest_dir = cfg.resolve(f"Logs/{name}/backtest")
        count = _count_logs(backtest_dir)
        if count > 0:
            choices.append(questionary.Choice(f"{name}  ({count} logs)", value=name))

    if not choices:
        ui.error("No hay logs de backtest en ninguna plataforma.")
        return None

    choices.append(questionary.Choice("← Volver", value="__back__"))
    result = questionary.select("¿De qué plataforma?", choices=choices).ask()
    if result is None or result == "__back__":
        return None
    return result


def _count_logs(backtest_dir: Path) -> int:
    """Cuenta subdirectorios de log en una carpeta de backtest."""
    if not backtest_dir.is_dir():
        return 0
    return sum(1 for d in backtest_dir.iterdir() if d.is_dir())


def _pick_log(cfg: WizardConfig, platform: str) -> Path | None:
    """Lista los logs disponibles (más recientes primero) y deja elegir."""
    backtest_dir = cfg.resolve(f"Logs/{platform}/backtest")
    dirs = sorted(
        (d for d in backtest_dir.iterdir() if d.is_dir()),
        key=lambda d: d.name,
        reverse=True,
    )

    choices: list[questionary.Choice] = []
    for d in dirs:
        label = _log_label(d)
        choices.append(questionary.Choice(label, value=str(d)))

    choices.append(questionary.Choice("← Volver", value="__back__"))
    result = questionary.select("Elige un log:", choices=choices).ask()
    if result is None or result == "__back__":
        return None
    return Path(result)


def _log_label(log_dir: Path) -> str:
    """Genera una etiqueta descriptiva para un log leyendo summary.json."""
    name = log_dir.name  # ej: 2026-04-10_1650_OneMinute
    summary_path = log_dir / "summary.json"

    if not summary_path.exists():
        return name

    try:
        data = json.loads(summary_path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return name

    metrics = data.get("metrics", {})
    trades = metrics.get("total_trades", "?")
    pnl = metrics.get("net_pnl", None)
    win_rate = metrics.get("win_rate", None)

    parts = [name]
    if trades != "?":
        parts.append(f"{trades}t")
    if pnl is not None:
        sign = "+" if pnl >= 0 else ""
        parts.append(f"{sign}{pnl:.0f}")
    if win_rate is not None:
        parts.append(f"WR {win_rate:.0%}")

    return "  ".join(parts)


def _log_actions(log_dir: Path) -> None:
    """Acciones sobre un log seleccionado."""
    charts = log_dir / "charts.html"
    report = log_dir / "REPORT.md"

    choices: list[questionary.Choice] = []
    if charts.exists():
        choices.append(questionary.Choice("📈 Abrir charts.html", value="charts"))
    if report.exists():
        choices.append(questionary.Choice("📄 Abrir REPORT.md", value="report"))
    choices.append(questionary.Choice("📂 Abrir carpeta", value="folder"))
    choices.append(questionary.Choice("← Volver", value=None))

    action = questionary.select(
        f"Log: {log_dir.name}",
        choices=choices,
    ).ask()

    if action is None:
        return

    if action == "charts":
        ui.info(f"Abriendo {charts.name}…")
        webbrowser.open(charts.as_uri())
    elif action == "report":
        ui.info(f"Abriendo {report.name}…")
        webbrowser.open(report.as_uri())
    elif action == "folder":
        import subprocess
        ui.info(f"Abriendo {log_dir.name}…")
        subprocess.Popen(["explorer", str(log_dir)])
