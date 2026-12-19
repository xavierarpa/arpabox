/**
 * Configuration loader for the eToro platform.
 */

import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadParamsAndInstruments } from '@arpabox/core';
import type { StrategyParams, SessionParams, AgentParams, BacktestParams } from '@arpabox/core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLATFORM_ROOT = resolve(__dirname, '..');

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

export function loadConfig(envFile?: string): AppConfig {
  const { strategy, sessions, agent, backtest, instruments } = loadParamsAndInstruments(PLATFORM_ROOT);

  const keys: EtoroKeys = {
    apiKey: process.env.ETORO_API_KEY ?? '',
    userKeyDemo: process.env.ETORO_USER_KEY_DEMO ?? '',
    userKeyReal: process.env.ETORO_USER_KEY_REAL ?? '',
  };

  return { keys, strategy, sessions, agent, backtest, instruments };
}
