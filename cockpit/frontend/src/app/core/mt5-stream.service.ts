import { Injectable, signal, Signal, computed } from '@angular/core';

/** Single tick payload broadcast by the EA. Mirrors the JSON the bridge emits. */
export interface MT5Tick {
  symbol: string;
  bid: number;
  ask: number;
  last: number;
  volume: number;
  time: number;       // seconds
  time_msc: number;   // milliseconds
  receivedAt: number; // local Date.now() when the frontend received it
}

interface AccountStream {
  accountId: string;
  socket: WebSocket | null;
  desiredSubs: Set<string>;
  serverSubs: Set<string>;
  ticks: ReturnType<typeof signal<Map<string, MT5Tick>>>;
  status: ReturnType<typeof signal<'idle' | 'connecting' | 'open' | 'closed'>>;
  reconnectAttempt: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  refCount: number;
}

/**
 * Client for the per-account MT5 tick stream proxied at
 * `/api/mt5/accounts/:accountId/stream`. Multiple consumers can share a
 * single connection per account through the `acquire()`/`release()` ref-count.
 */
@Injectable({ providedIn: 'root' })
export class Mt5StreamService {
  private readonly streams = new Map<string, AccountStream>();

  /** Acquire (and open if needed) the stream for `accountId`. Pair with `release()`. */
  acquire(accountId: string): void {
    let s = this.streams.get(accountId);
    if (!s) {
      s = {
        accountId,
        socket: null,
        desiredSubs: new Set<string>(),
        serverSubs: new Set<string>(),
        ticks: signal(new Map<string, MT5Tick>()),
        status: signal<'idle' | 'connecting' | 'open' | 'closed'>('idle'),
        reconnectAttempt: 0,
        reconnectTimer: null,
        refCount: 0,
      };
      this.streams.set(accountId, s);
    }
    s.refCount++;
    if (s.status() === 'idle' || s.status() === 'closed') {
      this.connect(s);
    }
  }

  /** Release a previously acquired stream. Closes when the last consumer leaves. */
  release(accountId: string): void {
    const s = this.streams.get(accountId);
    if (!s) return;
    s.refCount = Math.max(0, s.refCount - 1);
    if (s.refCount === 0) {
      this.teardown(s);
      this.streams.delete(accountId);
    }
  }

  /** Live tick map (symbol → latest tick) signal for a given account. */
  ticks(accountId: string): Signal<Map<string, MT5Tick>> {
    const s = this.ensure(accountId);
    return s.ticks.asReadonly();
  }

  /** Connection status signal. */
  status(accountId: string): Signal<'idle' | 'connecting' | 'open' | 'closed'> {
    const s = this.ensure(accountId);
    return s.status.asReadonly();
  }

  /** Convenience: signal of the latest tick for a single symbol on this account. */
  tickFor(accountId: string, symbol: string): Signal<MT5Tick | undefined> {
    const map = this.ticks(accountId);
    return computed(() => map().get(symbol));
  }

  /** Set the desired subscription set for `accountId`. Diffs vs server state. */
  setSubscriptions(accountId: string, symbols: Iterable<string>): void {
    const s = this.streams.get(accountId);
    if (!s) return;
    const next = new Set<string>();
    for (const sym of symbols) if (sym) next.add(sym);
    s.desiredSubs = next;
    this.reconcileSubs(s);
  }

  // ── Internals ─────────────────────────────────────────────────────────────

  private ensure(accountId: string): AccountStream {
    let s = this.streams.get(accountId);
    if (!s) {
      // Create a parked stream so signals are stable even before acquire().
      this.acquire(accountId);
      // Compensate: we don't actually want to bump refCount here.
      const created = this.streams.get(accountId)!;
      created.refCount = 0;
      // Park in idle until a real consumer acquires.
      this.teardown(created);
      s = created;
    }
    return s;
  }

  private connect(s: AccountStream): void {
    s.status.set('connecting');
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/api/mt5/accounts/${encodeURIComponent(s.accountId)}/stream`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (_err) {
      this.scheduleReconnect(s);
      return;
    }
    s.socket = ws;

    ws.addEventListener('open', () => {
      s.reconnectAttempt = 0;
      s.status.set('open');
      // Reset server view; the EA does not persist subs across reconnects.
      s.serverSubs = new Set<string>();
      this.reconcileSubs(s);
    });

    ws.addEventListener('message', (ev) => {
      if (typeof ev.data !== 'string') return;
      let msg: any;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'tick' && typeof msg.symbol === 'string') {
        const tick: MT5Tick = {
          symbol: msg.symbol,
          bid: Number(msg.bid),
          ask: Number(msg.ask),
          last: Number(msg.last),
          volume: Number(msg.volume),
          time: Number(msg.time),
          time_msc: Number(msg.time_msc),
          receivedAt: Date.now(),
        };
        const next = new Map(s.ticks());
        next.set(tick.symbol, tick);
        s.ticks.set(next);
      }
      // hello / ack / pong are informational and currently ignored.
    });

    ws.addEventListener('close', () => {
      s.socket = null;
      s.status.set('closed');
      if (s.refCount > 0) this.scheduleReconnect(s);
    });

    ws.addEventListener('error', () => {
      // 'close' will fire next; let it handle reconnection.
    });
  }

  private scheduleReconnect(s: AccountStream): void {
    if (s.reconnectTimer) return;
    const attempt = ++s.reconnectAttempt;
    const delay = Math.min(30_000, 1_000 * Math.pow(2, Math.min(5, attempt - 1)));
    s.reconnectTimer = setTimeout(() => {
      s.reconnectTimer = null;
      if (s.refCount > 0) this.connect(s);
    }, delay);
  }

  private reconcileSubs(s: AccountStream): void {
    const ws = s.socket;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    const toAdd: string[] = [];
    const toRemove: string[] = [];
    for (const sym of s.desiredSubs) if (!s.serverSubs.has(sym)) toAdd.push(sym);
    for (const sym of s.serverSubs) if (!s.desiredSubs.has(sym)) toRemove.push(sym);

    if (toAdd.length) {
      ws.send(JSON.stringify({ action: 'subscribe', symbols: toAdd }));
      for (const sym of toAdd) s.serverSubs.add(sym);
    }
    if (toRemove.length) {
      ws.send(JSON.stringify({ action: 'unsubscribe', symbols: toRemove }));
      for (const sym of toRemove) s.serverSubs.delete(sym);
      // Drop stale ticks for removed symbols.
      const next = new Map(s.ticks());
      let mutated = false;
      for (const sym of toRemove) {
        if (next.delete(sym)) mutated = true;
      }
      if (mutated) s.ticks.set(next);
    }
  }

  private teardown(s: AccountStream): void {
    if (s.reconnectTimer) {
      clearTimeout(s.reconnectTimer);
      s.reconnectTimer = null;
    }
    if (s.socket) {
      try { s.socket.close(1000, 'client release'); } catch { /* ignore */ }
      s.socket = null;
    }
    s.serverSubs.clear();
    s.status.set('idle');
  }
}
