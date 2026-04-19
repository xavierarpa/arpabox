/** Accounts API — manage platform account configurations (ID-based, multi-account). */

import { Hono } from 'hono';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { getSettings } from '../config.js';

const accounts = new Hono();

const VALID_PLATFORMS = new Set(['etoro', 'mt5']);

interface AccountEntry {
  id: string;
  platform: string;
  label: string;
  environment: string;
  enabled: boolean;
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

function getAccountsSection(data: Record<string, unknown>): Record<string, Record<string, unknown>> {
  return (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
}

function toEntry(id: string, raw: Record<string, unknown>): AccountEntry {
  return {
    id,
    platform: (raw.platform as string) ?? '',
    label: (raw.label as string) ?? '',
    environment: (raw.environment as string) ?? '',
    enabled: (raw.enabled as boolean) ?? false,
    credentials: (raw.credentials as Record<string, string>) ?? {},
  };
}

function shortId(): string {
  return randomUUID().slice(0, 8);
}

// ── GET / — list all accounts ───────────────────────────────────────────────

accounts.get('/', (c) => {
  const data = readToml();
  const section = getAccountsSection(data);
  const entries: AccountEntry[] = Object.entries(section).map(([id, raw]) => toEntry(id, raw));
  return c.json(entries);
});

// ── POST / — create new account ─────────────────────────────────────────────

accounts.post('/', async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const platform = body.platform as string;
  if (!platform || !VALID_PLATFORMS.has(platform)) {
    return c.json({ error: `Invalid platform. Valid: ${[...VALID_PLATFORMS].sort().join(', ')}` }, 400);
  }
  const id = shortId();
  const entry: Omit<AccountEntry, 'id'> = {
    platform,
    label: (body.label as string) ?? '',
    environment: (body.environment as string) ?? '',
    enabled: (body.enabled as boolean) ?? true,
    credentials: (body.credentials as Record<string, string>) ?? {},
  };
  const data = readToml();
  if (!data.accounts) data.accounts = {};
  (data.accounts as Record<string, unknown>)[id] = entry;
  writeToml(data);
  return c.json({ id, ...entry }, 201);
});

// ── PUT /:id — update account ───────────────────────────────────────────────

accounts.put('/:id', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const body = await c.req.json<Record<string, unknown>>();
  const existing = section[id];
  const updated = {
    platform: existing.platform, // platform cannot change
    label: body.label ?? existing.label,
    environment: body.environment ?? existing.environment,
    enabled: body.enabled ?? existing.enabled,
    credentials: body.credentials ?? existing.credentials,
  };
  (data.accounts as Record<string, unknown>)[id] = updated;
  writeToml(data);
  return c.json({ status: 'saved' });
});

// ── DELETE /:id ─────────────────────────────────────────────────────────────

accounts.delete('/:id', (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = data.accounts as Record<string, unknown> | undefined;
  if (!section?.[id]) return c.json({ error: 'Account not found' }, 404);
  delete section[id];
  if (!Object.keys(section).length) delete data.accounts;
  writeToml(data);
  return c.json({ status: 'deleted' });
});

// ── POST /:id/test ──────────────────────────────────────────────────────────

accounts.post('/:id/test', (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  if (!account.enabled) return c.json({ ok: false, detail: 'Account not enabled' });

  const creds = account.credentials;

  if (account.platform === 'etoro') {
    if (!creds.apiKey || !creds.userKey) return c.json({ ok: false, detail: 'Missing API Key or User Key' });
    return c.json({ ok: true, detail: 'Credentials configured (live test not yet implemented)' });
  }
  if (account.platform === 'mt5') {
    if (!creds.login || !creds.password || !creds.server) return c.json({ ok: false, detail: 'Missing login, password, or server' });
    return c.json({ ok: true, detail: 'Credentials configured (live test not yet implemented)' });
  }
  return c.json({ ok: false, detail: 'Unknown platform' });
});

export default accounts;
