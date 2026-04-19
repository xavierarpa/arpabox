/**
 * Configuration loader for the eToro platform.
 */
import type { StrategyParams, SessionParams, AgentParams, BacktestParams } from '@arpabox/core';
export interface EtoroKeys {
    apiKey: string;
    userKeyDemo: string;
    userKeyReal: string;
}
export interface AppConfig {
    keys: EtoroKeys;
    strategy: StrategyParams;
    sessions: SessionParams;
    agent: AgentParams;
    backtest: BacktestParams;
    instruments: Record<string, unknown>[];
}
export declare function loadConfig(envFile?: string): AppConfig;
