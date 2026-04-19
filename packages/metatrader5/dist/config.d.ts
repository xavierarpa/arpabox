/**
 * Configuration for the MT5 platform.
 */
import type { StrategyParams, SessionParams, AgentParams, BacktestParams } from '@arpabox/core';
export interface MT5Keys {
    account: number;
    password: string;
    server: string;
    path?: string;
}
export interface AppConfig {
    keys: MT5Keys;
    strategy: StrategyParams;
    sessions: SessionParams;
    agent: AgentParams;
    backtest: BacktestParams;
    instruments: Record<string, unknown>[];
}
export declare function loadConfig(): AppConfig;
//# sourceMappingURL=config.d.ts.map