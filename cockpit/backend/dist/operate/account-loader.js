/**
 * Account loader for the Operate engine.
 *
 * The accounts API in `api/accounts.ts` keeps its loader internal. To avoid
 * duplicating the (large) TOML-merge logic we re-use `loadMergedWorkspaceConfig`
 * directly here. The runner only needs platform, environment, label, enabled
 * flag, and credentials.
 */
import { existsSync, readFileSync } from 'node:fs';
import { parse as parseToml } from 'smol-toml';
import { getSettings } from '../config.js';
import { loadMergedWorkspaceConfig, credentialsConfigPath } from '../config-files.js';
export function loadAccount(accountId) {
    const root = getSettings().workspaceRoot;
    const data = loadMergedWorkspaceConfig(root);
    const credsPath = credentialsConfigPath(root);
    if (existsSync(credsPath)) {
        try {
            const creds = parseToml(readFileSync(credsPath, 'utf-8'));
            const credsAccounts = (creds.accounts ?? {});
            const mainAccounts = (data.accounts ?? {});
            for (const [id, secrets] of Object.entries(credsAccounts)) {
                if (mainAccounts[id])
                    mainAccounts[id].credentials = secrets;
            }
        }
        catch (err) {
            console.warn('[operate] failed to merge credentials:', err);
        }
    }
    const accounts = (data.accounts ?? {});
    const raw = accounts[accountId];
    if (!raw)
        return null;
    return {
        id: accountId,
        platform: (raw.platform ?? ''),
        label: raw.label ?? '',
        environment: raw.environment ?? 'demo',
        enabled: raw.enabled ?? false,
        externalEaActive: raw.externalEaActive ?? false,
        credentials: raw.credentials ?? {},
    };
}
