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


@router.get("/backtests/{platform}/{run_id}/trades")
async def get_backtest_trades(platform: str, run_id: str) -> list[dict[str, Any]]:
    """Return trades from trades.jsonl for a specific backtest run."""
    logs_root = _logs_base()
    trades_path = logs_root / platform / "backtest" / run_id / "trades.jsonl"
    if not trades_path.exists():
        raise HTTPException(status_code=404, detail="trades.jsonl not found")
    trades: list[dict[str, Any]] = []
    with open(trades_path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                trades.append(json.loads(line))
    return trades


@router.get("/backtests/{platform}/{run_id}/tradeviewer/{symbol}")
async def get_tradeviewer_data(
    platform: str, run_id: str, symbol: str
) -> dict[str, Any]:
    """Return candles, Pine artifacts, and Pine settings for one symbol."""
    logs_root = _logs_base()
    run_dir = logs_root / platform / "backtest" / run_id
    if not run_dir.is_dir():
        raise HTTPException(status_code=404, detail="Run not found")

    sym_dir = run_dir / symbol
    if not sym_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Symbol folder '{symbol}' not found")

    result: dict[str, Any] = {"symbol": symbol}

    candles_path = sym_dir / "candles.json"
    if candles_path.exists():
        with open(candles_path, encoding="utf-8") as f:
            result["candles"] = json.load(f)
    else:
        result["candles"] = []

    pine_path = sym_dir / "pine_artifacts.json"
    if pine_path.exists():
        with open(pine_path, encoding="utf-8") as f:
            result["pine_artifacts"] = json.load(f)
    else:
        result["pine_artifacts"] = None

    settings_path = sym_dir / "pine_settings.json"
    if settings_path.exists():
        with open(settings_path, encoding="utf-8") as f:
            result["pine_settings"] = json.load(f)
    else:
        result["pine_settings"] = None

    return result


@router.patch("/backtests/{platform}/{run_id}/rename")
async def rename_backtest(platform: str, run_id: str, body: dict[str, str]) -> dict[str, str]:
    """Rename a backtest run folder."""
    new_name = body.get("new_name", "").strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="new_name is required")
    # Prevent path traversal
    if "/" in new_name or "\\" in new_name or ".." in new_name:
        raise HTTPException(status_code=400, detail="Invalid name")
    logs_root = _logs_base()
    run_dir = logs_root / platform / "backtest" / run_id
    if not run_dir.is_dir():
        raise HTTPException(status_code=404, detail="Run not found")
    new_dir = run_dir.parent / new_name
    if new_dir.exists():
        raise HTTPException(status_code=409, detail="A run with that name already exists")
    run_dir.rename(new_dir)
    return {"id": new_name}


@router.get("/backtests/{platform}/{run_id}/symbols")
async def get_backtest_symbols(platform: str, run_id: str) -> list[str]:
    """Return list of symbol folders available for a backtest run."""
    logs_root = _logs_base()
    run_dir = logs_root / platform / "backtest" / run_id
    if not run_dir.is_dir():
        raise HTTPException(status_code=404, detail="Run not found")
    return sorted(
        d.name for d in run_dir.iterdir()
        if d.is_dir() and (d / "candles.json").exists()
    )
