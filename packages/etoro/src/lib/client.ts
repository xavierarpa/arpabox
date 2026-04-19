/**
 * Async HTTP client for the eToro Public REST API.
 *
 * Uses native fetch (Node 18+). Includes auth headers, rate limiting, and retry with backoff.
 */

import { RateLimiter } from './rate-limiter.js';

const BASE_URL = 'https://public-api.etoro.com/api/v1';
const MAX_RETRIES = 3;
const BACKOFF_BASE = 1500; // ms

export class EtoroClient {
  private apiKey: string;
  private userKey: string;
  private readLimiter = new RateLimiter(60, 60);
  private writeLimiter = new RateLimiter(20, 60);

  constructor(apiKey: string, userKey: string) {
    this.apiKey = apiKey;
    this.userKey = userKey;
  }

  // -- helpers ----------------------------------------------------------

  private headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'x-request-id': crypto.randomUUID(),
      'x-api-key': this.apiKey,
      'x-user-key': this.userKey,
    };
  }

  private async request<T = unknown>(
    method: string, path: string,
    opts?: { params?: Record<string, string>; body?: unknown },
  ): Promise<T> {
    const limiter = method === 'GET' ? this.readLimiter : this.writeLimiter;
    let lastErr: Error | null = null;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      await limiter.acquire();
      let url = `${BASE_URL}${path}`;
      if (opts?.params) {
        const qs = new URLSearchParams(opts.params).toString();
        url += `?${qs}`;
      }

      try {
        const resp = await fetch(url, {
          method,
          headers: this.headers(),
          body: opts?.body != null ? JSON.stringify(opts.body) : undefined,
        });

        if (resp.status === 429) {
          await new Promise(r => setTimeout(r, BACKOFF_BASE * 2 ** attempt));
          continue;
        }
        if (resp.status >= 500) {
          await new Promise(r => setTimeout(r, BACKOFF_BASE * 2 ** attempt));
          continue;
        }
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}: ${await resp.text()}`);
        }
        const text = await resp.text();
        return text ? JSON.parse(text) as T : (null as T);
      } catch (err) {
        lastErr = err as Error;
        if ((err as Error).message.startsWith('HTTP ')) throw err;
        await new Promise(r => setTimeout(r, BACKOFF_BASE * 2 ** attempt));
      }
    }
    throw new Error(`Request failed after ${MAX_RETRIES} retries: ${lastErr?.message}`);
  }

  // -- Market Data ------------------------------------------------------

  async searchInstrument(symbol: string): Promise<Record<string, unknown>> {
    return this.request('GET', '/market-data/search', { params: { internalSymbolFull: symbol } });
  }

  async getInstruments(instrumentIds: number[]): Promise<Record<string, unknown>> {
    return this.request('GET', '/market-data/instruments', { params: { instrumentIds: instrumentIds.join(',') } });
  }

  async getRates(instrumentIds: number[]): Promise<Record<string, unknown>> {
    return this.request('GET', '/market-data/instruments/rates', { params: { instrumentIds: instrumentIds.join(',') } });
  }

  async getCandles(
    instrumentId: number,
    direction: 'asc' | 'desc' = 'desc',
    interval = 'OneHour',
    count = 600,
  ): Promise<Record<string, unknown>> {
    return this.request('GET', `/market-data/instruments/${instrumentId}/history/candles/${direction}/${interval}/${count}`);
  }

  async getInstrumentTypes(): Promise<Record<string, unknown>> {
    return this.request('GET', '/market-data/instrument-types');
  }

  async getExchanges(): Promise<Record<string, unknown>> {
    return this.request('GET', '/market-data/exchanges');
  }

  // -- Trading ----------------------------------------------------------

  private tradePrefix(env: string): string {
    return env === 'demo' ? '/trading/execution/demo' : '/trading/execution';
  }

  private infoPrefix(env: string): string {
    return env === 'demo' ? '/trading/info/demo' : '/trading/info/real';
  }

  async openOrderByAmount(
    env: string, instrumentId: number, amount: number, isBuy: boolean,
    leverage = 1, stopLossRate?: number, takeProfitRate?: number,
  ): Promise<Record<string, unknown>> {
    const body: Record<string, unknown> = { InstrumentId: instrumentId, Amount: amount, IsBuy: isBuy, Leverage: leverage };
    if (stopLossRate != null) body.StopLossRate = stopLossRate;
    if (takeProfitRate != null) body.TakeProfitRate = takeProfitRate;
    return this.request('POST', `${this.tradePrefix(env)}/market-open-orders/by-amount`, { body });
  }

  async openOrderByUnits(
    env: string, instrumentId: number, units: number, isBuy: boolean,
    leverage = 1, stopLossRate?: number, takeProfitRate?: number,
  ): Promise<Record<string, unknown>> {
    const body: Record<string, unknown> = { InstrumentId: instrumentId, Units: units, IsBuy: isBuy, Leverage: leverage };
    if (stopLossRate != null) body.StopLossRate = stopLossRate;
    if (takeProfitRate != null) body.TakeProfitRate = takeProfitRate;
    return this.request('POST', `${this.tradePrefix(env)}/market-open-orders/by-units`, { body });
  }

  async placeLimitOrder(
    env: string, instrumentId: number, rate: number, isBuy: boolean, amount: number,
    leverage = 1, stopLossRate?: number, takeProfitRate?: number,
  ): Promise<Record<string, unknown>> {
    const body: Record<string, unknown> = { InstrumentId: instrumentId, Rate: rate, Amount: amount, IsBuy: isBuy, Leverage: leverage };
    if (stopLossRate != null) body.StopLossRate = stopLossRate;
    if (takeProfitRate != null) body.TakeProfitRate = takeProfitRate;
    return this.request('POST', `${this.tradePrefix(env)}/limit-orders`, { body });
  }

  async closePosition(env: string, positionId: number, unitsToDeduct?: number): Promise<Record<string, unknown>> {
    return this.request('POST', `${this.tradePrefix(env)}/market-close-orders/positions/${positionId}`, {
      body: { UnitsToDeduct: unitsToDeduct },
    });
  }

  async cancelLimitOrder(env: string, orderId: number): Promise<unknown> {
    return this.request('DELETE', `${this.tradePrefix(env)}/limit-orders/${orderId}`);
  }

  async cancelOpenOrder(env: string, orderId: number): Promise<unknown> {
    return this.request('DELETE', `${this.tradePrefix(env)}/market-open-orders/${orderId}`);
  }

  async cancelCloseOrder(env: string, orderId: number): Promise<unknown> {
    return this.request('DELETE', `${this.tradePrefix(env)}/market-close-orders/${orderId}`);
  }

  // -- Info / Portfolio -------------------------------------------------

  async getPnl(env: string): Promise<Record<string, unknown>> {
    return this.request('GET', `${this.infoPrefix(env)}/pnl`);
  }

  async getPortfolio(env: string): Promise<Record<string, unknown>> {
    const path = env === 'demo' ? '/trading/info/demo/portfolio' : '/trading/info/portfolio';
    return this.request('GET', path);
  }

  async getOrderInfo(env: string, orderId: number): Promise<Record<string, unknown>> {
    return this.request('GET', `${this.infoPrefix(env)}/orders/${orderId}`);
  }

  async getTradeHistory(): Promise<Record<string, unknown>> {
    return this.request('GET', '/trading/info/trade/history');
  }

  // -- Agent Portfolios -------------------------------------------------

  async getAgentPortfolios(): Promise<Record<string, unknown>> {
    return this.request('GET', '/agent-portfolios');
  }

  async createAgentPortfolio(name: string, investmentAmount: number): Promise<Record<string, unknown>> {
    return this.request('POST', '/agent-portfolios', { body: { agentPortfolioName: name, investmentAmountInUsd: investmentAmount } });
  }

  async deleteAgentPortfolio(portfolioId: string): Promise<unknown> {
    return this.request('DELETE', `/agent-portfolios/${portfolioId}`);
  }

  // -- Watchlists -------------------------------------------------------

  async getWatchlists(): Promise<Record<string, unknown>> {
    return this.request('GET', '/watchlists');
  }

  async createWatchlist(name: string): Promise<Record<string, unknown>> {
    return this.request('POST', '/watchlists', { params: { name } });
  }

  async deleteWatchlist(watchlistId: string): Promise<unknown> {
    return this.request('DELETE', `/watchlists/${watchlistId}`);
  }

  async addWatchlistItems(watchlistId: string, instrumentIds: number[]): Promise<Record<string, unknown>> {
    return this.request('POST', `/watchlists/${watchlistId}/items`, { body: instrumentIds });
  }

  async removeWatchlistItems(watchlistId: string, instrumentIds: number[]): Promise<unknown> {
    return this.request('DELETE', `/watchlists/${watchlistId}/items`, { body: instrumentIds });
  }

  async getMarketRecommendations(count = 10): Promise<Record<string, unknown>> {
    return this.request('GET', `/market-recommendations/${count}`);
  }

  // -- Users Info -------------------------------------------------------

  async searchUsers(params: Record<string, string>): Promise<Record<string, unknown>> {
    return this.request('GET', '/user-info/people/search', { params });
  }

  async getUserGain(username: string): Promise<Record<string, unknown>> {
    return this.request('GET', `/user-info/people/${username}/gain`);
  }

  async getUserPortfolio(username: string): Promise<Record<string, unknown>> {
    return this.request('GET', `/user-info/people/${username}/portfolio/live`);
  }

  // -- Identity ---------------------------------------------------------

  async getMe(): Promise<Record<string, unknown>> {
    return this.request('GET', '/me');
  }

  // -- Cleanup ----------------------------------------------------------

  async close(): Promise<void> {
    // No persistent connections to close with fetch
  }
}
