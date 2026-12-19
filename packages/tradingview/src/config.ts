/**
 * Configuration for TradingView tools.
 */

import {
  loadParamsAndInstruments,
  type StrategyParams,
  type BacktestParams,
} from '@arpabox/core';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLATFORM_ROOT = resolve(__dirname, '..');

export interface ToolsConfig {
  strategy: StrategyParams;
  backtest: BacktestParams;
  maPeriod: number;
  llmBaseUrl: string;
  llmModel: string;
  llmMinConfidence: number;
}

export function loadConfig(): ToolsConfig {
  const { strategy, backtest } = loadParamsAndInstruments(PLATFORM_ROOT);
  return {
    strategy,
    backtest,
    maPeriod: 500,
    llmBaseUrl: process.env.LLM_BASE_URL ?? 'http://localhost:11434',
    llmModel: process.env.LLM_MODEL ?? 'llama3.1:8b',
    llmMinConfidence: 0.6,
  };
}
