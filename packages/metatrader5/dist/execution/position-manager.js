/**
 * Position manager — MT5 subclass of core PositionManagerBase.
 */
import { PositionManagerBase, } from '@arpabox/core';
export class PositionManager extends PositionManagerBase {
    client;
    constructor(client, logger) {
        super(logger);
        this.client = client;
    }
    async modifySl(pos, newSl) {
        await this.client.modifySl(Number(pos.positionId), pos.symbol, newSl);
    }
    async closePos(pos) {
        const mt5Type = pos.direction === 'BULLISH' ? 0 : 1;
        await this.client.closePosition(Number(pos.positionId), pos.symbol, mt5Type, pos.lot);
    }
    async getExitPrice(pos) {
        const tick = await this.client.getTick(pos.symbol);
        return pos.direction === 'BULLISH' ? tick.bid : tick.ask;
    }
}
//# sourceMappingURL=position-manager.js.map