/**
 * Per-session events.jsonl writer.
 *
 * Mirrors the schema used by Tester / Backtest runs so the existing
 * TradeViewer / Report pages can consume Operate logs without any change.
 *
 * Path: `logs/<platform>/<env>/operate/<accountId>/<sessionId>/events.jsonl`
 *
 * Each line is one event. Categories: `lifecycle`, `tick-rate`, `signal`,
 * `order`, `position`, `state`, `error`, `metric`. We keep a single file per
 * session — Tester rotates by date, but a session is short-lived enough
 * that one file is simpler and identical to a single-day Tester run.
 */

import { mkdirSync, existsSync, createWriteStream, type WriteStream } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getSettings } from '../config.js';

export interface LifecycleEvent {
  category: 'lifecycle';
  ts: string;
  phase: 'starting' | 'running' | 'paused' | 'resumed' | 'stopping' | 'stopped' | 'error';
  reason?: string;
}

export interface SignalEvent {
  category: 'signal';
  ts: string;
  instrument: string;
  signalType: string;
  direction: 'long' | 'short';
  entryPrice: number;
  slPrice: number;
  tpPrice?: number | null;
  lot: number;
}

export interface OrderEvent {
  category: 'order';
  ts: string;
  instrument: string;
  action: 'open' | 'modify' | 'close' | 'cancel' | 'flatten';
  brokerOrderId?: string;
  price?: number;
  lot?: number;
  details?: Record<string, unknown>;
}

export interface PositionEvent {
  category: 'position';
  ts: string;
  instrument: string;
  brokerOrderId: string;
  action: 'opened' | 'closed' | 'sl-modified' | 'tp-modified';
  entryPrice?: number;
  exitPrice?: number;
  pnl?: number;
}

export interface StateEvent {
  category: 'state';
  ts: string;
  status: string;
  realizedPnl: number;
  unrealizedPnl: number;
  openPositions: number;
  ordersSent: number;
  signalsTaken: number;
}

export interface ErrorEvent {
  category: 'error';
  ts: string;
  module: string;
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export type OperateEvent =
  | LifecycleEvent
  | SignalEvent
  | OrderEvent
  | PositionEvent
  | StateEvent
  | ErrorEvent;

export class EventsWriter {
  private readonly path: string;
  private stream: WriteStream | null = null;

  constructor(platform: string, environment: string, accountId: string, sessionId: string) {
    this.path = resolve(
      getSettings().workspaceRoot,
      'logs',
      platform,
      environment,
      'operate',
      accountId,
      sessionId,
      'events.jsonl',
    );
  }

  getPath(): string {
    return this.path;
  }

  write(event: OperateEvent): void {
    if (!this.stream) {
      const dir = dirname(this.path);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      this.stream = createWriteStream(this.path, { flags: 'a' });
      this.stream.on('error', (err) => {
        console.error(`[operate] events writer error (${this.path}):`, err);
      });
    }
    try {
      this.stream.write(JSON.stringify(event) + '\n');
    } catch (err) {
      console.error('[operate] events.jsonl write failed:', err);
    }
  }

  async close(): Promise<void> {
    if (!this.stream) return;
    await new Promise<void>((res) => {
      this.stream!.end(() => res());
    });
    this.stream = null;
  }
}
