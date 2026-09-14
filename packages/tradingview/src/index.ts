// @arpabox/tradingview — public API

export { loadConfig, type ToolsConfig } from './config.js';
export { fetchCandles, fetchCandlesRange, getLatestPrice, resampleTo4h } from './data.js';
export { analyze, analyzeMulti, type AnalysisResult } from './analyzer.js';
export { scan, scanReport, type ScanOptions } from './scanner.js';
export { runBacktest, backtestComparison, type BacktestOutput } from './backtester.js';
export { buildRunPineOptions, makeRunPine } from './runtime/pine-adapter.js';
export type { RunPineControlOptions, RunPineOptions, PineSimulationModule, PineRuntimeCtor } from './runtime/pine-adapter.js';
export { main } from './main.js';
