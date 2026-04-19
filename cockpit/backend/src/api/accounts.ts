/** Accounts API — manage platform account configurations. */

import { Hono } from 'hono';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { getSettings } from '../config.js';

const accounts = new Hono();

const VALID_PLATFORMS = new Set(['etoro', 'mt5', 'tradingview']);

interface AccountConfig {
  enabled: boolean;
  label: string;
  environment: string;
  credentials: Record<string, string>;
}

function tomlPath(): string {
  return resolve(getSettings().workspaceRoot, 'arpabox.toml');
}

function readToml(): Record<string, unknown> {
  const p = tomlPath();
  if (!existsSync(p)) throw new Error('arpabox.toml not found');
  return parseToml(readFileSync(p, 'utf-8')) as Record<string, unknown>;
}

function writeToml(data: Record<string, unknown>): void {
  writeFileSync(tomlPath(), stringifyToml(data), 'utf-8');
}

function validatePlatform(platform: string): string | null {
  if (!VALID_PLATFORMS.has(platform)) {
    return `Invalid platform '${platform}'. Valid: ${[...VALID_PLATFORMS].sort().join(', ')}`;
  }
  return null;
}

function defaultAccount(): AccountConfig {
  return { enabled: false, label: '', environment: 'demo', credentials: {} };
}

// ── GET / — list all accounts ───────────────────────────────────────────────

accounts.get('/', (c) => {
  const data = readToml();
  const section = (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
  const result: Record<string, AccountConfig> = {};
  for (const platform of VALID_PLATFORMS) {
    const raw = section[platform] ?? {};
    result[platform] = { ...defaultAccount(), ...raw } as AccountConfig;
  }
  return c.json(result);
});

// ── GET /:platform ──────────────────────────────────────────────────────────

accounts.get('/:platform', (c) => {
  const platform = c.req.param('platform');
  const err = validatePlatform(platform);
  if (err) return c.json({ error: err }, 400);
  const data = readToml();
  const raw = ((data.accounts ?? {}) as Record<string, Record<string, unknown>>)[platform] ?? {};
  return c.json({ ...defaultAccount(), ...raw });
});

// ── PUT /:platform ──────────────────────────────────────────────────────────

accounts.put('/:platform', async (c) => {
  const platform = c.req.param('platform');
  const err = validatePlatform(platform);
  if (err) return c.json({ error: err }, 400);
  const body = await c.req.json<Record<string, unknown>>();
  const data = readToml();
  if (!data.accounts) data.accounts = {};
  (data.accounts as Record<string, unknown>)[platform] = body;
  writeToml(data);
  return c.json({ status: 'saved' });
});

// ── DELETE /:platform ───────────────────────────────────────────────────────

accounts.delete('/:platform', (c) => {
  const platform = c.req.param('platform');
  const err = validatePlatform(platform);
  if (err) return c.json({ error: err }, 400);
  const data = readToml();
  const section = data.accounts as Record<string, unknown> | undefined;
  if (section?.[platform]) {
    delete section[platform];
    if (!Object.keys(section).length) delete data.accounts;
    writeToml(data);
  }
  return c.json({ status: 'deleted' });
});

// ── POST /:platform/test ────────────────────────────────────────────────────

accounts.post('/:platform/test', (c) => {
  const platform = c.req.param('platform');
  const err = validatePlatform(platform);
  if (err) return c.json({ error: err }, 400);
  const data = readToml();
  const raw = ((data.accounts ?? {}) as Record<string, Record<string, string>>)[platform] ?? {};
  const account: AccountConfig = { ...defaultAccount(), ...raw } as AccountConfig;

  if (!account.enabled) return c.json({ ok: false, detail: 'Account not enabled' });

  const creds = account.credentials ?? {};

  if (platform === 'etoro') {
    if (!creds.username || !creds.password) return c.json({ ok: false, detail: 'Missing username or password' });
    return c.json({ ok: true, detail: 'Credentials configured (live test not yet implemented)' });
  }
  if (platform === 'mt5') {
    if (!creds.login || !creds.password || !creds.server) return c.json({ ok: false, detail: 'Missing login, password, or server' });
    return c.json({ ok: true, detail: 'Credentials configured (live test not yet implemented)' });
  }
  if (platform === 'tradingview') {
    if (!creds.username || !creds.password) return c.json({ ok: false, detail: 'Missing username or password' });
    return c.json({ ok: true, detail: 'Credentials configured (live test not yet implemented)' });
  }
  return c.json({ ok: false, detail: 'Unknown platform' });
});

export default accounts;
