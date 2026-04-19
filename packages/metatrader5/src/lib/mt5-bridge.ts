/**
 * MT5 Bridge client — calls the Python micro-service via HTTP.
 *
 * The Python service wraps the MetaTrader5 SDK (COM/RPC to local terminal)
 * and exposes REST endpoints. Default: http://localhost:8510
 */

import type { Candle } from '@arpabox/core';

export interface MT5TradeRequest {
  action: string;
  symbol: string;
  volume: number;
  type: string;
  price?: number;
  sl?: number;
  tp?: number;
  magic?: number;
  comment?: string;
  deviation?: number;
}

export interface MT5OrderResult {
  retcode: number;
  deal: number;
  order: number;
  volume: number;
  price: number;
  comment: string;
}

export interface MT5Position {
  ticket: number;
  symbol: string;
  type: number;
  volume: number;
  priceOpen: number;
  sl: number;
  tp: number;
  priceCurrent: number;
  profit: number;
  magic: number;
  comment: string;
}

export interface MT5AccountInfo {
  login: number;
  balance: number;
  equity: number;
  margin: number;
  marginFree: number;
  currency: string;
  server: string;
}

export interface MT5Tick {
  bid: number;
  ask: number;
  last: number;
  time: number;
}

const MAGIC_NUMBER = 202604;

export class MT5BridgeClient {
  private baseUrl: string;

  constructor(baseUrl = 'http://localhost:8510') {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private async call<T>(method: string, body?: Record<string, unknown>): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api/${method}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`MT5 bridge ${method} ${res.status}: ${text}`);
    }
    return res.json() as Promise<T>;
  }

  async initialize(): Promise<void> {
    await this.call('initialize');
  }

  async login(account: number, password: string, server: string): Promise<void> {
    await this.call('login', { account, password, server });
  }

  async close(): Promise<void> {
    await this.call('close');
  }

  async getCandles(symbol: string, timeframe: string, count: number): Promise<Candle[]> {
    return this.call<Candle[]>('candles', { symbol, timeframe, count });
  }

  async getSymbolInfo(symbol: string): Promise<Record<string, unknown>> {
    return this.call('symbol-info', { symbol });
  }

  async getTick(symbol: string): Promise<MT5Tick> {
    return this.call<MT5Tick>('tick', { symbol });
  }

  async orderSend(request: MT5TradeRequest): Promise<MT5OrderResult> {
    return this.call<MT5OrderResult>('order-send', {
      ...request,
      magic: request.magic ?? MAGIC_NUMBER,
    });
  }

  async positionsGet(symbol?: string): Promise<MT5Position[]> {
    return this.call<MT5Position[]>('positions', symbol ? { symbol } : undefined);
  }

  async ordersGet(symbol?: string): Promise<Record<string, unknown>[]> {
    return this.call('orders', symbol ? { symbol } : undefined);
  }

  async closePosition(ticket: number, symbol: string, type: number, volume: number): Promise<MT5OrderResult> {
    const closeType = type === 0 ? 'ORDER_TYPE_SELL' : 'ORDER_TYPE_BUY';
    return this.orderSend({
      action: 'TRADE_ACTION_DEAL',
      symbol,
      volume,
      type: closeType,
      comment: `close #${ticket}`,
    });
  }

  async modifySl(ticket: number, symbol: string, sl: number): Promise<MT5OrderResult> {
    return this.call<MT5OrderResult>('order-send', {
      action: 'TRADE_ACTION_SLTP',
      symbol,
      sl,
      position: ticket,
      magic: MAGIC_NUMBER,
    });
  }

  async cancelOrder(ticket: number): Promise<MT5OrderResult> {
    return this.call<MT5OrderResult>('order-send', {
      action: 'TRADE_ACTION_REMOVE',
      order: ticket,
      magic: MAGIC_NUMBER,
    });
  }

  async getAccountInfo(): Promise<MT5AccountInfo> {
    return this.call<MT5AccountInfo>('account-info');
  }
}
