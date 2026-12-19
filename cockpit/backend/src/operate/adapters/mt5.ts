/**
 * MT5 adapter for the Operate engine.
 *
 * - `Mt5QuoteSource` polls `/api/tick?symbol=...` at 1 Hz on the EA bridge.
 *   We deliberately use polling instead of the EA's WebSocket /ws because
 *   the cockpit only connects to the bridge over loopback HTTP today and a
 *   1 s cadence is enough for any timeframe ≥ M1, which is what Operate
 *   strategies use.
 * - `Mt5OrderRouter` sends real orders through `/api/open-position` and
 *   `/api/close-position`. It tags every order with the session's MAGIC
 *   number so flatten / metrics can scope to this session only.
 */

import { bridgeCall, bridgePost } from '../../mt5/index.js';
import { getTerminalManager } from '../../mt5/manager-singleton.js';
import type {
  AccountInfoResponse,
  PositionResponse,
  TerminalInstance,
} from '../../mt5/types.js';
import type {
  BrokerCapabilities,
  BrokerPosition,
  ClosePositionRequest,
  OrderRequest,
  OrderResult,
  OrderRouter,
  QuoteSource,
  SizingContext,
  Tick,
  TickListener,
} from '../types.js';

const POLL_INTERVAL_MS = 1_000;
const TICK_HEALTH_TIMEOUT_MS = 30_000;

interface Mt5TickResponse {
  symbol: string;
  bid: number;
  ask: number;
  last: number;
  volume: number;
  /** Seconds since epoch. */
  time: number;
  /** Milliseconds since epoch (preferred when present). */
  time_msc?: number;
}

interface OpenPositionRequest {
  orderType: 'buy' | 'sell' | 'buy_limit' | 'sell_limit';
  symbol: string;
  volume: number;
  price?: number;
  sl: number;
  tp?: number;
  deviation?: number;
  comment?: string;
  magic?: number;
}

interface OpenPositionResponse {
  ok: boolean;
  failed?: boolean;
  code?: string;
  retcode?: number;
  order?: number;
  deal?: number;
  volume?: number;
  price?: number;
  comment?: string;
}

interface HistoryDealResponse {
  ticket: number;
  symbol: string;
  type: 'buy' | 'sell' | 'other';
  entry: 'in' | 'out' | 'inout' | 'other';
  volume: number;
  price: number;
  profit: number;
  swap: number;
  commission: number;
  magic: number;
  comment: string;
  /** Seconds since epoch. */
  time: number;
}

interface SymbolInfoResponse {
  symbol: string;
  digits: number;
  point: number;
  bid: number;
  ask: number;
  volume_min: number;
  volume_max: number;
  volume_step: number;
  trade_tick_size: number;
  trade_tick_value: number;
  currency_base: string;
  currency_profit: string;
}

function getInstance(accountId: string): TerminalInstance {
  const tm = getTerminalManager();
  const inst = tm.getAllInstances().find((i) => i.account.id === accountId);
  if (!inst) {
    throw new Error(`MT5 terminal not connected for account ${accountId}`);
  }
  if (inst.status !== 'running') {
    throw new Error(`MT5 terminal for ${accountId} is in status ${inst.status}`);
  }
  return inst;
}

export class Mt5QuoteSource implements QuoteSource {
  private readonly accountId: string;
  private readonly listeners = new Set<TickListener>();
  private symbols: string[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastTickAt = 0;

  constructor(accountId: string) {
    this.accountId = accountId;
  }

  async start(symbols: string[]): Promise<void> {
    this.symbols = [...new Set(symbols)];
    if (this.timer) return;
    // Probe once synchronously so SL pre-flight / capability check sees data.
    await this.pollOnce().catch(() => undefined);
    this.timer = setInterval(() => {
      this.pollOnce().catch((err) => {
        // Bridge errors are surfaced to capability heartbeat, not crashing.
        console.warn(`[mt5-quote] poll failed for ${this.accountId}:`, (err as Error).message);
      });
    }, POLL_INTERVAL_MS);
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.listeners.clear();
  }

  onTick(listener: TickListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  isHealthy(): boolean {
    return Date.now() - this.lastTickAt < TICK_HEALTH_TIMEOUT_MS;
  }

  /** Wall-clock ms of the most recent tick this source observed. 0 if none. */
  getLastTickAt(): number {
    return this.lastTickAt;
  }

  private async pollOnce(): Promise<void> {
    const inst = getInstance(this.accountId);
    for (const symbol of this.symbols) {
      const path = `/api/tick?symbol=${encodeURIComponent(symbol)}`;
      let res: Mt5TickResponse;
      try {
        res = await bridgeCall<Mt5TickResponse>(inst, path);
      } catch (err) {
        // Per-symbol failure does not abort the loop; the next tick may recover.
        console.warn(`[mt5-quote] ${symbol} tick failed:`, (err as Error).message);
        continue;
      }
      const ms = res.time_msc && res.time_msc > 0 ? res.time_msc : (res.time ?? 0) * 1000;
      const bid = res.bid;
      const ask = res.ask;
      const price =
        bid && ask && bid > 0 && ask > 0 ? (bid + ask) / 2 : res.last || bid || ask || 0;
      if (!price || !ms) continue;
      const tick: Tick = {
        price,
        bid,
        ask,
        time: ms,
        volume: res.volume,
      };
      this.lastTickAt = Date.now();
      for (const l of this.listeners) {
        try {
          l(symbol, tick);
        } catch (err) {
          console.error('[mt5-quote] tick listener threw:', err);
        }
      }
    }
  }
}

export class Mt5OrderRouter implements OrderRouter {
  private readonly accountId: string;
  private readonly magic: number;
  private readonly slippagePoints: number;

  constructor(accountId: string, magic: number, slippagePoints = 20) {
    this.accountId = accountId;
    this.magic = magic;
    this.slippagePoints = slippagePoints;
  }

  async getCapabilities(): Promise<BrokerCapabilities> {
    let inst: TerminalInstance;
    try {
      inst = getInstance(this.accountId);
    } catch (err) {
      return { tradeAllowed: false, bridgeReady: false, reason: (err as Error).message };
    }
    try {
      const info = await bridgeCall<AccountInfoResponse>(inst, '/api/account-info');
      return {
        tradeAllowed: info.trade_allowed === true,
        bridgeReady: true,
        reason: info.trade_allowed ? undefined : 'Account is read-only (investor password)',
      };
    } catch (err) {
      return { tradeAllowed: false, bridgeReady: false, reason: (err as Error).message };
    }
  }

  async getPositions(): Promise<BrokerPosition[]> {
    const inst = getInstance(this.accountId);
    const list = await bridgeCall<PositionResponse[]>(inst, '/api/positions');
    return list
      .filter((p) => p.magic === this.magic)
      .map((p) => ({
        brokerOrderId: String(p.ticket),
        symbol: p.symbol,
        direction: p.type === 'buy' ? 1 : -1,
        volume: p.volume,
        openPrice: p.open_price,
        currentPrice: p.current_price,
        stopLoss: p.sl,
        takeProfit: p.tp || null,
        unrealizedPnl: p.profit,
        comment: p.comment,
      }));
  }

  async openOrder(request: OrderRequest): Promise<OrderResult> {
    const inst = getInstance(this.accountId);
    const orderType: OpenPositionRequest['orderType'] =
      request.limitPrice == null
        ? request.direction === 1
          ? 'buy'
          : 'sell'
        : request.direction === 1
          ? 'buy_limit'
          : 'sell_limit';
    const body: OpenPositionRequest = {
      orderType,
      symbol: request.symbol,
      volume: request.volume,
      price: request.limitPrice ?? undefined,
      sl: request.stopLoss,
      tp: request.takeProfit ?? undefined,
      deviation: this.slippagePoints,
      comment: request.comment ?? `arpabox:${request.clientId}`.slice(0, 31),
      magic: this.magic,
    };
    const res = await bridgePost<OpenPositionResponse>(inst, '/api/open-position', body);
    if (!res.ok || res.failed) {
      throw new Error(`MT5 open-position rejected: ${res.code ?? `retcode=${res.retcode}`}`);
    }
    return {
      brokerOrderId: String(res.order ?? res.deal ?? ''),
      fillPrice: res.price ?? null,
      raw: res as unknown as Record<string, unknown>,
    };
  }

  async modifyStop(brokerOrderId: string, _symbol: string, newStop: number): Promise<void> {
    const inst = getInstance(this.accountId);
    // The bridge exposes /api/modify-position; if your build does not, this
    // will surface as a clean error rather than silently noop.
    await bridgePost(inst, '/api/modify-position', {
      ticket: Number(brokerOrderId),
      sl: newStop,
    });
  }

  async closePosition(request: ClosePositionRequest): Promise<OrderResult> {
    const inst = getInstance(this.accountId);
    const res = await bridgePost<OpenPositionResponse>(inst, '/api/close-position', {
      ticket: Number(request.brokerOrderId),
    });
    if (!res.ok || res.failed) {
      throw new Error(`MT5 close-position rejected: ${res.code ?? `retcode=${res.retcode}`}`);
    }
    return {
      brokerOrderId: request.brokerOrderId,
      fillPrice: res.price ?? null,
      raw: res as unknown as Record<string, unknown>,
    };
  }

  async flatten(): Promise<{ closed: number; failed: number }> {
    const positions = await this.getPositions();
    let closed = 0;
    let failed = 0;
    for (const p of positions) {
      try {
        await this.closePosition({
          brokerOrderId: p.brokerOrderId,
          symbol: p.symbol,
          direction: p.direction,
          volume: p.volume,
        });
        closed++;
      } catch (err) {
        failed++;
        console.error(`[mt5-router] failed to close ${p.brokerOrderId}:`, (err as Error).message);
      }
    }
    return { closed, failed };
  }

  async getRealizedPnlToday(): Promise<number> {
    const inst = getInstance(this.accountId);
    // Server time is the broker's clock; using local midnight as a
    // best-effort approximation. The bridge accepts Unix seconds.
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const fromSec = Math.floor(midnight.getTime() / 1000);
    const path = `/api/history/deals?from=${fromSec}`;
    let deals: HistoryDealResponse[];
    try {
      deals = await bridgeCall<HistoryDealResponse[]>(inst, path);
    } catch (err) {
      console.warn('[mt5-router] history/deals failed:', (err as Error).message);
      return 0;
    }
    let pnl = 0;
    for (const d of deals) {
      if (d.magic !== this.magic) continue;
      if (d.entry !== 'out' && d.entry !== 'inout') continue;
      pnl += (d.profit ?? 0) + (d.swap ?? 0) + (d.commission ?? 0);
    }
    return pnl;
  }

  async getSizingContext(symbol: string): Promise<SizingContext | null> {
    const inst = getInstance(this.accountId);
    let info: SymbolInfoResponse;
    let acct: AccountInfoResponse;
    try {
      [info, acct] = await Promise.all([
        bridgeCall<SymbolInfoResponse>(
          inst,
          `/api/symbol-info?symbol=${encodeURIComponent(symbol)}`,
        ),
        bridgeCall<AccountInfoResponse>(inst, '/api/account-info'),
      ]);
    } catch (err) {
      console.warn('[mt5-router] getSizingContext failed:', (err as Error).message);
      return null;
    }
    const tickSize = info.trade_tick_size > 0 ? info.trade_tick_size : info.point;
    const tickValue = info.trade_tick_value;
    if (!tickSize || !tickValue) return null;
    const profitCurrency = info.currency_profit ?? '';
    const accountCurrency = acct.currency ?? '';
    const fxRateProfitToAccount = await this.resolveFxRate(
      inst,
      profitCurrency,
      accountCurrency,
    );
    return {
      equity: acct.equity ?? 0,
      accountCurrency,
      symbol,
      tickSize,
      tickValue,
      volumeMin: info.volume_min || 0.01,
      volumeMax: info.volume_max || 100,
      volumeStep: info.volume_step || 0.01,
      profitCurrency,
      fxRateProfitToAccount,
    };
  }

  /**
   * Resolve the spot rate that converts `from` currency into `to`. Tries
   * the direct pair `${from}${to}` first, then the inverted pair
   * `${to}${from}` (returning 1 / bid). Returns `null` when neither pair
   * is exposed by the broker — callers must then fall back to the
   * broker minimum lot rather than guessing.
   */
  private async resolveFxRate(
    inst: TerminalInstance,
    from: string,
    to: string,
  ): Promise<number | null> {
    if (!from || !to || from === to) return 1;
    const tryPair = async (pair: string): Promise<number | null> => {
      try {
        const r = await bridgeCall<SymbolInfoResponse>(
          inst,
          `/api/symbol-info?symbol=${encodeURIComponent(pair)}`,
        );
        const mid = r.bid && r.ask ? (r.bid + r.ask) / 2 : r.bid || r.ask;
        return mid && mid > 0 ? mid : null;
      } catch {
        return null;
      }
    };
    const direct = await tryPair(`${from}${to}`);
    if (direct != null) return direct;
    const inverse = await tryPair(`${to}${from}`);
    if (inverse != null && inverse > 0) return 1 / inverse;
    console.warn(`[mt5-router] FX pair not found for ${from}->${to}`);
    return null;
  }
}
