/**
 * MT5 Bridge client — calls the Python micro-service via HTTP.
 *
 * The Python service wraps the MetaTrader5 SDK (COM/RPC to local terminal)
 * and exposes REST endpoints. Default: http://localhost:8510
 */
const MAGIC_NUMBER = 202604;
export class MT5BridgeClient {
    baseUrl;
    constructor(baseUrl = 'http://localhost:8510') {
        this.baseUrl = baseUrl.replace(/\/$/, '');
    }
    async call(method, body) {
        const res = await fetch(`${this.baseUrl}/api/${method}`, {
            method: body ? 'POST' : 'GET',
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
            const text = await res.text();
            throw new Error(`MT5 bridge ${method} ${res.status}: ${text}`);
        }
        return res.json();
    }
    async initialize() {
        await this.call('initialize');
    }
    async login(account, password, server) {
        await this.call('login', { account, password, server });
    }
    async close() {
        await this.call('close');
    }
    async getCandles(symbol, timeframe, count) {
        return this.call('candles', { symbol, timeframe, count });
    }
    async getSymbolInfo(symbol) {
        return this.call('symbol-info', { symbol });
    }
    async getTick(symbol) {
        return this.call('tick', { symbol });
    }
    async orderSend(request) {
        return this.call('order-send', {
            ...request,
            magic: request.magic ?? MAGIC_NUMBER,
        });
    }
    async positionsGet(symbol) {
        return this.call('positions', symbol ? { symbol } : undefined);
    }
    async ordersGet(symbol) {
        return this.call('orders', symbol ? { symbol } : undefined);
    }
    async closePosition(ticket, symbol, type, volume) {
        const closeType = type === 0 ? 'ORDER_TYPE_SELL' : 'ORDER_TYPE_BUY';
        return this.orderSend({
            action: 'TRADE_ACTION_DEAL',
            symbol,
            volume,
            type: closeType,
            comment: `close #${ticket}`,
        });
    }
    async modifySl(ticket, symbol, sl) {
        return this.call('order-send', {
            action: 'TRADE_ACTION_SLTP',
            symbol,
            sl,
            position: ticket,
            magic: MAGIC_NUMBER,
        });
    }
    async cancelOrder(ticket) {
        return this.call('order-send', {
            action: 'TRADE_ACTION_REMOVE',
            order: ticket,
            magic: MAGIC_NUMBER,
        });
    }
    async getAccountInfo() {
        return this.call('account-info');
    }
}
//# sourceMappingURL=mt5-bridge.js.map