"""Monte Carlo simulation over equity curves."""

from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Sequence


@dataclass
class MonteCarloResult:
    iterations: int
    median_final_equity: float
    p5_equity: float
    p95_equity: float
    prob_ruin: float  # fraction of runs that hit drawdown > threshold
    median_max_drawdown_pct: float


def monte_carlo_equity(
    pnls: Sequence[float],
    initial_capital: float = 10_000.0,
    iterations: int = 10_000,
    ruin_drawdown_pct: float = 0.50,
    seed: int | None = None,
) -> MonteCarloResult:
    """Shuffle trade PnLs and build random equity paths.

    Parameters
    ----------
    pnls : list of per-trade P&L values from backtest
    ruin_drawdown_pct : threshold to consider a run "ruined"
    """
    if seed is not None:
        random.seed(seed)

    if not pnls:
        return MonteCarloResult(
            iterations=iterations,
            median_final_equity=initial_capital,
            p5_equity=initial_capital,
            p95_equity=initial_capital,
            prob_ruin=0.0,
            median_max_drawdown_pct=0.0,
        )

    trade_list = list(pnls)
    final_equities: list[float] = []
    max_dds: list[float] = []
    ruin_count = 0

    for _ in range(iterations):
        random.shuffle(trade_list)
        equity = initial_capital
        peak = equity
        max_dd = 0.0

        for p in trade_list:
            equity += p
            if equity > peak:
                peak = equity
            dd = (peak - equity) / peak if peak > 0 else 0.0
            if dd > max_dd:
                max_dd = dd

        final_equities.append(equity)
        max_dds.append(max_dd)
        if max_dd >= ruin_drawdown_pct:
            ruin_count += 1

    final_equities.sort()
    max_dds.sort()

    n = len(final_equities)
    return MonteCarloResult(
        iterations=iterations,
        median_final_equity=final_equities[n // 2],
        p5_equity=final_equities[int(n * 0.05)],
        p95_equity=final_equities[int(n * 0.95)],
        prob_ruin=ruin_count / iterations,
        median_max_drawdown_pct=max_dds[n // 2],
    )
