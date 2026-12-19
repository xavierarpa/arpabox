/* one-off debug script — delete after diagnosing the Bot Tester issue. */
import { EtoroClient } from '../../packages/etoro/src/lib/client.ts';
import { loadConfig } from '../../packages/etoro/src/config.ts';
import { makeRunPine } from '@arpabox/tradingview';

const cfg = loadConfig();
const userKey = cfg.keys.userKeyDemo || cfg.keys.userKeyReal;
const client = new EtoroClient(cfg.keys.apiKey, userKey);

const data = await client.getCandles(1001, 'desc', 'OneMinute', 5000);
const outer = data.candles ?? [];
const raw = outer.length && 'candles' in outer[0] ? outer[0].candles : outer;
const ordered = [...raw].reverse();
const candleDicts = ordered.map((r) => ({
  o: Number(r.open), h: Number(r.high), l: Number(r.low), c: Number(r.close),
  v: Number(r.volume ?? 0), t: String(r.fromDate ?? r.timestamp ?? ''),
}));
console.log('first candle dict:', candleDicts[0]);
console.log('last  candle dict:', candleDicts[candleDicts.length - 1]);

const runPine = makeRunPine('ArpaBox_Strategy.js');
const result = runPine(candleDicts);
console.log('trades:', result.trades.length);
console.log('first trade:', result.trades[0]);
console.log('equity[0..3]:', result.equityCurve.slice(0, 3));
console.log('equity[end-3..end]:', result.equityCurve.slice(-3));
console.log('strategyState keys:', Object.keys(result.strategyState ?? {}));
console.log('pendingEntries:', result.pendingEntries);
