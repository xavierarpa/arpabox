/**
 * Resolve symbol names to eToro instrumentIds and cache to config/instruments.json.
 */
import type { EtoroClient } from './client.js';
export declare class InstrumentCache {
    private data;
    private bySymbol;
    constructor(configPath?: string);
    private load;
    private save;
    getId(symbol: string): number | undefined;
    allSymbols(): string[];
    resolved(symbols?: string[]): boolean;
    resolveAll(client: EtoroClient, symbols?: string[]): Promise<void>;
}
