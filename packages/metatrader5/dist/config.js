/**
 * Configuration for the MT5 platform.
 */
import { loadParamsAndInstruments } from '@arpabox/core';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = dirname(fileURLToPath(import.meta.url));
const PLATFORM_ROOT = resolve(__dirname, '..');
export function loadConfig() {
    const { strategy, sessions, agent, backtest, instruments } = loadParamsAndInstruments(PLATFORM_ROOT);
    const keys = {
        account: Number(process.env.MT5_ACCOUNT ?? 0),
        password: process.env.MT5_PASSWORD ?? '',
        server: process.env.MT5_SERVER ?? '',
        path: process.env.MT5_PATH || undefined,
    };
    return { keys, strategy, sessions, agent, backtest, instruments };
}
//# sourceMappingURL=config.js.map