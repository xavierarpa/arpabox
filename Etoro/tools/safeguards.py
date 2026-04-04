"""Safeguards — daily loss limit, pause logic, trade count cap."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from .execution.portfolio_tracker import PortfolioTracker
from .logging_arpa.logger import StructuredLogger
from .logging_arpa.schemas import ErrorLog


class Safeguards:
    """Evaluate whether the agent should continue or pause."""

    def __init__(
        self,
        tracker: PortfolioTracker,
        logger: StructuredLogger,
        pause_hours: int = 24,
    ):
        self.tracker = tracker
        self.logger = logger
        self.pause_hours = pause_hours
        self._paused_until: datetime | None = None

    @property
    def is_paused(self) -> bool:
        if self._paused_until is None:
            return False
        if datetime.now(timezone.utc) >= self._paused_until:
            self._paused_until = None
            return False
        return True

    def check(self) -> str | None:
        """Return reason string if the agent must stop, else None."""
        if self.is_paused:
            return f"Paused until {self._paused_until.isoformat()}"

        if self.tracker.daily_loss_hit:
            self._paused_until = datetime.now(timezone.utc) + timedelta(hours=self.pause_hours)
            reason = (
                f"Daily loss limit hit ({self.tracker.daily_pnl:.2f}). "
                f"Pausing for {self.pause_hours}h."
            )
            self.logger.error(ErrorLog(
                ts=datetime.now(timezone.utc),
                module="safeguards",
                error_type="DAILY_LOSS_LIMIT",
                message=reason,
            ))
            return reason

        if not self.tracker.can_trade():
            return f"Max daily trades reached ({self.tracker.daily_trades})"

        return None
