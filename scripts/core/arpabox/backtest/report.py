"""Generate backtest summary as JSON + JSONL."""

from __future__ import annotations

import json
from dataclasses import asdict
from pathlib import Path
from typing import Any

from .types import BacktestResult
from .metrics import compute_metrics
from .monte_carlo import monte_carlo_equity


def _serialize_trade(t: "Trade") -> dict[str, Any]:
    """Serialize a Trade to the minimal source-only JSONL row."""
    from .types import Trade  # noqa: F811 — deferred to avoid circular
    return {
        "dir": t.direction,
        "entry": t.entry_price,
        "exit": t.exit_price,
        "t_in": t.entry_time,
        "t_out": t.exit_time,
        "reason": t.exit_reason,
        "sl": [{"t": m.t, "p": m.p} for m in t.sl],
        "tp": [{"t": m.t, "p": m.p} for m in t.tp],
    }


def _derive_trade_stats(trades: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute trade_stats from serialized trade rows."""
    if not trades:
        return {
            "sl_moved_to_be": 0,
            "sl_trailed": 0,
        }
    be_count = 0
    trail_count = 0
    for t in trades:
        sl_list = t.get("sl", [])
        if len(sl_list) > 1:
            trail_count += 1
            entry = t.get("entry", 0)
            if any(abs(m["p"] - entry) < 1e-8 for m in sl_list[1:]):
                be_count += 1
    return {
        "sl_moved_to_be": be_count,
        "sl_trailed": trail_count,
    }


def generate_report(
    result: BacktestResult,
    output_dir: Path,
    mc_iterations: int = 10_000,
) -> Path:
    """Compute metrics + Monte Carlo and write report files.

    Returns path to the markdown report.
    """
    output_dir.mkdir(parents=True, exist_ok=True)

    # Derive PnL from source fields for metrics
    pnls: list[float] = []
    for t in result.trades:
        if t.exit_price is not None and t.sl:
            dir_sign = 1 if t.direction == "LONG" else -1
            risk = abs(t.entry_price - t.sl[0].p)
            lot = (result.initial_capital * 0.01 / risk) if risk > 0 else 0
            pnl = (t.exit_price - t.entry_price) * dir_sign * lot
            pnls.append(pnl)
        else:
            pnls.append(0.0)

    metrics = compute_metrics(pnls, result.equity_curve, result.initial_capital)
    mc = monte_carlo_equity(pnls, result.initial_capital, mc_iterations)

    # JSONL trade log — source-only fields
    trade_rows: list[dict[str, Any]] = []
    trades_path = output_dir / "trades.jsonl"
    with open(trades_path, "w") as f:
        for t in result.trades:
            row = _serialize_trade(t)
            trade_rows.append(row)
            f.write(json.dumps(row) + "\n")

    # Summary JSON
    trade_stats = _derive_trade_stats(trade_rows)

    summary_path = output_dir / "summary.json"
    summary = {
        "metrics": asdict(metrics),
        "monte_carlo": asdict(mc),
        "initial_capital": result.initial_capital,
        "final_equity": result.equity_curve[-1] if result.equity_curve else result.initial_capital,
        "trade_stats": trade_stats,
    }
    with open(summary_path, "w") as f:
        json.dump(summary, f, indent=2)

    return output_dir / "summary.json"





# ---------------------------------------------------------------------------
# Consolidated report across all instruments
# ---------------------------------------------------------------------------


def _aggregate_trade_stats(
    all_trades: list[dict], summaries: list[tuple[str, dict]]
) -> dict:
    """Build aggregated trade_stats from per-instrument summaries & trades."""
    be_count = sum(s.get("trade_stats", {}).get("sl_moved_to_be", 0) for _, s in summaries)
    trail_count = sum(s.get("trade_stats", {}).get("sl_trailed", 0) for _, s in summaries)
    return {
        "sl_moved_to_be": be_count,
        "sl_trailed": trail_count,
    }


def generate_consolidated_report(run_dir: Path, period: str, count: int) -> Path:
    """Read each instrument's summary.json and produce a single overview report.

    Also writes consolidated ``summary.json`` and ``trades.jsonl`` at the run
    root so every artefact that exists per-instrument also exists globally.
    """
    summaries: list[tuple[str, dict[str, Any]]] = []
    for child in sorted(run_dir.iterdir()):
        summary_file = child / "summary.json"
        if child.is_dir() and summary_file.exists():
            with open(summary_file) as f:
                summaries.append((child.name, json.load(f)))

    if not summaries:
        return run_dir / "summary.json"

    # ------------------------------------------------------------------
    # Collect all trades for aggregation
    # ------------------------------------------------------------------
    all_trades: list[dict] = []
    for sym, _ in summaries:
        trades_file = run_dir / sym / "trades.jsonl"
        if trades_file.exists():
            with open(trades_file) as f:
                for line in f:
                    line = line.strip()
                    if line:
                        trade = json.loads(line)
                        trade["symbol"] = sym
                        all_trades.append(trade)

    all_trades.sort(key=lambda t: t.get("t_in", ""))

    # ------------------------------------------------------------------
    # Aggregate metrics
    # ------------------------------------------------------------------
    total_trades = sum(s["metrics"]["total_trades"] for _, s in summaries)
    total_wins = sum(s["metrics"]["wins"] for _, s in summaries)
    total_losses = sum(s["metrics"]["losses"] for _, s in summaries)
    total_pnl = sum(s["metrics"]["net_pnl"] for _, s in summaries)
    overall_wr = total_wins / total_trades if total_trades else 0.0
    capital = summaries[0][1]["initial_capital"]
    total_capital = capital * len(summaries)
    total_final_equity = sum(s["final_equity"] for _, s in summaries)

    all_pnls: list[float] = []
    for sym, s_data in summaries:
        cap = s_data.get("initial_capital", capital)
        sym_trades = [t for t in all_trades if t.get("symbol") == sym]
        for t in sym_trades:
            sl_list = t.get("sl", [])
            entry = t.get("entry", 0)
            exit_p = t.get("exit")
            if exit_p is not None and sl_list:
                d = 1 if t.get("dir") == "LONG" else -1
                risk = abs(entry - sl_list[0].get("p", entry))
                lot = (cap * 0.01 / risk) if risk > 0 else 0
                all_pnls.append((exit_p - entry) * d * lot)
            else:
                all_pnls.append(0.0)
    win_pnls = [p for p in all_pnls if p > 0]
    loss_pnls = [p for p in all_pnls if p <= 0]
    avg_win = sum(win_pnls) / len(win_pnls) if win_pnls else 0.0
    avg_loss = sum(loss_pnls) / len(loss_pnls) if loss_pnls else 0.0
    gross_profit = sum(win_pnls)
    gross_loss = abs(sum(loss_pnls))
    profit_factor = gross_profit / gross_loss if gross_loss > 0 else float("inf")
    expectancy = (overall_wr * avg_win) + ((1 - overall_wr) * avg_loss) if total_trades else 0.0

    kelly = 0.0
    if avg_loss != 0:
        wl_ratio = avg_win / abs(avg_loss)
        kelly = overall_wr - (1 - overall_wr) / wl_ratio if wl_ratio > 0 else 0.0
    kelly = max(0.0, kelly)

    max_dd_pcts = [s["metrics"]["max_drawdown_pct"] for _, s in summaries if s["metrics"]["total_trades"] > 0]
    worst_dd = max(max_dd_pcts) if max_dd_pcts else 0.0

    sharpe_vals = [s["metrics"]["sharpe_ratio"] for _, s in summaries if s["metrics"]["total_trades"] > 0]
    avg_sharpe = sum(sharpe_vals) / len(sharpe_vals) if sharpe_vals else 0.0

    # ------------------------------------------------------------------
    # Consolidated summary.json
    # ------------------------------------------------------------------
    consolidated_summary = {
        "instruments": len(summaries),
        "period": period,
        "candles": count,
        "initial_capital_per_instrument": capital,
        "total_initial_capital": total_capital,
        "total_final_equity": round(total_final_equity, 2),
        "metrics": {
            "total_trades": total_trades,
            "wins": total_wins,
            "losses": total_losses,
            "win_rate": round(overall_wr, 4),
            "avg_win": round(avg_win, 2),
            "avg_loss": round(avg_loss, 2),
            "profit_factor": profit_factor if profit_factor != float("inf") else "Infinity",
            "expectancy": round(expectancy, 2),
            "kelly_fraction": round(kelly, 4),
            "net_pnl": round(total_pnl, 2),
            "worst_instrument_drawdown_pct": round(worst_dd, 4),
            "avg_sharpe_ratio": round(avg_sharpe, 2),
        },
        "trade_stats": _aggregate_trade_stats(all_trades, summaries),
        "per_instrument": {
            sym: s for sym, s in summaries
        },
    }
    with open(run_dir / "summary.json", "w") as f:
        json.dump(consolidated_summary, f, indent=2)

    return run_dir / "summary.json"
