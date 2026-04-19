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
export declare function computeMetrics(pnls: number[], equityCurve: number[], initialCapital?: number): Metrics;
//# sourceMappingURL=metrics.d.ts.map