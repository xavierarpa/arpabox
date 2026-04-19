/**
 * Configuration loader for the eToro platform.
 */
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadParamsAndInstruments } from '@arpabox/core';
const __dirname = dirname(fileURLToPath(import.meta.url));
const PLATFORM_ROOT = resolve(__dirname, '..');
export function loadConfig(envFile) {
    const { strategy, sessions, agent, backtest, instruments } = loadParamsAndInstruments(PLATFORM_ROOT);
    const keys = {
        apiKey: process.env.ETORO_API_KEY ?? '',
        userKeyDemo: process.env.ETORO_USER_KEY_DEMO ?? '',
        userKeyReal: process.env.ETORO_USER_KEY_REAL ?? '',
    };
    return { keys, strategy, sessions, agent, backtest, instruments };
}
