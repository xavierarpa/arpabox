// @arpabox/etoro — public API

export { EtoroClient } from './lib/client.js';
export { EtoroWS } from './lib/ws.js';
export { RateLimiter } from './lib/rate-limiter.js';
export { InstrumentCache } from './lib/instrument-cache.js';
export { OrderManager } from './execution/order-manager.js';
export { PositionManager } from './execution/position-manager.js';
export { downloadCandles } from './backtest/data-downloader.js';
export { runBacktest, backtestComparison } from './backtester.js';
export { main } from './main.js';
export { loadConfig } from './config.js';
export type { EtoroKeys, AppConfig } from './config.js';
