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
    apiKey;
    userKey;
    readLimiter = new RateLimiter(60, 60);
    writeLimiter = new RateLimiter(20, 60);
    constructor(apiKey, userKey) {
        this.apiKey = apiKey;
        this.userKey = userKey;
    }
    // -- helpers ----------------------------------------------------------
    headers() {
        return {
            'Content-Type': 'application/json',
            'x-request-id': crypto.randomUUID(),
            'x-api-key': this.apiKey,
            'x-user-key': this.userKey,
        };
    }
    async request(method, path, opts) {
        const limiter = method === 'GET' ? this.readLimiter : this.writeLimiter;
        let lastErr = null;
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
                return text ? JSON.parse(text) : null;
            }
            catch (err) {
                lastErr = err;
                if (err.message.startsWith('HTTP '))
                    throw err;
                await new Promise(r => setTimeout(r, BACKOFF_BASE * 2 ** attempt));
            }
        }
        throw new Error(`Request failed after ${MAX_RETRIES} retries: ${lastErr?.message}`);
    }
    // -- Market Data ------------------------------------------------------
    async searchInstrument(symbol) {
        return this.request('GET', '/market-data/search', { params: { internalSymbolFull: symbol } });
    }
    async getInstruments(instrumentIds) {
        return this.request('GET', '/market-data/instruments', { params: { instrumentIds: instrumentIds.join(',') } });
    }
    async getRates(instrumentIds) {
        return this.request('GET', '/market-data/instruments/rates', { params: { instrumentIds: instrumentIds.join(',') } });
    }
    async getCandles(instrumentId, direction = 'desc', interval = 'OneHour', count = 600) {
        return this.request('GET', `/market-data/instruments/${instrumentId}/history/candles/${direction}/${interval}/${count}`);
    }
    async getInstrumentTypes() {
        return this.request('GET', '/market-data/instrument-types');
    }
    async getExchanges() {
        return this.request('GET', '/market-data/exchanges');
    }
    // -- Trading ----------------------------------------------------------
    tradePrefix(env) {
        return env === 'demo' ? '/trading/execution/demo' : '/trading/execution';
    }
    infoPrefix(env) {
        return env === 'demo' ? '/trading/info/demo' : '/trading/info/real';
    }
    async openOrderByAmount(env, instrumentId, amount, isBuy, leverage = 1, stopLossRate, takeProfitRate) {
        const body = { InstrumentId: instrumentId, Amount: amount, IsBuy: isBuy, Leverage: leverage };
        if (stopLossRate != null)
            body.StopLossRate = stopLossRate;
        if (takeProfitRate != null)
            body.TakeProfitRate = takeProfitRate;
        return this.request('POST', `${this.tradePrefix(env)}/market-open-orders/by-amount`, { body });
    }
    async openOrderByUnits(env, instrumentId, units, isBuy, leverage = 1, stopLossRate, takeProfitRate) {
        const body = { InstrumentId: instrumentId, Units: units, IsBuy: isBuy, Leverage: leverage };
        if (stopLossRate != null)
            body.StopLossRate = stopLossRate;
        if (takeProfitRate != null)
            body.TakeProfitRate = takeProfitRate;
        return this.request('POST', `${this.tradePrefix(env)}/market-open-orders/by-units`, { body });
    }
    async placeLimitOrder(env, instrumentId, rate, isBuy, amount, leverage = 1, stopLossRate, takeProfitRate) {
        const body = { InstrumentId: instrumentId, Rate: rate, Amount: amount, IsBuy: isBuy, Leverage: leverage };
        if (stopLossRate != null)
            body.StopLossRate = stopLossRate;
        if (takeProfitRate != null)
            body.TakeProfitRate = takeProfitRate;
        return this.request('POST', `${this.tradePrefix(env)}/limit-orders`, { body });
    }
    async closePosition(env, positionId, unitsToDeduct) {
        return this.request('POST', `${this.tradePrefix(env)}/market-close-orders/positions/${positionId}`, {
            body: { UnitsToDeduct: unitsToDeduct },
        });
    }
    async cancelLimitOrder(env, orderId) {
        return this.request('DELETE', `${this.tradePrefix(env)}/limit-orders/${orderId}`);
    }
    async cancelOpenOrder(env, orderId) {
        return this.request('DELETE', `${this.tradePrefix(env)}/market-open-orders/${orderId}`);
    }
    async cancelCloseOrder(env, orderId) {
        return this.request('DELETE', `${this.tradePrefix(env)}/market-close-orders/${orderId}`);
    }
    // -- Info / Portfolio -------------------------------------------------
    async getPnl(env) {
        return this.request('GET', `${this.infoPrefix(env)}/pnl`);
    }
    async getPortfolio(env) {
        const path = env === 'demo' ? '/trading/info/demo/portfolio' : '/trading/info/portfolio';
        return this.request('GET', path);
    }
    async getOrderInfo(env, orderId) {
        return this.request('GET', `${this.infoPrefix(env)}/orders/${orderId}`);
    }
    async getTradeHistory() {
        return this.request('GET', '/trading/info/trade/history');
    }
    // -- Agent Portfolios -------------------------------------------------
    async getAgentPortfolios() {
        return this.request('GET', '/agent-portfolios');
    }
    async createAgentPortfolio(name, investmentAmount) {
        return this.request('POST', '/agent-portfolios', { body: { agentPortfolioName: name, investmentAmountInUsd: investmentAmount } });
    }
    async deleteAgentPortfolio(portfolioId) {
        return this.request('DELETE', `/agent-portfolios/${portfolioId}`);
    }
    // -- Watchlists -------------------------------------------------------
    async getWatchlists() {
        return this.request('GET', '/watchlists');
    }
    async createWatchlist(name) {
        return this.request('POST', '/watchlists', { params: { name } });
    }
    async deleteWatchlist(watchlistId) {
        return this.request('DELETE', `/watchlists/${watchlistId}`);
    }
    async addWatchlistItems(watchlistId, instrumentIds) {
        return this.request('POST', `/watchlists/${watchlistId}/items`, { body: instrumentIds });
    }
    async removeWatchlistItems(watchlistId, instrumentIds) {
        return this.request('DELETE', `/watchlists/${watchlistId}/items`, { body: instrumentIds });
    }
    async getMarketRecommendations(count = 10) {
        return this.request('GET', `/market-recommendations/${count}`);
    }
    // -- Users Info -------------------------------------------------------
    async searchUsers(params) {
        return this.request('GET', '/user-info/people/search', { params });
    }
    async getUserGain(username) {
        return this.request('GET', `/user-info/people/${username}/gain`);
    }
    async getUserPortfolio(username) {
        return this.request('GET', `/user-info/people/${username}/portfolio/live`);
    }
    // -- Identity ---------------------------------------------------------
    async getMe() {
        return this.request('GET', '/me');
    }
    // -- Cleanup ----------------------------------------------------------
    async close() {
        // No persistent connections to close with fetch
    }
}
