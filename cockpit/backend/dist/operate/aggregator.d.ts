/**
 * Live candle aggregator.
 *
 * Buckets a stream of ticks into closed candles at the requested timeframe.
 * The runner consumes only **closed** candles — that is what the Pine
 * runtime expects (it processes one bar at a time, never partial bars).
 *
 * A candle is emitted when a tick arrives whose timestamp falls into a
 * later bucket than the currently-building one, *or* when `flush()` is
 * called by the runner during shutdown.
 */
import type { Candle, Tick, Timeframe } from './types.js';
export type CandleListener = (symbol: string, candle: Candle) => void;
export declare class LiveCandleAggregator {
    private readonly bucketMs;
    private readonly building;
    private readonly listeners;
    constructor(timeframe: Timeframe);
    onCandle(listener: CandleListener): () => void;
    ingest(symbol: string, tick: Tick): void;
    /** Force-close every in-flight bucket. Used at shutdown. */
    flush(): void;
    private emit;
}
