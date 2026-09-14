import type { PineEngineRunFn } from '@arpabox/core';
import { type LoadedStrategy } from '../operate/strategy-loader.js';
export interface SimulationSymbolMetadata {
    minTick: number;
    pointValue: number;
    timezone: string;
}
/** Only known chart values or explicit offline assumptions, never inferred broker facts. */
export interface PineRuntimeMetadata {
    timeframe?: string;
    minTick?: number;
    pointValue?: number;
    timezone?: string;
    initialCapital?: number;
}
export interface PineSimulationRequest {
    strategy: string;
    symbol: string;
    period: string;
    capital?: number;
    strategy_inputs?: Record<string, unknown>;
    symbol_metadata?: SimulationSymbolMetadata;
    pine_runtime?: PineRuntimeMetadata;
}
export interface PineSimulation {
    runPine: PineEngineRunFn;
    initialCapital: number;
    pineRuntime: PineRuntimeMetadata;
    simulation: Record<string, unknown>;
}
export declare function resolvePineRuntimeMetadata(period?: string, capital?: number, provided?: PineRuntimeMetadata, symbolMetadata?: SimulationSymbolMetadata): PineRuntimeMetadata;
export declare function validateSimulationMetadata(req: PineSimulationRequest): Required<PineRuntimeMetadata>;
export declare function createPineSimulation(req: PineSimulationRequest, loaded?: LoadedStrategy): Promise<PineSimulation>;
