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
export function monteCarloEquity(
  pnls: number[],
  initialCapital: number = 10_000,
  iterations: number = 10_000,
  ruinDrawdownPct: number = 0.50,
  seed?: number,
): MonteCarloResult {
  if (!pnls.length) {
    return {
      iterations,
      medianFinalEquity: initialCapital,
      p5Equity: initialCapital,
      p95Equity: initialCapital,
      probRuin: 0,
      medianMaxDrawdownPct: 0,
    };
  }

  // Simple seeded PRNG (xorshift32) for reproducibility
  let rngState = seed ?? (Date.now() ^ 0xDEADBEEF);
  function rand(): number {
    rngState ^= rngState << 13;
    rngState ^= rngState >> 17;
    rngState ^= rngState << 5;
    return ((rngState >>> 0) / 4294967296);
  }

  const tradeList = [...pnls];
  const finalEquities: number[] = [];
  const maxDds: number[] = [];
  let ruinCount = 0;

  for (let i = 0; i < iterations; i++) {
    // Fisher-Yates shuffle
    for (let j = tradeList.length - 1; j > 0; j--) {
      const k = Math.floor(rand() * (j + 1));
      [tradeList[j], tradeList[k]] = [tradeList[k], tradeList[j]];
    }

    let equity = initialCapital;
    let peak = equity;
    let maxDd = 0;

    for (const p of tradeList) {
      equity += p;
      if (equity > peak) peak = equity;
      const dd = peak > 0 ? (peak - equity) / peak : 0;
      if (dd > maxDd) maxDd = dd;
    }

    finalEquities.push(equity);
    maxDds.push(maxDd);
    if (maxDd >= ruinDrawdownPct) ruinCount++;
  }

  finalEquities.sort((a, b) => a - b);
  maxDds.sort((a, b) => a - b);

  const n = finalEquities.length;
  return {
    iterations,
    medianFinalEquity: finalEquities[Math.floor(n / 2)],
    p5Equity: finalEquities[Math.floor(n * 0.05)],
    p95Equity: finalEquities[Math.floor(n * 0.95)],
    probRuin: ruinCount / iterations,
    medianMaxDrawdownPct: maxDds[Math.floor(n / 2)],
  };
}
