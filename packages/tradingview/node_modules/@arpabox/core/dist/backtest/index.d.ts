export { type SlMove, type TpMove, type Trade, type BacktestResult, createTrade, createBacktestResult } from './types.js';
export { type Metrics, computeMetrics } from './metrics.js';
export { type MonteCarloResult, monteCarloEquity } from './monte-carlo.js';
export { generateReport, generateConsolidatedReport } from './report.js';
export { normalizePineRuntimeTrades, saveBacktestCandles } from './pine-runtime-adapter.js';
export { CandleCache } from './candle-cache.js';
export { parseCandles, saveCandles, loadCandles } from './candle-parser.js';
export { type RunStrategyFn, type BacktestPipelineOptions, runBacktestPipeline } from './runner.js';
//# sourceMappingURL=index.d.ts.map