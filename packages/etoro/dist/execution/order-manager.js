/**
 * Order manager — eToro subclass of core OrderManagerBase.
 */
import { OrderManagerBase, } from '@arpabox/core';
import { Trend } from '@arpabox/core';
export class OrderManager extends OrderManagerBase {
    client;
    env;
    constructor(client, logger, env) {
        super(logger);
        this.client = client;
        this.env = env;
    }
    async sendMarketOrder(signal, symbol, lot, extras) {
        const instrumentId = extras?.instrument_id;
        const isBuy = signal.direction === Trend.BULLISH;
        const resp = await this.client.openOrderByUnits(this.env, instrumentId, lot, isBuy, 1, signal.slPrice);
        const id = resp.orderId ?? resp.positionId;
        return id != null ? String(id) : null;
    }
    async sendLimitOrder(fo, symbol, extras) {
        const instrumentId = extras?.instrument_id;
        const isBuy = fo.orderType === 'BUY_LIMIT';
        const resp = await this.client.placeLimitOrder(this.env, instrumentId, fo.level, isBuy, fo.lot, 1, fo.sl);
        const id = resp.orderId;
        return id != null ? String(id) : null;
    }
    async cancelOrder(orderId, _symbol, _extras) {
        await this.client.cancelOpenOrder(this.env, Number(orderId));
    }
}
