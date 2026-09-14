/**
 * Live candle aggregator.
 *
 * Buckets a stream of ticks into closed candles at the requested timeframe.
 * The runner consumes only **closed** candles — that is what the Pine
 * runtime expects (it processes one bar at a time, never partial bars).
 *
 * A candle is emitted when a tick arrives in a later bucket. Shutdown
 * discards unfinished buckets. The runner uses these events as boundary
 * notifications and fetches authoritative broker candles for evaluation.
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
    /** Discard unfinished bars; shutdown must never fabricate a closed candle. */
    flush(): void;
    private emit;
}
