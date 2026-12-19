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
import { TIMEFRAME_MS } from './types.js';
export class LiveCandleAggregator {
    bucketMs;
    building = new Map();
    listeners = new Set();
    constructor(timeframe) {
        this.bucketMs = TIMEFRAME_MS[timeframe];
    }
    onCandle(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    ingest(symbol, tick) {
        const bucket = Math.floor(tick.time / this.bucketMs) * this.bucketMs;
        const current = this.building.get(symbol);
        if (!current) {
            this.building.set(symbol, {
                bucketStart: bucket,
                open: tick.price,
                high: tick.price,
                low: tick.price,
                close: tick.price,
                volume: tick.volume ?? 0,
            });
            return;
        }
        if (bucket === current.bucketStart) {
            current.high = Math.max(current.high, tick.price);
            current.low = Math.min(current.low, tick.price);
            current.close = tick.price;
            current.volume += tick.volume ?? 0;
            return;
        }
        // Tick belongs to a later bucket → emit the previous one as closed.
        this.emit(symbol, current);
        this.building.set(symbol, {
            bucketStart: bucket,
            open: tick.price,
            high: tick.price,
            low: tick.price,
            close: tick.price,
            volume: tick.volume ?? 0,
        });
    }
    /** Force-close every in-flight bucket. Used at shutdown. */
    flush() {
        for (const [symbol, b] of this.building) {
            this.emit(symbol, b);
        }
        this.building.clear();
    }
    emit(symbol, b) {
        const candle = {
            time: b.bucketStart,
            open: b.open,
            high: b.high,
            low: b.low,
            close: b.close,
            volume: b.volume,
        };
        for (const l of this.listeners) {
            try {
                l(symbol, candle);
            }
            catch (err) {
                console.error('[aggregator] candle listener threw:', err);
            }
        }
    }
}
