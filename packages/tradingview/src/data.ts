/**
 * Yahoo Finance data fetching — direct REST API for historical, yahoo-finance2 for quotes.
 */

import yahooFinance from 'yahoo-finance2';
import {
  resolveTicker,
  getPointValue,
  DEFAULT_WATCHLIST,
  type Candle,
} from '@arpabox/core';

export { resolveTicker, getPointValue, DEFAULT_WATCHLIST };

// ── Yahoo Finance v8 chart REST API ──────────────────────────────────────────

interface YfChartQuote {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  volume: number | null;
}

async function fetchYfChart(
  ticker: string,
  period1: string,
  period2: string | undefined,
  interval: string,
): Promise<YfChartQuote[]> {
  const p1 = Math.floor(new Date(period1).getTime() / 1000);
  const params = new URLSearchParams({
    period1: String(p1),
    interval,
    includeAdjustedClose: 'true',
  });
  // Yahoo's chart API treats a missing period2 as -1 and rejects when
  // period1 is recent, so always send an explicit upper bound.
  const p2 = period2
    ? Math.floor(new Date(period2).getTime() / 1000)
    : Math.floor(Date.now() / 1000);
  params.set('period2', String(p2));

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?${params}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Yahoo Finance ${res.status}: ${await res.text()}`);

  const json = await res.json() as {
    chart: {
      result: Array<{
        timestamp: number[];
        indicators: {
          quote: Array<{
            open: (number | null)[];
            high: (number | null)[];
            low: (number | null)[];
            close: (number | null)[];
            volume: (number | null)[];
          }>;
        };
      }>;
    };
  };

  const result = json.chart.result[0];
  if (!result) return [];

  const ts = result.timestamp;
  const q = result.indicators.quote[0];
  const rows: YfChartQuote[] = [];
  for (let i = 0; i < ts.length; i++) {
    rows.push({
      date: new Date(ts[i] * 1000).toISOString(),
      open: q.open[i],
      high: q.high[i],
      low: q.low[i],
      close: q.close[i],
      volume: q.volume[i],
    });
  }
  return rows;
}

function toCandle(q: YfChartQuote): Candle | null {
  if (q.open == null || q.close == null || q.high == null || q.low == null) return null;
  return {
    timestamp: q.date,
    open: q.open,
    high: q.high,
    low: q.low,
    close: q.close,
    volume: q.volume ?? 0,
  };
}

// ── Public API ───────────────────────────────────────────────────────────────

export async function fetchCandles(
  symbol: string,
  period = '5y',
  interval = '1d',
): Promise<Candle[]> {
  const ticker = resolveTicker(symbol);
  const fetchInterval = interval === '4h' ? '1h' : interval;
  const rows = await fetchYfChart(ticker, subtractPeriod(period), undefined, fetchInterval);

  let candles = rows.map(toCandle).filter((c): c is Candle => c != null);
  if (interval === '4h') candles = resampleTo4h(candles);
  return candles;
}

export async function fetchCandlesCount(
  symbol: string,
  count = 1000,
  interval = '1d',
): Promise<Candle[]> {
  const ticker = resolveTicker(symbol);
  const fetchInterval = interval === '4h' ? '1h' : interval;
  const rows = await fetchYfChart(ticker, subtractBars(count, interval), undefined, fetchInterval);

  let candles = rows.map(toCandle).filter((c): c is Candle => c != null);
  if (interval === '4h') candles = resampleTo4h(candles);
  return candles.slice(-count);
}

export async function fetchCandlesRange(
  symbol: string,
  start: string,
  end: string,
  interval = '1d',
): Promise<Candle[]> {
  const ticker = resolveTicker(symbol);
  const fetchInterval = interval === '4h' ? '1h' : interval;
  const rows = await fetchYfChart(ticker, start, end, fetchInterval);

  let candles = rows.map(toCandle).filter((c): c is Candle => c != null);
  if (interval === '4h') candles = resampleTo4h(candles);
  return candles;
}

export async function getLatestPrice(
  symbol: string,
): Promise<{
  price: number;
  change: number;
  changePct: number;
  dayHigh: number;
  dayLow: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
}> {
  const ticker = resolveTicker(symbol);
  const yf = new yahooFinance();
  const q = await yf.quote(ticker) as Record<string, unknown>;
  return {
    price: (q.regularMarketPrice as number) ?? 0,
    change: (q.regularMarketChange as number) ?? 0,
    changePct: (q.regularMarketChangePercent as number) ?? 0,
    dayHigh: (q.regularMarketDayHigh as number) ?? 0,
    dayLow: (q.regularMarketDayLow as number) ?? 0,
    fiftyTwoWeekHigh: (q.fiftyTwoWeekHigh as number) ?? 0,
    fiftyTwoWeekLow: (q.fiftyTwoWeekLow as number) ?? 0,
  };
}

export function resampleTo4h(candles: Candle[]): Candle[] {
  const buckets = new Map<number, Candle[]>();
  for (const c of candles) {
    const ts = Math.floor(new Date(c.timestamp).getTime() / 1000);
    const bucket = Math.floor(ts / (4 * 3600)) * (4 * 3600);
    let arr = buckets.get(bucket);
    if (!arr) {
      arr = [];
      buckets.set(bucket, arr);
    }
    arr.push(c);
  }

  const result: Candle[] = [];
  for (const [bucket, group] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
    result.push({
      timestamp: new Date(bucket * 1000).toISOString(),
      open: group[0].open,
      high: Math.max(...group.map((c) => c.high)),
      low: Math.min(...group.map((c) => c.low)),
      close: group[group.length - 1].close,
      volume: group.reduce((s, c) => s + c.volume, 0),
    });
  }
  return result;
}

function subtractBars(count: number, interval: string): string {
  const minutesByInterval: Record<string, number> = {
    '1m': 1, '2m': 2, '5m': 5, '15m': 15, '30m': 30,
    '60m': 60, '1h': 60, '4h': 240, '1d': 1440, '1wk': 10080,
  };
  const minutes = minutesByInterval[interval] ?? 1440;
  const spanMs = Math.max(count * minutes * 60_000 * 3, 5 * 86_400_000);
  return new Date(Date.now() - spanMs).toISOString().slice(0, 10);
}

function subtractPeriod(period: string): string {
  const now = new Date();
  const match = period.match(/^(\d+)(mo|[dywm])$/i);
  if (!match) return new Date(now.getTime() - 5 * 365.25 * 86400_000).toISOString().slice(0, 10);
  const [, n, unit] = match;
  const num = Number(n);
  switch (unit.toLowerCase()) {
    case 'd': now.setDate(now.getDate() - num); break;
    case 'w': now.setDate(now.getDate() - num * 7); break;
    case 'mo':
    case 'm': now.setMonth(now.getMonth() - num); break;
    case 'y': now.setFullYear(now.getFullYear() - num); break;
  }
  return now.toISOString().slice(0, 10);
}
