// Auto-connect MT5 accounts — detect running EAs, then provision if needed.
//
// 1. Scan a port range for a running EA whose login+server match the account.
// 2. If found, register as manual instance and persist bridgePort to credentials.
// 3. If not found, provision a portable terminal and launch it.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { getSettings } from '../config.js';
import { credentialsConfigPath } from '../config-files.js';
import { getTerminalManager } from './manager-singleton.js';
import { checkHealth } from './terminal-health.js';
import type { HealthResponse, Mt5Account, Mt5ManualAccount, TerminalInstance } from './types.js';

const SCAN_PORT_MIN = 8890;
const SCAN_PORT_MAX = 8910;
const SCAN_TIMEOUT_MS = 1500;

export interface AutoConnectResult {
  ok: boolean;
  method: 'detected' | 'provisioned' | 'failed';
  port?: number;
  detail: string;
}

/**
 * Try to auto-connect an MT5 account:
 *   1. Scan ports for a matching running EA
 *   2. If not found, provision + launch a portable terminal
 */
export async function autoConnect(
  accountId: string,
  login: number,
  server: string,
  password?: string,
): Promise<AutoConnectResult> {
  const tm = getTerminalManager();

  // Already registered and running? Verify it's still healthy.
  const existing = tm.getInstance(accountId);
  if (existing && existing.status === 'running') {
    const health = await checkHealth(existing);
    if (health?.ok) {
      return { ok: true, method: 'detected', port: existing.port, detail: `Already connected on port ${existing.port}` };
    }
    // EA went away — fall through to scan/provision
    existing.status = 'unhealthy';
  }

  // Phase 1 — Scan for a running EA that matches this login+server
  const detected = await scanForEA(login, server);
  if (detected) {
    const manual: Mt5ManualAccount = { id: accountId, login, server };
    const instance = tm.registerManual(manual, detected.port, '');
    instance.status = 'running';
    instance.lastHealthCheck = Date.now();

    // Persist bridgePort so next startup auto-registers
    persistBridgePort(accountId, detected.port);

    return {
      ok: true,
      method: 'detected',
      port: detected.port,
      detail: `Detected running EA on port ${detected.port} (account ${detected.health.name})`,
    };
  }

  // Phase 2 — Provision a portable terminal
  const credCheck = validateCredentials(login, server, password);
  if (!credCheck.ok) {
    return {
      ok: false,
      method: 'failed',
      detail: credCheck.detail,
    };
  }

  try {
    const mt5Account: Mt5Account = {
      id: accountId,
      login,
      password: password as string,
      server,
      symbol: 'XAUUSD',
      period: 'M1',
    };

    const instance = await tm.provision(mt5Account);
    await tm.launch(accountId);

    // Verify the EA actually came online
    if (instance.status !== 'running') {
      return {
        ok: false,
        method: 'failed',
        port: instance.port,
        detail: `Portable terminal launched but EA did not come online (status: ${instance.status}). Check MT5 login credentials and ensure the broker server is reachable.`,
      };
    }

    // Persist the assigned bridge metadata for future restarts.
    persistBridgePort(accountId, instance.port, instance.authToken);

    return {
      ok: true,
      method: 'provisioned',
      port: instance.port,
      detail: `Provisioned and launched portable terminal on port ${instance.port}`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, method: 'failed', detail: `Auto-provision failed: ${msg}` };
  }
}

// --- Internals ---

interface CredentialCheck { ok: boolean; detail: string }

/**
 * Validate MT5 credentials before launching a portable terminal.
 * We can't authenticate against the broker without launching the terminal,
 * but we can catch obviously malformed values that guarantee a failed login.
 */
function validateCredentials(login: number, server: string, password: string | undefined): CredentialCheck {
  if (!password || !password.trim()) {
    return {
      ok: false,
      detail: 'No running EA detected and password is required for auto-provisioning. Add the password in account credentials or start the EA manually.',
    };
  }
  if (password.length < 4) {
    return {
      ok: false,
      detail: `Password is too short (${password.length} chars). MT5 passwords are typically 8+ characters. Verify the credentials file.`,
    };
  }
  if (!Number.isFinite(login) || login <= 0) {
    return {
      ok: false,
      detail: `Login must be a positive integer (got ${login}). Verify the credentials file.`,
    };
  }
  if (!server || !server.trim()) {
    return {
      ok: false,
      detail: 'Server name is empty. MT5 requires a broker server identifier (e.g. "MetaQuotes-Demo"). Verify the credentials file.',
    };
  }
  // Server names are usually "Broker-Group" or "Broker-LiveN". Reject obvious junk like spaces/quotes.
  if (/[\s"']/.test(server)) {
    return {
      ok: false,
      detail: `Server name "${server}" contains whitespace or quotes — MT5 will reject it. Verify the credentials file.`,
    };
  }
  return { ok: true, detail: '' };
}

interface ScanHit { port: number; health: HealthResponse }

async function scanForEA(login: number, server: string): Promise<ScanHit | null> {
  // Scan all ports in parallel
  const checks = [];
  for (let port = SCAN_PORT_MIN; port <= SCAN_PORT_MAX; port++) {
    checks.push(probePort(port, login, server));
  }
  const results = await Promise.all(checks);
  return results.find((r) => r !== null) ?? null;
}

async function probePort(port: number, login: number, server: string): Promise<ScanHit | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SCAN_TIMEOUT_MS);
    const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const health = (await res.json()) as HealthResponse;
    // Match by login (server name may vary slightly, e.g. "MetaQuotes-Demo" vs "MetaQuotes-Demo2")
    if (health.login === login) return { port, health };
    return null;
  } catch {
    return null;
  }
}

function persistBridgePort(accountId: string, port: number, authToken?: string): void {
  try {
    const root = getSettings().workspaceRoot;
    const credsPath = credentialsConfigPath(root);
    if (!existsSync(credsPath)) return;

    const data = parseToml(readFileSync(credsPath, 'utf-8')) as Record<string, unknown>;
    const accounts = (data.accounts ?? {}) as Record<string, Record<string, string>>;
    if (!accounts[accountId]) return;

    accounts[accountId].bridgePort = String(port);
    if (authToken) {
      accounts[accountId].bridgeAuthToken = authToken;
    }
    writeFileSync(credsPath, stringifyToml(data), 'utf-8');
  } catch {
    // Non-critical — worst case the port isn't persisted
  }
}
