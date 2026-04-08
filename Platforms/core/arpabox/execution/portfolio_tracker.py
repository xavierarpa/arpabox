"""Portfolio tracker — capital accounting & daily P/L."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone


@dataclass
class PortfolioTracker:
    """Track capital, daily P&L, and enforce daily limits."""

    initial_capital: float = 10_000.0
    capital: float = 10_000.0
    daily_pnl: float = 0.0
    daily_trades: int = 0
    max_trades_per_day: int = 3
    daily_loss_limit_pct: float = 0.03
    _last_reset_date: str = ""

    def _check_day_reset(self) -> None:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        if today != self._last_reset_date:
            self.daily_pnl = 0.0
            self.daily_trades = 0
            self._last_reset_date = today

    def record_trade(self, pnl: float) -> None:
        self._check_day_reset()
        self.capital += pnl
        self.daily_pnl += pnl
        self.daily_trades += 1

    def can_trade(self) -> bool:
        self._check_day_reset()
        if self.max_trades_per_day > 0 and self.daily_trades >= self.max_trades_per_day:
            return False
        if self.daily_pnl < 0 and abs(self.daily_pnl) >= self.capital * self.daily_loss_limit_pct:
            return False
        return True

    @property
    def daily_loss_hit(self) -> bool:
        self._check_day_reset()
        return self.daily_pnl < 0 and abs(self.daily_pnl) >= self.capital * self.daily_loss_limit_pct
