/* one-off — test strategies via Yahoo data path */
import { fetchCandles } from '@arpabox/tradingview';
import { makeRunPine } from '@arpabox/tradingview';

const candles = await fetchCandles('GOLD', '5y', '1d');
console.log('yahoo candles:', candles.length, 'first', candles[0], 'last', candles[candles.length - 1]);

const candleDicts = candles.map((c) => ({
  o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume, t: c.timestamp,
}));

for (const strat of ['ArpaBox_Strategy.js', 'ArpaBox_BoxEngine_Strategy.js']) {
  const runPine = makeRunPine(strat);
  const result = runPine(candleDicts);
  console.log(`${strat}: trades=${result.trades.length}`);
}
