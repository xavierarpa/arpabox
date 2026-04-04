"""Performance metrics for backtest results."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Sequence


@dataclass
class Metrics:
    total_trades: int = 0
    wins: int = 0
    losses: int = 0
    win_rate: float = 0.0
    avg_win: float = 0.0
    avg_loss: float = 0.0
    profit_factor: float = 0.0
    expectancy: float = 0.0
    max_drawdown_pct: float = 0.0
    max_drawdown_abs: float = 0.0
    net_pnl: float = 0.0
    sharpe_ratio: float = 0.0
    risk_of_ruin: float = 0.0
    kelly_fraction: float = 0.0


def compute_metrics(
    pnls: Sequence[float],
    equity_curve: Sequence[float],
    initial_capital: float = 10_000.0,
) -> Metrics:
    m = Metrics()
    if not pnls:
        return m

    m.total_trades = len(pnls)
    m.net_pnl = sum(pnls)

    win_pnls = [p for p in pnls if p > 0]
    loss_pnls = [p for p in pnls if p <= 0]
    m.wins = len(win_pnls)
    m.losses = len(loss_pnls)
    m.win_rate = m.wins / m.total_trades if m.total_trades else 0.0
    m.avg_win = sum(win_pnls) / m.wins if m.wins else 0.0
    m.avg_loss = sum(loss_pnls) / m.losses if m.losses else 0.0

    gross_profit = sum(win_pnls)
    gross_loss = abs(sum(loss_pnls))
    m.profit_factor = gross_profit / gross_loss if gross_loss > 0 else float("inf")

    # Expectancy = (win_rate * avg_win) - (loss_rate * |avg_loss|)
    m.expectancy = (m.win_rate * m.avg_win) + ((1 - m.win_rate) * m.avg_loss)

    # Kelly fraction
    if m.avg_loss != 0:
        w_l_ratio = m.avg_win / abs(m.avg_loss)
        m.kelly_fraction = m.win_rate - (1 - m.win_rate) / w_l_ratio if w_l_ratio > 0 else 0.0
    m.kelly_fraction = max(0.0, m.kelly_fraction)

    # Max drawdown
    if equity_curve:
        peak = equity_curve[0]
        max_dd_abs = 0.0
        max_dd_pct = 0.0
        for eq in equity_curve:
            if eq > peak:
                peak = eq
            dd = peak - eq
            if dd > max_dd_abs:
                max_dd_abs = dd
                max_dd_pct = dd / peak if peak > 0 else 0.0
        m.max_drawdown_abs = max_dd_abs
        m.max_drawdown_pct = max_dd_pct

    # Sharpe (simplified: using trade returns, risk-free = 0)
    if len(pnls) > 1:
        returns = [p / initial_capital for p in pnls]
        mean_r = sum(returns) / len(returns)
        var_r = sum((r - mean_r) ** 2 for r in returns) / (len(returns) - 1)
        std_r = math.sqrt(var_r) if var_r > 0 else 0.0
        m.sharpe_ratio = mean_r / std_r if std_r > 0 else 0.0

    # Risk of ruin (simplified formula)
    if m.win_rate > 0 and m.win_rate < 1 and m.avg_loss != 0:
        q = 1 - m.win_rate
        if m.avg_win > 0:
            a = q / m.win_rate
            m.risk_of_ruin = min(1.0, a ** 10)  # survive 10 consecutive losses

    return m
