/**
 * Order manager — MT5 subclass of core OrderManagerBase.
 */
import { OrderManagerBase, } from '@arpabox/core';
const MAGIC_NUMBER = 202604;
export class OrderManager extends OrderManagerBase {
    client;
    constructor(client, logger) {
        super(logger);
        this.client = client;
    }
    async sendMarketOrder(signal, symbol, lot, _extras) {
        const type = signal.direction === 'BULLISH' ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL';
        const result = await this.client.orderSend({
            action: 'TRADE_ACTION_DEAL',
            symbol,
            volume: lot,
            type,
            sl: signal.slPrice,
            magic: MAGIC_NUMBER,
            deviation: 20,
            comment: `ArpaBox ${signal.type}`,
        });
        return result.order;
    }
    async sendLimitOrder(fo, symbol, _extras) {
        const result = await this.client.orderSend({
            action: 'TRADE_ACTION_PENDING',
            symbol,
            volume: fo.lot,
            type: fo.orderType === 'BUY_LIMIT' ? 'ORDER_TYPE_BUY_LIMIT' : 'ORDER_TYPE_SELL_LIMIT',
            price: fo.level,
            sl: fo.sl,
            magic: MAGIC_NUMBER,
            comment: `ArpaBox frag`,
        });
        return result.order;
    }
    async cancelOrder(orderId, _symbol, _extras) {
        await this.client.cancelOrder(Number(orderId));
    }
}
//# sourceMappingURL=order-manager.js.map