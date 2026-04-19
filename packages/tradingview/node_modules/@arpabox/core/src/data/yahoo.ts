/**
 * Yahoo Finance data — symbol mapping and point values.
 *
 * NOTE: Actual data fetching requires `yahoo-finance2` npm package.
 * This module provides the mapping tables and interfaces.
 * The fetch implementation will be added when the package is integrated.
 */

import type { Candle } from '../strategy/types.js';

// ── Symbol Mapping ──────────────────────────────────────────────────────

export const SYMBOL_MAP: Record<string, string> = {
  // Commodities
  GOLD: 'GC=F', XAUUSD: 'GC=F', SILVER: 'SI=F', XAGUSD: 'SI=F',
  OIL: 'CL=F', WTI: 'CL=F', NATGAS: 'NG=F', COPPER: 'HG=F',
  // Crypto
  BTC: 'BTC-USD', BTCUSD: 'BTC-USD', ETH: 'ETH-USD', ETHUSD: 'ETH-USD',
  SOL: 'SOL-USD', SOLUSD: 'SOL-USD', XRP: 'XRP-USD', XRPUSD: 'XRP-USD',
  BNB: 'BNB-USD', BNBUSD: 'BNB-USD', ADA: 'ADA-USD', ADAUSD: 'ADA-USD',
  // Forex
  EURUSD: 'EURUSD=X', GBPUSD: 'GBPUSD=X', USDJPY: 'JPY=X',
  AUDUSD: 'AUDUSD=X', USDCAD: 'CAD=X', USDCHF: 'CHF=X', NZDUSD: 'NZDUSD=X',
  // Indices
  SPX500: '^GSPC', US500: '^GSPC', NSDQ100: '^NDX', NAS100: '^NDX',
  DJI: '^DJI', US30: '^DJI', DAX: '^GDAXI', GER40: '^GDAXI',
  // Stocks (pass-through)
  AAPL: 'AAPL', MSFT: 'MSFT', NVDA: 'NVDA', AMZN: 'AMZN',
  GOOG: 'GOOG', META: 'META', TSLA: 'TSLA',
};

export const POINT_VALUES: Record<string, number> = {
  'GC=F': 1, 'SI=F': 1, 'CL=F': 1, 'NG=F': 1, 'HG=F': 1,
  'BTC-USD': 1, 'ETH-USD': 1, 'SOL-USD': 1, 'XRP-USD': 1, 'BNB-USD': 1, 'ADA-USD': 1,
  'EURUSD=X': 10, 'GBPUSD=X': 10, 'JPY=X': 10,
  'AUDUSD=X': 10, 'CAD=X': 10, 'CHF=X': 10, 'NZDUSD=X': 10,
  '^GSPC': 1, '^NDX': 1, '^DJI': 1, '^GDAXI': 1,
};

export const DEFAULT_WATCHLIST = ['GOLD', 'BTC', 'ETH', 'EURUSD', 'GBPUSD', 'SPX500', 'NSDQ100'];

export function resolveTicker(symbol: string): string {
  const upper = symbol.toUpperCase().replace(/\s/g, '');
  return SYMBOL_MAP[upper] ?? symbol;
}

export function getPointValue(ticker: string): number {
  return POINT_VALUES[ticker] ?? 1.0;
}
