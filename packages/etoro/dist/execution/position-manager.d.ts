/**
 * Position manager — eToro subclass of core PositionManagerBase.
 */
import { PositionManagerBase, type Logger, type OpenPosition } from '@arpabox/core';
import type { EtoroClient } from '../lib/client.js';
export declare class PositionManager extends PositionManagerBase {
    private client;
    private env;
    constructor(client: EtoroClient, logger: Logger, env: string);
    protected modifySl(_pos: OpenPosition, _newSl: number): Promise<void>;
    protected closePos(pos: OpenPosition): Promise<void>;
    protected getExitPrice(pos: OpenPosition): Promise<number>;
}
