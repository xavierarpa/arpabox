// @arpabox/metatrader5 — public API

export { MT5BridgeClient } from './lib/mt5-bridge.js';
export type {
  MT5TradeRequest,
  MT5OrderResult,
  MT5Position,
  MT5AccountInfo,
  MT5Tick,
} from './lib/mt5-bridge.js';
export { OrderManager } from './execution/order-manager.js';
export { PositionManager } from './execution/position-manager.js';
export { downloadCandles } from './backtest/data-downloader.js';
export { runBacktest, backtestComparison } from './backtester.js';
export { main } from './main.js';
export { loadConfig } from './config.js';
export type { MT5Keys, AppConfig } from './config.js';
