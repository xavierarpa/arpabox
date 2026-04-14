"""Log browsing API — list and read backtest logs."""

import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException

from ..core.config import get_settings

router = APIRouter(tags=["logs"])


def _logs_base() -> Path:
    settings = get_settings()
    base_dir = settings.arpabox_config.get("logs", {}).get("base_dir", "logs")
    return settings.workspace_root / base_dir


@router.get("/backtests")
async def list_backtests() -> list[dict[str, Any]]:
    """List all backtest log folders with summary data."""
    results: list[dict[str, Any]] = []
    logs_root = _logs_base()

    for platform_dir in sorted(logs_root.iterdir()):
        if not platform_dir.is_dir():
            continue
        backtest_dir = platform_dir / "backtest"
        if not backtest_dir.is_dir():
            continue

        for run_dir in sorted(backtest_dir.iterdir(), reverse=True):
            if not run_dir.is_dir():
                continue

            entry: dict[str, Any] = {
                "id": run_dir.name,
                "platform": platform_dir.name,
                "path": str(run_dir.relative_to(logs_root)),
                "has_tradeviewer": (run_dir / "charts.html").exists(),
                "has_report": (run_dir / "REPORT.md").exists(),
            }

            # Try to read summary.json
            summary_path = run_dir / "summary.json"
            if summary_path.exists():
                try:
                    with open(summary_path, encoding="utf-8") as f:
                        summary = json.load(f)
                    entry["summary"] = summary
                except (json.JSONDecodeError, OSError):
                    entry["summary"] = None
            else:
                entry["summary"] = None

            results.append(entry)

    return results


@router.get("/backtests/{platform}/{run_id}/summary")
async def get_backtest_summary(platform: str, run_id: str) -> dict[str, Any]:
    """Return summary.json for a specific backtest run."""
    logs_root = _logs_base()
    summary_path = logs_root / platform / "backtest" / run_id / "summary.json"
    if not summary_path.exists():
        raise HTTPException(status_code=404, detail="summary.json not found")
    with open(summary_path, encoding="utf-8") as f:
        return json.load(f)


@router.get("/backtests/{platform}/{run_id}/report")
async def get_backtest_report(platform: str, run_id: str) -> dict[str, str]:
    """Return REPORT.md content for a specific backtest run."""
    logs_root = _logs_base()
    report_path = logs_root / platform / "backtest" / run_id / "REPORT.md"
    if not report_path.exists():
        raise HTTPException(status_code=404, detail="REPORT.md not found")
    return {"content": report_path.read_text(encoding="utf-8")}
