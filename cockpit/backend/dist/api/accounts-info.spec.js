import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { parse as parseToml } from 'smol-toml';
import accounts from './accounts.js';
const mocks = vi.hoisted(() => ({
    bridgeCall: vi.fn(), bridgePost: vi.fn(), writes: vi.fn(),
    server: 'Broker-Server', environment: 'real',
}));
vi.mock('../config.js', () => ({
    getSettings: () => ({ workspaceRoot: 'C:\\accounts-info-test' }), resetSettings: vi.fn(),
}));
vi.mock('../config-files.js', () => ({
    localConfigPath: () => 'C:\\accounts-info-test\\local.toml',
    credentialsConfigPath: () => 'C:\\accounts-info-test\\credentials.toml',
    loadMergedWorkspaceConfig: () => ({ accounts: { account: {
                platform: 'mt5', environment: mocks.environment, enabled: true,
                credentials: { login: '123', server: mocks.server },
            } } }),
}));
vi.mock('node:fs', async (importOriginal) => ({
    ...await importOriginal(),
    existsSync: () => false, writeFileSync: mocks.writes,
}));
vi.mock('../mt5/index.js', () => ({
    autoConnect: vi.fn(async () => ({ ok: true })),
    bridgeCall: mocks.bridgeCall, bridgePost: mocks.bridgePost,
}));
vi.mock('../mt5/manager-singleton.js', () => ({
    getTerminalManager: () => ({ getInstance: () => ({ status: 'running' }) }),
}));
const info = {
    login: 123, server: 'Broker-Server', trade_mode: 0, trade_allowed: true, trade_expert: true,
    operate_protocol: 2, margin_mode: 2, terminal_trade_allowed: true, mql_trade_allowed: true,
};
beforeEach(() => {
    vi.resetAllMocks();
    mocks.server = 'Broker-Server';
    mocks.environment = 'real';
});
async function request(overrides = {}) {
    mocks.bridgeCall.mockImplementation(async (_instance, path) => path === '/api/account-info' ? { ...info, server: mocks.server,
        server_time: Math.floor(Date.now() / 1000), utc_time: Math.floor(Date.now() / 1000), ...overrides } : []);
    const app = new Hono().route('/accounts', accounts);
    return app.request('/accounts/account/info');
}
describe('MT5 account-info classification', () => {
    it('identifies and persists demo mode even when the server name has no demo marker', async () => {
        const response = await request();
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ environment: 'demo', environmentVerified: true, automationAllowed: true });
        const write = mocks.writes.mock.calls.find(([path]) => String(path).endsWith('local.toml'));
        expect(parseToml(write[1]).accounts.account.environment).toBe('demo');
        expect(mocks.bridgePost).not.toHaveBeenCalled();
    });
    it('does not misclassify a real account whose server name contains demo', async () => {
        mocks.server = 'Broker-Demo-Named-Server';
        mocks.environment = 'demo';
        expect(await (await request({ trade_mode: 2 })).json()).toMatchObject({ environment: 'real', environmentVerified: true });
    });
    it.each([[undefined, 'unknown'], [1, 'contest'], [99, 'unknown'], ['0', 'unknown']])('does not invent or persist a known environment for trade_mode=%s', async (mode, environment) => {
        expect(await (await request({ trade_mode: mode })).json()).toMatchObject({
            environment, environmentVerified: false, readonly: true, automationAllowed: false,
        });
        expect(mocks.writes).not.toHaveBeenCalled();
    });
    it('exposes automated-trading permissions separately from manual readonly state', async () => {
        expect(await (await request({ trade_expert: false })).json()).toMatchObject({
            readonly: false, automationAllowed: false, accountInfo: { tradeExpert: false },
        });
    });
    it('never persists broker metadata from a mismatched terminal account', async () => {
        expect((await request({ login: 999 })).status).toBe(502);
        expect(mocks.writes).not.toHaveBeenCalled();
    });
});
