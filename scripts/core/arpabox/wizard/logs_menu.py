"""Submenu to explore and open backtest reports."""

from __future__ import annotations

import json
import webbrowser
from pathlib import Path

import questionary

from arpabox.wizard import ui
from arpabox.wizard.config import PLATFORMS, WizardConfig


def run(cfg: WizardConfig) -> None:
    """Main logs menu: choose platform → log → action."""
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
    """Select a platform that has logs."""
    choices: list[questionary.Choice] = []
    for name in PLATFORMS:
        backtest_dir = cfg.resolve(f"logs/{name}/backtest")
        count = _count_logs(backtest_dir)
        if count > 0:
            choices.append(questionary.Choice(f"{name}  ({count} logs)", value=name))

    if not choices:
        ui.error("No backtest logs found on any platform.")
        return None

    choices.append(questionary.Choice("← Back", value="__back__"))
    result = questionary.select("Which platform?", choices=choices).ask()
    if result is None or result == "__back__":
        return None
    return result


def _count_logs(backtest_dir: Path) -> int:
    """Count log subdirectories in a backtest folder."""
    if not backtest_dir.is_dir():
        return 0
    return sum(1 for d in backtest_dir.iterdir() if d.is_dir())


def _pick_log(cfg: WizardConfig, platform: str) -> Path | None:
    """List available logs (most recent first) and let user choose."""
    backtest_dir = cfg.resolve(f"logs/{platform}/backtest")
    dirs = sorted(
        (d for d in backtest_dir.iterdir() if d.is_dir()),
        key=lambda d: d.name,
        reverse=True,
    )

    choices: list[questionary.Choice] = []
    for d in dirs:
        label = _log_label(d)
        choices.append(questionary.Choice(label, value=str(d)))

    choices.append(questionary.Choice("← Back", value="__back__"))
    result = questionary.select("Choose a log:", choices=choices).ask()
    if result is None or result == "__back__":
        return None
    return Path(result)


def _log_label(log_dir: Path) -> str:
    """Generate a descriptive label for a log by reading summary.json."""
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
    """Actions on a selected log."""
    charts = log_dir / "charts.html"
    report = log_dir / "REPORT.md"

    choices: list[questionary.Choice] = []
    if charts.exists():
        choices.append(questionary.Choice("📈 Open charts.html", value="charts"))
    if report.exists():
        choices.append(questionary.Choice("📄 Open REPORT.md", value="report"))
    choices.append(questionary.Choice("📂 Open folder", value="folder"))
    choices.append(questionary.Choice("← Back", value=None))

    action = questionary.select(
        f"Log: {log_dir.name}",
        choices=choices,
    ).ask()

    if action is None:
        return

    if action == "charts":
        ui.info(f"Opening {charts.name}…")
        webbrowser.open(charts.as_uri())
    elif action == "report":
        ui.info(f"Opening {report.name}…")
        webbrowser.open(report.as_uri())
    elif action == "folder":
        import subprocess
        ui.info(f"Opening {log_dir.name}…")
        subprocess.Popen(["explorer", str(log_dir)])
