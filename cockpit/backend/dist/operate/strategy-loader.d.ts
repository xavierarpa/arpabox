import type { PineMainFn, PineSettings, PineStrategyOptions } from './pine-types.js';
export type { PineMainFn } from './pine-types.js';
export interface LoadedStrategy {
    pineMain: PineMainFn;
    settings: PineSettings;
    declKind: 'strategy' | 'indicator' | 'library';
    /** Logical generated path; existing disk JS is neither read nor executed. */
    jsPath: string;
    pinePath: string;
    runtimePath: string;
    /** SHA-256 of the exact source snapshot and generated code used this session. */
    sourceHash: string;
    codeHash: string;
    /** Original declaration sizing/cost settings, not an execution risk budget. */
    strategyOptions?: PineStrategyOptions;
    executionMode?: 'live' | 'offline';
}
export declare function loadStrategyModule(strategyFile: string): Promise<LoadedStrategy>;
/** Offline evaluation only. This does not certify live broker safety. */
export declare function loadPineSimulationModule(strategyFile: string): Promise<LoadedStrategy>;
export interface EntryInfo {
    id: string;
    line: number;
    protectedBy?: 'paired-exit';
}
export interface PreflightOk {
    ok: true;
    entries: EntryInfo[];
}
export interface PreflightFail {
    ok: false;
    reason: string;
    unprotected: EntryInfo[];
    entries: EntryInfo[];
}
export type PreflightResult = PreflightOk | PreflightFail;
/**
 * Static pairing is necessary, not sufficient: the runner must still require a
 * matching finite, correctly sided stop in the same evaluation before sending
 * an entry. A conditional exit elsewhere in the source proves no runtime SL.
 */
export declare function preflightStopLoss(pinePath: string): PreflightResult;
export declare function preflightAutonomousStrategy(pinePath: string): PreflightResult;
