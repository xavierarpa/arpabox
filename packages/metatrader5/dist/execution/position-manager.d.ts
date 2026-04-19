/**
 * Position manager — MT5 subclass of core PositionManagerBase.
 */
import { PositionManagerBase, type Logger, type OpenPosition } from '@arpabox/core';
import type { MT5BridgeClient } from '../lib/mt5-bridge.js';
export declare class PositionManager extends PositionManagerBase {
    private client;
    constructor(client: MT5BridgeClient, logger: Logger);
    protected modifySl(pos: OpenPosition, newSl: number): Promise<void>;
    protected closePos(pos: OpenPosition): Promise<void>;
    protected getExitPrice(pos: OpenPosition): Promise<number>;
}
//# sourceMappingURL=position-manager.d.ts.map