/**
 * Position manager — eToro subclass of core PositionManagerBase.
 */
import { PositionManagerBase, } from '@arpabox/core';
export class PositionManager extends PositionManagerBase {
    client;
    env;
    constructor(client, logger, env) {
        super(logger);
        this.client = client;
        this.env = env;
    }
    async modifySl(_pos, _newSl) {
        // eToro API updates SL atomically — not exposed separately in current API
    }
    async closePos(pos) {
        await this.client.closePosition(this.env, Number(pos.positionId));
    }
    async getExitPrice(pos) {
        return pos.currentSl;
    }
}
