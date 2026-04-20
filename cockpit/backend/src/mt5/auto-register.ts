<<<<<<< Updated upstream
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
import type { Mt5ManualAccount } from './types.js';
=======
// MT5 startup bootstrap.
//
// 1. Reuse healthy persisted bridge ports when an EA is already alive.
// 2. Clear stale persisted ports when the EA is gone.
// 3. Auto-connect MT5 accounts so startup does not wait for the first API call.

import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { getSettings } from '../config.js';
import { getTerminalManager } from './manager-singleton.js';
import { autoConnect } from './auto-connect.js';
import type { HealthResponse, Mt5ManualAccount } from './types.js';
>>>>>>> Stashed changes

interface RawAccount {
  platform?: string;
  enabled?: boolean;
  label?: string;
  environment?: string;
  credentials?: Record<string, string>;
}

<<<<<<< Updated upstream
export async function autoRegisterMt5Accounts(): Promise<void> {
  const root = getSettings().workspaceRoot;
  const tomlPath = resolve(root, 'arpabox.toml');
  if (!existsSync(tomlPath)) return;
=======
interface StartupContext {
  root: string;
  accounts: Record<string, RawAccount>;
  credentials: Record<string, Record<string, string>>;
  credentialsPath: string;
}

function loadStartupContext(): StartupContext | null {
  const root = getSettings().workspaceRoot;
  const tomlPath = resolve(root, 'arpabox.toml');
  if (!existsSync(tomlPath)) return null;
>>>>>>> Stashed changes

  const data = parseToml(readFileSync(tomlPath, 'utf-8')) as Record<string, unknown>;

  // Merge credentials
  const credsPath = resolve(root, 'arpabox.credentials.toml');
  let creds: Record<string, Record<string, string>> = {};
  if (existsSync(credsPath)) {
    const credsData = parseToml(readFileSync(credsPath, 'utf-8')) as Record<string, unknown>;
    creds = (credsData.accounts ?? {}) as Record<string, Record<string, string>>;
  }

  const accounts = (data.accounts ?? {}) as Record<string, RawAccount>;
<<<<<<< Updated upstream
  const tm = getTerminalManager();
  let registered = 0;

  for (const [id, acct] of Object.entries(accounts)) {
    if (acct.platform !== 'mt5' || !acct.enabled) continue;

    const secrets = creds[id] ?? {};
=======
  return { root, accounts, credentials: creds, credentialsPath: credsPath };
}

function persistCredentials(context: StartupContext): void {
  const data = { accounts: context.credentials };
  writeFileSync(context.credentialsPath, stringifyToml(data), 'utf-8');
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

    const secrets = context.credentials[id] ?? {};
>>>>>>> Stashed changes
    const bridgePort = parseInt(secrets.bridgePort ?? '', 10);
    if (!bridgePort || isNaN(bridgePort)) continue;

    const login = parseInt(secrets.login ?? '', 10);
    const server = secrets.server ?? '';
    if (!login || !server) continue;

    const manualAccount: Mt5ManualAccount = { id, login, server };
    const authToken = secrets.bridgeAuthToken ?? '';
<<<<<<< Updated upstream

    const instance = tm.registerManual(manualAccount, bridgePort, authToken);

    // Immediately check health to set correct status
    const health = await checkHealth(instance);
    if (health?.ok) {
=======
    const health = await probePersistedBridge(bridgePort, authToken);
    if (health?.ok) {
      const instance = tm.registerManual(manualAccount, bridgePort, authToken);
>>>>>>> Stashed changes
      instance.status = 'running';
      instance.lastHealthCheck = Date.now();
      console.log(`[MT5] Auto-registered ${acct.label ?? id}: port ${bridgePort} ✓ (login ${health.login})`);
    } else {
<<<<<<< Updated upstream
      instance.status = 'unhealthy';
      console.log(`[MT5] Auto-registered ${acct.label ?? id}: port ${bridgePort} ✗ (EA not responding)`);
=======
      delete context.credentials[id]?.bridgePort;
      delete context.credentials[id]?.bridgeAuthToken;
      cleared++;
      console.log(`[MT5] Cleared stale bridge port for ${acct.label ?? id}: port ${bridgePort} ✗ (EA not responding)`);
      continue;
>>>>>>> Stashed changes
    }
    registered++;
  }

<<<<<<< Updated upstream
=======
  if (cleared > 0) {
    persistCredentials(context);
  }

>>>>>>> Stashed changes
  if (registered > 0) {
    console.log(`[MT5] ${registered} account(s) auto-registered`);
  }
}
<<<<<<< Updated upstream
=======

export async function autoConnectMt5AccountsOnStartup(): Promise<void> {
  const context = loadStartupContext();
  if (!context) return;

  let connected = 0;

  for (const [id, acct] of Object.entries(context.accounts)) {
    if (acct.platform !== 'mt5' || !acct.enabled) continue;

    const secrets = context.credentials[id] ?? {};
    const login = parseInt(secrets.login ?? '', 10);
    const server = secrets.server ?? '';
    const password = secrets.password;
    if (!login || !server) continue;

    const result = await autoConnect(id, login, server, password);
    if (result.ok) {
      connected++;
      console.log(`[MT5] Startup auto-connect ${acct.label ?? id}: ${result.detail}`);
    } else {
      console.log(`[MT5] Startup auto-connect ${acct.label ?? id} failed: ${result.detail}`);
    }
  }

  if (connected > 0) {
    console.log(`[MT5] ${connected} account(s) connected during startup`);
  }
}
>>>>>>> Stashed changes
