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
import { TIMEFRAME_MS } from './types.js';

export type CandleListener = (symbol: string, candle: Candle) => void;

interface Building {
  bucketStart: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  lastTickTime: number;
}

export class LiveCandleAggregator {
  private readonly bucketMs: number;
  private readonly building = new Map<string, Building>();
  private readonly listeners = new Set<CandleListener>();

  constructor(timeframe: Timeframe) {
    this.bucketMs = TIMEFRAME_MS[timeframe];
    if (!this.bucketMs) throw new Error(`Unsupported timeframe: ${timeframe}`);
  }

  onCandle(listener: CandleListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  ingest(symbol: string, tick: Tick): void {
    if (!Number.isFinite(tick.time) || tick.time <= 0 ||
        !Number.isFinite(tick.price) || tick.price <= 0 ||
        (tick.volume != null && (!Number.isFinite(tick.volume) || tick.volume < 0))) return;
    const bucket = Math.floor(tick.time / this.bucketMs) * this.bucketMs;
    const current = this.building.get(symbol);
    if (current && tick.time <= current.lastTickTime) return;

    if (!current) {
      this.building.set(symbol, {
        bucketStart: bucket,
        open: tick.price,
        high: tick.price,
        low: tick.price,
        close: tick.price,
        volume: tick.volume ?? 0,
        lastTickTime: tick.time,
      });
      return;
    }

    if (bucket === current.bucketStart) {
      current.high = Math.max(current.high, tick.price);
      current.low = Math.min(current.low, tick.price);
      current.close = tick.price;
      current.volume += tick.volume ?? 0;
      current.lastTickTime = tick.time;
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
      lastTickTime: tick.time,
    });
  }

  /** Discard unfinished bars; shutdown must never fabricate a closed candle. */
  flush(): void {
    this.building.clear();
  }

  private emit(symbol: string, b: Building): void {
    const candle: Candle = {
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
      } catch (err) {
        console.error('[aggregator] candle listener threw:', err);
      }
    }
  }
}
