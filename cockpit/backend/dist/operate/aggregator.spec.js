import { describe, expect, it, vi } from 'vitest';
import { LiveCandleAggregator } from './aggregator.js';
describe('LiveCandleAggregator', () => {
    it('rejects invalid timeframes', () => {
        expect(() => new LiveCandleAggregator('invalid')).toThrow('Unsupported timeframe');
    });
    it('ignores invalid, duplicate and out-of-order ticks without rewinding candles', () => {
        const aggregator = new LiveCandleAggregator('M1');
        const closed = vi.fn();
        aggregator.onCandle(closed);
        aggregator.ingest('X', { time: 60_001, price: 100, volume: 1 });
        aggregator.ingest('X', { time: 60_001, price: 200, volume: 1 });
        aggregator.ingest('X', { time: 59_000, price: 300, volume: 1 });
        aggregator.ingest('X', { time: 70_000, price: NaN });
        aggregator.ingest('X', { time: 75_000, price: 101, volume: -1 });
        aggregator.ingest('X', { time: 80_000, price: 102, volume: 2 });
        aggregator.ingest('X', { time: 120_000, price: 103 });
        expect(closed).toHaveBeenCalledExactlyOnceWith('X', {
            time: 60_000, open: 100, high: 102, low: 100, close: 102, volume: 3,
        });
    });
    it('discards partial bars at shutdown and never fills time gaps with fabricated candles', () => {
        const aggregator = new LiveCandleAggregator('M1');
        const closed = vi.fn();
        aggregator.onCandle(closed);
        aggregator.ingest('X', { time: 60_001, price: 100 });
        aggregator.ingest('X', { time: 360_001, price: 101 });
        aggregator.flush();
        expect(closed).toHaveBeenCalledTimes(1);
    });
});
