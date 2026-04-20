// Auto-register MT5 accounts on backend startup.
//
// Reads arpabox.toml + arpabox.credentials.toml for MT5 accounts that have
// a bridgePort configured, then registers them as manual (external) EA instances.
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { getSettings } from '../config.js';
import { getTerminalManager } from './manager-singleton.js';
import { checkHealth } from './terminal-health.js';
export async function autoRegisterMt5Accounts() {
    const root = getSettings().workspaceRoot;
    const tomlPath = resolve(root, 'arpabox.toml');
    if (!existsSync(tomlPath))
        return;
    const data = parseToml(readFileSync(tomlPath, 'utf-8'));
    // Merge credentials
    const credsPath = resolve(root, 'arpabox.credentials.toml');
    let creds = {};
    if (existsSync(credsPath)) {
        const credsData = parseToml(readFileSync(credsPath, 'utf-8'));
        creds = (credsData.accounts ?? {});
    }
    const accounts = (data.accounts ?? {});
    const tm = getTerminalManager();
    let registered = 0;
    for (const [id, acct] of Object.entries(accounts)) {
        if (acct.platform !== 'mt5' || !acct.enabled)
            continue;
        const secrets = creds[id] ?? {};
        const bridgePort = parseInt(secrets.bridgePort ?? '', 10);
        if (!bridgePort || isNaN(bridgePort))
            continue;
        const login = parseInt(secrets.login ?? '', 10);
        const server = secrets.server ?? '';
        if (!login || !server)
            continue;
        const manualAccount = { id, login, server };
        const authToken = secrets.bridgeAuthToken ?? '';
        const instance = tm.registerManual(manualAccount, bridgePort, authToken);
        // Immediately check health to set correct status
        const health = await checkHealth(instance);
        if (health?.ok) {
            instance.status = 'running';
            instance.lastHealthCheck = Date.now();
            console.log(`[MT5] Auto-registered ${acct.label ?? id}: port ${bridgePort} ✓ (login ${health.login})`);
        }
        else {
            instance.status = 'unhealthy';
            console.log(`[MT5] Auto-registered ${acct.label ?? id}: port ${bridgePort} ✗ (EA not responding)`);
        }
        registered++;
    }
    if (registered > 0) {
        console.log(`[MT5] ${registered} account(s) auto-registered`);
    }
}
