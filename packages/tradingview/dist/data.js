/**
 * Yahoo Finance data fetching — direct REST API for historical, yahoo-finance2 for quotes.
 */
import yahooFinance from 'yahoo-finance2';
import { resolveTicker, getPointValue, DEFAULT_WATCHLIST, } from '@arpabox/core';
export { resolveTicker, getPointValue, DEFAULT_WATCHLIST };
async function fetchYfChart(ticker, period1, period2, interval) {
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
    if (!res.ok)
        throw new Error(`Yahoo Finance ${res.status}: ${await res.text()}`);
    const json = await res.json();
    const result = json.chart.result[0];
    if (!result)
        return [];
    const ts = result.timestamp;
    const q = result.indicators.quote[0];
    const rows = [];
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
function toCandle(q) {
    if (q.open == null || q.close == null || q.high == null || q.low == null)
        return null;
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
export async function fetchCandles(symbol, period = '5y', interval = '1d') {
    const ticker = resolveTicker(symbol);
    const fetchInterval = interval === '4h' ? '1h' : interval;
    const rows = await fetchYfChart(ticker, subtractPeriod(period), undefined, fetchInterval);
    let candles = rows.map(toCandle).filter((c) => c != null);
    if (interval === '4h')
        candles = resampleTo4h(candles);
    return candles;
}
export async function fetchCandlesCount(symbol, count = 1000, interval = '1d') {
    const ticker = resolveTicker(symbol);
    const fetchInterval = interval === '4h' ? '1h' : interval;
    const rows = await fetchYfChart(ticker, subtractBars(count, interval), undefined, fetchInterval);
    let candles = rows.map(toCandle).filter((c) => c != null);
    if (interval === '4h')
        candles = resampleTo4h(candles);
    return candles.slice(-count);
}
export async function fetchCandlesRange(symbol, start, end, interval = '1d') {
    const ticker = resolveTicker(symbol);
    const fetchInterval = interval === '4h' ? '1h' : interval;
    const rows = await fetchYfChart(ticker, start, end, fetchInterval);
    let candles = rows.map(toCandle).filter((c) => c != null);
    if (interval === '4h')
        candles = resampleTo4h(candles);
    return candles;
}
export async function getLatestPrice(symbol) {
    const ticker = resolveTicker(symbol);
    const yf = new yahooFinance();
    const q = await yf.quote(ticker);
    return {
        price: q.regularMarketPrice ?? 0,
        change: q.regularMarketChange ?? 0,
        changePct: q.regularMarketChangePercent ?? 0,
        dayHigh: q.regularMarketDayHigh ?? 0,
        dayLow: q.regularMarketDayLow ?? 0,
        fiftyTwoWeekHigh: q.fiftyTwoWeekHigh ?? 0,
        fiftyTwoWeekLow: q.fiftyTwoWeekLow ?? 0,
    };
}
export function resampleTo4h(candles) {
    const buckets = new Map();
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
    const result = [];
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
function subtractBars(count, interval) {
    const minutesByInterval = {
        '1m': 1, '2m': 2, '5m': 5, '15m': 15, '30m': 30,
        '60m': 60, '1h': 60, '4h': 240, '1d': 1440, '1wk': 10080,
    };
    const minutes = minutesByInterval[interval] ?? 1440;
    const spanMs = Math.max(count * minutes * 60_000 * 3, 5 * 86_400_000);
    return new Date(Date.now() - spanMs).toISOString().slice(0, 10);
}
function subtractPeriod(period) {
    const now = new Date();
    const match = period.match(/^(\d+)(mo|[dywm])$/i);
    if (!match)
        return new Date(now.getTime() - 5 * 365.25 * 86400_000).toISOString().slice(0, 10);
    const [, n, unit] = match;
    const num = Number(n);
    switch (unit.toLowerCase()) {
        case 'd':
            now.setDate(now.getDate() - num);
            break;
        case 'w':
            now.setDate(now.getDate() - num * 7);
            break;
        case 'mo':
        case 'm':
            now.setMonth(now.getMonth() - num);
            break;
        case 'y':
            now.setFullYear(now.getFullYear() - num);
            break;
    }
    return now.toISOString().slice(0, 10);
}
//# sourceMappingURL=data.js.map