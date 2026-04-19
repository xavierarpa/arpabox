/** Monte Carlo simulation over equity curves. */
export interface MonteCarloResult {
    iterations: number;
    medianFinalEquity: number;
    p5Equity: number;
    p95Equity: number;
    probRuin: number;
    medianMaxDrawdownPct: number;
}
/**
 * Shuffle trade PnLs and build random equity paths.
 *
 * @param pnls - per-trade P&L values from backtest
 * @param ruinDrawdownPct - threshold to consider a run "ruined"
 */
export declare function monteCarloEquity(pnls: number[], initialCapital?: number, iterations?: number, ruinDrawdownPct?: number, seed?: number): MonteCarloResult;
//# sourceMappingURL=monte-carlo.d.ts.map