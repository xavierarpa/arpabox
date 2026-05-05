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

export interface OperateAccount {
  id: string;
  platform: 'etoro' | 'mt5';
  label: string;
  environment: 'demo' | 'real' | string;
  enabled: boolean;
  /** When true, an external EA is trading on this terminal; refuse Operate. */
  externalEaActive: boolean;
  credentials: Record<string, string>;
}

export function loadAccount(accountId: string): OperateAccount | null {
  const root = getSettings().workspaceRoot;
  const data = loadMergedWorkspaceConfig(root) as Record<string, unknown>;
  const credsPath = credentialsConfigPath(root);
  if (existsSync(credsPath)) {
    try {
      const creds = parseToml(readFileSync(credsPath, 'utf-8')) as Record<string, unknown>;
      const credsAccounts = (creds.accounts ?? {}) as Record<string, Record<string, string>>;
      const mainAccounts = (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
      for (const [id, secrets] of Object.entries(credsAccounts)) {
        if (mainAccounts[id]) mainAccounts[id].credentials = secrets;
      }
    } catch (err) {
      console.warn('[operate] failed to merge credentials:', err);
    }
  }
  const accounts = (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
  const raw = accounts[accountId];
  if (!raw) return null;
  return {
    id: accountId,
    platform: ((raw.platform as string) ?? '') as OperateAccount['platform'],
    label: (raw.label as string) ?? '',
    environment: (raw.environment as string) ?? 'demo',
    enabled: (raw.enabled as boolean) ?? false,
    externalEaActive: (raw.externalEaActive as boolean) ?? false,
    credentials: (raw.credentials as Record<string, string>) ?? {},
  };
}
