"""Dashboard API — aggregated summary from latest backtests."""

import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter

from ..core.config import get_settings

router = APIRouter(tags=["dashboard"])


def _logs_base() -> Path:
    settings = get_settings()
    base_dir = settings.arpabox_config.get("logs", {}).get("base_dir", "logs")
    return settings.workspace_root / base_dir


def _read_json(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (json.JSONDecodeError, OSError):
        return None


def _count_trades(run_dir: Path) -> int:
    trades_path = run_dir / "trades.jsonl"
    if not trades_path.exists():
        return 0
    count = 0
    with open(trades_path, encoding="utf-8") as f:
        for line in f:
            if line.strip():
                count += 1
    return count


@router.get("/dashboard/summary")
async def dashboard_summary() -> dict[str, Any]:
    """Aggregate overview from all backtest runs.

    Returns KPIs, recent runs, and per-platform stats.
    """
    logs_root = _logs_base()
    recent_runs: list[dict[str, Any]] = []
    total_runs = 0
    total_trades = 0
    total_wins = 0
    total_losses = 0
    total_pnl = 0.0
    best_run: dict[str, Any] | None = None
    worst_run: dict[str, Any] | None = None
    platforms: dict[str, dict[str, Any]] = {}

    for platform_dir in sorted(logs_root.iterdir()):
        if not platform_dir.is_dir():
            continue

        platform_name = platform_dir.name
        platform_stats = {"runs": 0, "trades": 0, "net_pnl": 0.0}

        backtest_dir = platform_dir / "backtest"
        if not backtest_dir.is_dir():
            platforms[platform_name] = platform_stats
            continue

        for run_dir in sorted(backtest_dir.iterdir(), reverse=True):
            if not run_dir.is_dir():
                continue

            summary = _read_json(run_dir / "summary.json")
            if not summary:
                continue

            metrics = summary.get("metrics", {})
            run_pnl = metrics.get("net_pnl", 0.0)
            run_trades = metrics.get("total_trades", 0)
            run_wins = metrics.get("wins", 0)
            run_losses = metrics.get("losses", 0)

            run_entry = {
                "id": run_dir.name,
                "platform": platform_name,
                "period": summary.get("period", ""),
                "instruments": summary.get("instruments", 0),
                "total_trades": run_trades,
                "win_rate": metrics.get("win_rate", 0.0),
                "net_pnl": run_pnl,
                "profit_factor": metrics.get("profit_factor", 0.0),
                "initial_capital": summary.get("total_initial_capital", 0.0),
                "final_equity": summary.get("total_final_equity", 0.0),
                "sharpe": metrics.get("avg_sharpe_ratio", 0.0),
            }

            total_runs += 1
            total_trades += run_trades
            total_wins += run_wins
            total_losses += run_losses
            total_pnl += run_pnl

            platform_stats["runs"] += 1
            platform_stats["trades"] += run_trades
            platform_stats["net_pnl"] += run_pnl

            if best_run is None or run_pnl > best_run["net_pnl"]:
                best_run = run_entry
            if worst_run is None or run_pnl < worst_run["net_pnl"]:
                worst_run = run_entry

            # Keep top 10 recent runs
            if len(recent_runs) < 10:
                recent_runs.append(run_entry)

        platforms[platform_name] = platform_stats

    overall_win_rate = (total_wins / total_trades) if total_trades > 0 else 0.0

    return {
        "kpi": {
            "total_runs": total_runs,
            "total_trades": total_trades,
            "total_wins": total_wins,
            "total_losses": total_losses,
            "overall_win_rate": overall_win_rate,
            "total_pnl": total_pnl,
        },
        "best_run": best_run,
        "worst_run": worst_run,
        "recent_runs": recent_runs,
        "platforms": platforms,
    }
