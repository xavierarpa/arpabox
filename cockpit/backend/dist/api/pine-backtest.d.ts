import { type PineRuntimeMetadata, type PineSimulation, type SimulationSymbolMetadata } from './pine-simulation.js';
export interface PineBacktestRequest {
    source: string;
    symbols: string[];
    strategy?: string;
    period?: string;
    capital?: number;
    count?: number;
    range_mode?: string;
    range_period?: string;
    range_start?: string;
    range_end?: string;
    strategy_inputs?: Record<string, unknown>;
    symbol_metadata?: Record<string, SimulationSymbolMetadata>;
    pine_runtime?: Record<string, PineRuntimeMetadata>;
}
export declare function preparePineBacktest(req: PineBacktestRequest): Promise<Map<string, PineSimulation>>;
export declare function runPineBacktest(req: PineBacktestRequest): Promise<void>;
