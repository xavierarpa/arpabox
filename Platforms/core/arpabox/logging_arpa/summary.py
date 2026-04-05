"""End-of-day summary generator from log files."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path


@dataclass
class DailySummary:
    date: str = ""
    total_signals: int = 0
    total_orders: int = 0
    filled_orders: int = 0
    cancelled_orders: int = 0
    trades_closed: int = 0
    gross_pnl: float = 0.0
    wins: int = 0
    losses: int = 0
    errors: int = 0

    def win_rate(self) -> float:
        total = self.wins + self.losses
        return self.wins / total if total > 0 else 0.0


def build_daily_summary(logs_dir: Path, date: str | None = None) -> DailySummary:
    """Parse JSONL log files for a given date and aggregate.

    Parameters
    ----------
    logs_dir : path to logs/{environment}
    date : YYYY-MM-DD string; defaults to today UTC
    """
    if date is None:
        date = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    s = DailySummary(date=date)
    fname = f"{date}.jsonl"

    # Signals
    sig_file = logs_dir / "signals" / fname
    if sig_file.exists():
        with open(sig_file) as f:
            s.total_signals = sum(1 for _ in f)

    # Orders
    ord_file = logs_dir / "orders" / fname
    if ord_file.exists():
        with open(ord_file) as f:
            for line in f:
                row = json.loads(line)
                s.total_orders += 1
                action = row.get("action", "")
                if action == "FILLED":
                    s.filled_orders += 1
                elif action == "CANCELLED":
                    s.cancelled_orders += 1

    # Positions (closed)
    pos_file = logs_dir / "positions" / fname
    if pos_file.exists():
        with open(pos_file) as f:
            for line in f:
                row = json.loads(line)
                if row.get("action") == "CLOSED":
                    s.trades_closed += 1
                    pnl = row.get("pnl", 0)
                    s.gross_pnl += pnl
                    if pnl > 0:
                        s.wins += 1
                    else:
                        s.losses += 1

    # Errors
    err_file = logs_dir / "errors" / fname
    if err_file.exists():
        with open(err_file) as f:
            s.errors = sum(1 for _ in f)

    return s
