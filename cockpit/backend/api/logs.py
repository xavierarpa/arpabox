"""Log browsing API — list and read backtest logs."""

import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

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


@router.get("/backtests/{platform}/{run_id}/trades")
async def get_backtest_trades(platform: str, run_id: str) -> list[dict[str, Any]]:
    """Return all trades across instruments for a backtest run."""
    logs_root = _logs_base()
    run_dir = logs_root / platform / "backtest" / run_id
    if not run_dir.is_dir():
        raise HTTPException(status_code=404, detail="Run not found")
    trades: list[dict[str, Any]] = []
    for child in sorted(run_dir.iterdir()):
        if not child.is_dir():
            continue
        trades_path = child / "trades.jsonl"
        if not trades_path.exists():
            continue
        with open(trades_path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    trade = json.loads(line)
                    trade.setdefault("symbol", child.name)
                    trades.append(trade)
    trades.sort(key=lambda t: t.get("t_in", ""))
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

    indicator_config_path = sym_dir / "indicator_config.json"
    if indicator_config_path.exists():
        with open(indicator_config_path, encoding="utf-8") as f:
            result["indicator_config"] = json.load(f)
    else:
        result["indicator_config"] = None

    return result


# ─── Indicator config per symbol ──────────────────────────────────────────────


class IndicatorConfigBody(BaseModel):
    pine: str
    inputs: dict[str, Any]
    artifacts: dict[str, Any]


def _validate_sym_dir(platform: str, run_id: str, symbol: str) -> Path:
    """Resolve and validate a symbol directory. Raises HTTPException on failure."""
    logs_root = _logs_base()
    run_dir = logs_root / platform / "backtest" / run_id
    if not run_dir.is_dir():
        raise HTTPException(status_code=404, detail="Run not found")
    # Prevent path traversal
    for part in (platform, run_id, symbol):
        if ".." in part or "/" in part or "\\" in part:
            raise HTTPException(status_code=400, detail="Invalid path")
    sym_dir = run_dir / symbol
    if not sym_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Symbol folder '{symbol}' not found")
    return sym_dir


@router.get("/backtests/{platform}/{run_id}/{symbol}/indicator")
async def get_indicator_config(
    platform: str, run_id: str, symbol: str,
) -> dict[str, Any] | None:
    """Return saved indicator config for a symbol, or null if none exists."""
    sym_dir = _validate_sym_dir(platform, run_id, symbol)
    config_path = sym_dir / "indicator_config.json"
    if not config_path.exists():
        return None
    with open(config_path, encoding="utf-8") as f:
        return json.load(f)


@router.post("/backtests/{platform}/{run_id}/{symbol}/indicator")
async def save_indicator_config(
    platform: str, run_id: str, symbol: str, body: IndicatorConfigBody,
) -> dict[str, str]:
    """Save indicator config + artifacts for a symbol in a backtest."""
    sym_dir = _validate_sym_dir(platform, run_id, symbol)

    # Save indicator_config.json (pine name + input overrides)
    config_data = {"pine": body.pine, "inputs": body.inputs}
    config_path = sym_dir / "indicator_config.json"
    config_path.write_text(json.dumps(config_data, ensure_ascii=False, indent=2), encoding="utf-8")

    # Save pine_artifacts.json (visual result)
    artifacts_path = sym_dir / "pine_artifacts.json"
    artifacts_path.write_text(json.dumps(body.artifacts, ensure_ascii=False), encoding="utf-8")

    return {"status": "ok"}


@router.delete("/backtests/{platform}/{run_id}/{symbol}/indicator")
async def delete_indicator_config(
    platform: str, run_id: str, symbol: str,
) -> dict[str, str]:
    """Remove saved indicator config and artifacts for a symbol."""
    sym_dir = _validate_sym_dir(platform, run_id, symbol)
    for fname in ("indicator_config.json", "pine_artifacts.json"):
        p = sym_dir / fname
        if p.exists():
            p.unlink()
    return {"status": "ok"}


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
