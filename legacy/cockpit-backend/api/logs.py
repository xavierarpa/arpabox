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
    """Return summary.json for a specific backtest run.

    Tries consolidated summary.json at run root first; if missing, aggregates
    per-symbol summaries as fallback.
    """
    logs_root = _logs_base()
    run_dir = logs_root / platform / "backtest" / run_id
    if not run_dir.is_dir():
        raise HTTPException(status_code=404, detail="Run not found")

    # 1. Consolidated summary at run root
    summary_path = run_dir / "summary.json"
    if summary_path.exists():
        with open(summary_path, encoding="utf-8") as f:
            return json.load(f)

    # 2. Fallback: aggregate per-symbol summaries
    summaries: list[tuple[str, dict[str, Any]]] = []
    for child in sorted(run_dir.iterdir()):
        if not child.is_dir():
            continue
        sym_summary = child / "summary.json"
        if sym_summary.exists():
            with open(sym_summary, encoding="utf-8") as f:
                summaries.append((child.name, json.load(f)))
    if not summaries:
        raise HTTPException(status_code=404, detail="No summary data found")

    # Aggregate metrics matching generate_consolidated_report shape
    total_trades = sum(s["metrics"]["total_trades"] for _, s in summaries)
    total_wins = sum(s["metrics"]["wins"] for _, s in summaries)
    total_losses = sum(s["metrics"]["losses"] for _, s in summaries)
    total_pnl = sum(s["metrics"]["net_pnl"] for _, s in summaries)
    overall_wr = total_wins / total_trades if total_trades else 0.0
    capital = summaries[0][1].get("initial_capital", 10_000)
    total_capital = capital * len(summaries)
    total_final_equity = sum(s.get("final_equity", 0) for _, s in summaries)

    win_pnls = [s["metrics"]["avg_win"] for _, s in summaries if s["metrics"]["avg_win"] > 0]
    loss_avgs = [s["metrics"]["avg_loss"] for _, s in summaries if s["metrics"]["avg_loss"] < 0]
    avg_win = sum(win_pnls) / len(win_pnls) if win_pnls else 0.0
    avg_loss = sum(loss_avgs) / len(loss_avgs) if loss_avgs else 0.0
    gross_profit = max(total_pnl, 0) if total_pnl > 0 else sum(
        s["metrics"]["net_pnl"] for _, s in summaries if s["metrics"]["net_pnl"] > 0
    )
    gross_loss = abs(sum(
        s["metrics"]["net_pnl"] for _, s in summaries if s["metrics"]["net_pnl"] <= 0
    ))
    profit_factor = gross_profit / gross_loss if gross_loss > 0 else 0.0
    expectancy = (overall_wr * avg_win + (1 - overall_wr) * avg_loss) if total_trades else 0.0

    kelly = 0.0
    if avg_loss != 0:
        wl_ratio = avg_win / abs(avg_loss) if avg_loss != 0 else 0
        kelly = max(0.0, overall_wr - (1 - overall_wr) / wl_ratio) if wl_ratio > 0 else 0.0

    active = [(n, s) for n, s in summaries if s["metrics"]["total_trades"] > 0]
    max_dd_pcts = [s["metrics"]["max_drawdown_pct"] for _, s in active]
    worst_dd = max(max_dd_pcts) if max_dd_pcts else 0.0
    sharpe_vals = [s["metrics"]["sharpe_ratio"] for _, s in active]
    avg_sharpe = sum(sharpe_vals) / len(sharpe_vals) if sharpe_vals else 0.0

    total_be = sum(s.get("trade_stats", {}).get("sl_moved_to_be", 0) for _, s in summaries)
    total_trail = sum(s.get("trade_stats", {}).get("sl_trailed", 0) for _, s in summaries)

    return {
        "instruments": len(summaries),
        "period": "unknown",
        "candles": 0,
        "initial_capital_per_instrument": capital,
        "total_initial_capital": round(total_capital, 2),
        "total_final_equity": round(total_final_equity, 2),
        "metrics": {
            "total_trades": total_trades,
            "wins": total_wins,
            "losses": total_losses,
            "win_rate": round(overall_wr, 4),
            "avg_win": round(avg_win, 2),
            "avg_loss": round(avg_loss, 2),
            "profit_factor": round(profit_factor, 4),
            "expectancy": round(expectancy, 2),
            "kelly_fraction": round(kelly, 4),
            "net_pnl": round(total_pnl, 2),
            "worst_instrument_drawdown_pct": round(worst_dd, 4),
            "avg_sharpe_ratio": round(avg_sharpe, 2),
        },
        "trade_stats": {
            "sl_moved_to_be": total_be,
            "sl_trailed": total_trail,
        },
    }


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


@router.get("/backtests/{platform}/{run_id}/all-candles")
async def get_all_candles(platform: str, run_id: str) -> dict[str, list[dict[str, Any]]]:
    """Return candles for every symbol in a backtest run, keyed by symbol."""
    logs_root = _logs_base()
    run_dir = logs_root / platform / "backtest" / run_id
    if not run_dir.is_dir():
        raise HTTPException(status_code=404, detail="Run not found")
    result: dict[str, list[dict[str, Any]]] = {}
    for child in sorted(run_dir.iterdir()):
        if not child.is_dir():
            continue
        candles_path = child / "candles.json"
        if candles_path.exists():
            with open(candles_path, encoding="utf-8") as f:
                result[child.name] = json.load(f)
    return result


@router.get("/backtests/{platform}/{run_id}/instrument-summaries")
async def get_instrument_summaries(platform: str, run_id: str) -> dict[str, Any]:
    """Return per-instrument summary.json for all symbols in a backtest run."""
    logs_root = _logs_base()
    run_dir = logs_root / platform / "backtest" / run_id
    if not run_dir.is_dir():
        raise HTTPException(status_code=404, detail="Run not found")
    result: dict[str, Any] = {}
    for child in sorted(run_dir.iterdir()):
        if not child.is_dir():
            continue
        sym_summary = child / "summary.json"
        if sym_summary.exists():
            with open(sym_summary, encoding="utf-8") as f:
                result[child.name] = json.load(f)
    if not result:
        raise HTTPException(status_code=404, detail="No instrument summaries found")
    return result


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
