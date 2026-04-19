/**
 * Configuration for TradingView tools.
 */
import { type StrategyParams, type BacktestParams } from '@arpabox/core';
export interface ToolsConfig {
    strategy: StrategyParams;
    backtest: BacktestParams;
    maPeriod: number;
    llmBaseUrl: string;
    llmModel: string;
    llmMinConfidence: number;
}
export declare function loadConfig(): ToolsConfig;
//# sourceMappingURL=config.d.ts.map