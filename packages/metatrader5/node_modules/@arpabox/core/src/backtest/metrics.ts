/** Performance metrics for backtest results. */

export interface Metrics {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;
  expectancy: number;
  maxDrawdownPct: number;
  maxDrawdownAbs: number;
  netPnl: number;
  sharpeRatio: number;
  riskOfRuin: number;
  kellyFraction: number;
}

function emptyMetrics(): Metrics {
  return {
    totalTrades: 0, wins: 0, losses: 0, winRate: 0,
    avgWin: 0, avgLoss: 0, profitFactor: 0, expectancy: 0,
    maxDrawdownPct: 0, maxDrawdownAbs: 0, netPnl: 0,
    sharpeRatio: 0, riskOfRuin: 0, kellyFraction: 0,
  };
}

export function computeMetrics(
  pnls: number[],
  equityCurve: number[],
  initialCapital: number = 10_000,
): Metrics {
  const m = emptyMetrics();
  if (!pnls.length) return m;

  m.totalTrades = pnls.length;
  m.netPnl = pnls.reduce((a, b) => a + b, 0);

  const winPnls = pnls.filter(p => p > 0);
  const lossPnls = pnls.filter(p => p <= 0);
  m.wins = winPnls.length;
  m.losses = lossPnls.length;
  m.winRate = m.totalTrades ? m.wins / m.totalTrades : 0;
  m.avgWin = m.wins ? winPnls.reduce((a, b) => a + b, 0) / m.wins : 0;
  m.avgLoss = m.losses ? lossPnls.reduce((a, b) => a + b, 0) / m.losses : 0;

  const grossProfit = winPnls.reduce((a, b) => a + b, 0);
  const grossLoss = Math.abs(lossPnls.reduce((a, b) => a + b, 0));
  m.profitFactor = grossLoss > 0 ? grossProfit / grossLoss : Infinity;

  // Expectancy = (win_rate * avg_win) + (loss_rate * avg_loss)
  m.expectancy = (m.winRate * m.avgWin) + ((1 - m.winRate) * m.avgLoss);

  // Kelly fraction
  if (m.avgLoss !== 0) {
    const wlRatio = m.avgWin / Math.abs(m.avgLoss);
    m.kellyFraction = wlRatio > 0 ? m.winRate - (1 - m.winRate) / wlRatio : 0;
  }
  m.kellyFraction = Math.max(0, m.kellyFraction);

  // Max drawdown
  if (equityCurve.length) {
    let peak = equityCurve[0];
    for (const eq of equityCurve) {
      if (eq > peak) peak = eq;
      const dd = peak - eq;
      if (dd > m.maxDrawdownAbs) {
        m.maxDrawdownAbs = dd;
        m.maxDrawdownPct = peak > 0 ? dd / peak : 0;
      }
    }
  }

  // Sharpe (simplified, risk-free = 0)
  if (pnls.length > 1) {
    const returns = pnls.map(p => p / initialCapital);
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (returns.length - 1);
    const std = Math.sqrt(variance);
    m.sharpeRatio = std > 0 ? mean / std : 0;
  }

  // Risk of ruin (simplified)
  if (m.winRate > 0 && m.winRate < 1 && m.avgLoss !== 0 && m.avgWin > 0) {
    const a = (1 - m.winRate) / m.winRate;
    m.riskOfRuin = Math.min(1, a ** 10);
  }

  return m;
}
