// MT5 startup bootstrap.
//
// 1. Reuse healthy persisted bridge ports when an EA is already alive.
// 2. Clear stale persisted ports when the EA is gone.
// 3. Auto-connect MT5 accounts so startup does not wait for the first API call.

import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { getSettings } from '../config.js';
import { credentialsConfigPath, loadMergedWorkspaceConfig } from '../config-files.js';
import { getTerminalManager } from './manager-singleton.js';
import { autoConnect } from './auto-connect.js';
import type { HealthResponse, Mt5ManualAccount } from './types.js';

interface RawAccount {
  platform?: string;
  enabled?: boolean;
  label?: string;
  environment?: string;
  credentials?: Record<string, string>;
}

interface StartupContext {
  root: string;
  accounts: Record<string, RawAccount>;
  credentials: Record<string, Record<string, string>>;
  credentialsPath: string;
}

function loadStartupContext(): StartupContext | null {
  const root = getSettings().workspaceRoot;
  const data = loadMergedWorkspaceConfig(root);
  if (!Object.keys(data).length) return null;

  // Merge credentials
  const credsPath = credentialsConfigPath(root);
  let creds: Record<string, Record<string, string>> = {};
  if (existsSync(credsPath)) {
    const credsData = parseToml(readFileSync(credsPath, 'utf-8')) as Record<string, unknown>;
    creds = (credsData.accounts ?? {}) as Record<string, Record<string, string>>;
  }

  const accounts = (data.accounts ?? {}) as Record<string, RawAccount>;
  return { root, accounts, credentials: creds, credentialsPath: credsPath };
}

function persistCredentials(context: StartupContext): void {
  const data = { accounts: context.credentials };
  writeFileSync(context.credentialsPath, stringifyToml(data), 'utf-8');
}

function readManagedBridgeMetadata(accountId: string): { bridgePort: string; bridgeAuthToken: string } | null {
  const bridgeSetPath = resolve(
    getSettings().workspaceRoot,
    '.mt5-portables',
    `mt5_${accountId}`,
    'MQL5',
    'Presets',
    'bridge.set',
  );

  if (!existsSync(bridgeSetPath)) {
    return null;
  }

  try {
    const content = readFileSync(bridgeSetPath, 'utf-8');
    const portMatch = content.match(/^InpHttpPort=(.+)$/m);
    const tokenMatch = content.match(/^InpAuthToken=(.+)$/m);
    const bridgePort = portMatch?.[1]?.trim();
    const bridgeAuthToken = tokenMatch?.[1]?.trim();
    if (!bridgePort || !bridgeAuthToken) {
      return null;
    }
    return { bridgePort, bridgeAuthToken };
  } catch {
    return null;
  }
}

async function probePersistedBridge(port: number, authToken: string): Promise<HealthResponse | null> {
  const headers: Record<string, string> = {};
  if (authToken) {
    headers['X-Auth-Token'] = authToken;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3_000);
    const res = await fetch(`http://127.0.0.1:${port}/api/health`, { headers, signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return null;
    return (await res.json()) as HealthResponse;
  } catch {
    return null;
  }
}

export async function autoRegisterMt5Accounts(): Promise<void> {
  const context = loadStartupContext();
  if (!context) return;

  const tm = getTerminalManager();
  let registered = 0;
  let cleared = 0;

  for (const [id, acct] of Object.entries(context.accounts)) {
    if (acct.platform !== 'mt5' || !acct.enabled) continue;

    const secrets = (context.credentials[id] ??= {});
    if (!secrets.bridgePort || !secrets.bridgeAuthToken) {
      const managedBridge = readManagedBridgeMetadata(id);
      if (managedBridge) {
        secrets.bridgePort = managedBridge.bridgePort;
        secrets.bridgeAuthToken = managedBridge.bridgeAuthToken;
      }
    }

    const bridgePort = parseInt(secrets.bridgePort ?? '', 10);
    if (!bridgePort || isNaN(bridgePort)) continue;

    const login = parseInt(secrets.login ?? '', 10);
    const server = secrets.server ?? '';
    if (!login || !server) continue;

    const manualAccount: Mt5ManualAccount = { id, login, server };
    const authToken = secrets.bridgeAuthToken ?? '';
    const health = await probePersistedBridge(bridgePort, authToken);
    if (health?.ok) {
      const instance = tm.registerManual(manualAccount, bridgePort, authToken);
      const portableDir = tm.getPortableDir(id);
      if (existsSync(portableDir)) {
        instance.portableDir = portableDir;
      }
      instance.status = 'running';
      instance.lastHealthCheck = Date.now();
      console.log(`[MT5] Auto-registered ${acct.label ?? id}: port ${bridgePort} ✓ (login ${health.login})`);
    } else {
      delete context.credentials[id]?.bridgePort;
      delete context.credentials[id]?.bridgeAuthToken;
      cleared++;
      console.log(`[MT5] Cleared stale bridge port for ${acct.label ?? id}: port ${bridgePort} ✗ (EA not responding)`);
      continue;
    }
    registered++;
  }

  if (cleared > 0) {
    persistCredentials(context);
  }

  for (const [id, acct] of Object.entries(context.accounts)) {
    if (acct.platform !== 'mt5' || !acct.enabled) continue;
    const secrets = context.credentials[id] ?? {};
    if (secrets.bridgePort && secrets.bridgeAuthToken) {
      persistCredentials(context);
      break;
    }
  }

  if (registered > 0) {
    console.log(`[MT5] ${registered} account(s) auto-registered`);
  }
}

export async function autoConnectMt5AccountsOnStartup(): Promise<void> {
  const context = loadStartupContext();
  if (!context) return;

  // Sequential on purpose. Provisioning a fresh portable copies the entire MT5
  // data dir (multi-GB) and spawns MetaEditor + terminal64.exe; running all of
  // that in parallel saturates the disk and libuv worker pool, which starves
  // the HTTP handlers and makes /api/accounts time out from the frontend.
  let connected = 0;
  for (const [id, acct] of Object.entries(context.accounts)) {
    if (acct.platform !== 'mt5' || !acct.enabled) continue;

    const secrets = context.credentials[id] ?? {};
    const login = parseInt(secrets.login ?? '', 10);
    const server = secrets.server ?? '';
    const password = secrets.password;
    if (!login || !server) continue;

    const label = acct.label ?? id;
    try {
      const result = await autoConnect(id, login, server, password);
      if (result.ok) {
        connected++;
        console.log(`[MT5] Startup auto-connect ${label}: ${result.detail}`);
      } else {
        console.log(`[MT5] Startup auto-connect ${label} failed: ${result.detail}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`[MT5] Startup auto-connect ${label} crashed: ${msg}`);
    }
  }

  if (connected > 0) {
    console.log(`[MT5] ${connected} account(s) connected during startup`);
  }
}
