/** Configuration API — read/write arpabox.toml, env-check. */

import { Hono } from 'hono';
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { getSettings } from '../config.js';

const config = new Hono();

// ── GET / — full config as JSON ─────────────────────────────────────────────

config.get('/', (c) => {
  const { workspaceRoot } = getSettings();
  const tomlPath = resolve(workspaceRoot, 'arpabox.toml');
  if (!existsSync(tomlPath)) return c.json({ error: 'arpabox.toml not found' }, 404);
  const data = parseToml(readFileSync(tomlPath, 'utf-8')) as Record<string, unknown>;
  return c.json(data);
});

// ── GET /raw — raw TOML text ────────────────────────────────────────────────

config.get('/raw', (c) => {
  const { workspaceRoot } = getSettings();
  const tomlPath = resolve(workspaceRoot, 'arpabox.toml');
  if (!existsSync(tomlPath)) return c.json({ error: 'arpabox.toml not found' }, 404);
  return c.json({ content: readFileSync(tomlPath, 'utf-8') });
});

// ── PUT /raw — save raw TOML ────────────────────────────────────────────────

config.put('/raw', async (c) => {
  const body = await c.req.json<{ content?: string }>();
  const content = body.content?.trim();
  if (!content) return c.json({ error: 'Empty content' }, 400);

  // Validate TOML syntax
  try { parseToml(content); }
  catch (e) { return c.json({ error: `Invalid TOML: ${e}` }, 422); }

  const { workspaceRoot } = getSettings();
  const tomlPath = resolve(workspaceRoot, 'arpabox.toml');

  // Backup before overwrite
  if (existsSync(tomlPath)) {
    const backupDir = resolve(workspaceRoot, '.config-backups');
    mkdirSync(backupDir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15);
    copyFileSync(tomlPath, resolve(backupDir, `arpabox_${ts}.toml`));
  }

  writeFileSync(tomlPath, content, 'utf-8');
  return c.json({ status: 'saved' });
});

// ── GET /env-check ──────────────────────────────────────────────────────────

interface EnvItem { name: string; status: string; detail: string }

function checkPackage(name: string): EnvItem {
  try {
    require.resolve(name);
    return { name, status: 'ok', detail: 'installed' };
  } catch {
    return { name, status: 'error', detail: 'not installed' };
  }
}

config.get('/env-check', (c) => {
  const { arpaboxConfig } = getSettings();

  // Node.js version
  const [major, minor, patch] = process.versions.node.split('.').map(Number);
  const nodeOk = major >= 20;
  const nodeItem: EnvItem = {
    name: 'Node.js',
    status: nodeOk ? 'ok' : 'warn',
    detail: process.versions.node,
  };

  // Packages
  const requiredPkgs = ['hono', 'smol-toml', 'typescript'];
  const packages = requiredPkgs.map(checkPackage);

  // Credentials
  const credVars: Array<[string, string]> = [
    ['ARPABOX_ETORO_API_KEY', 'eToro API Key'],
    ['ARPABOX_ETORO_USER_KEY', 'eToro User Key'],
  ];
  const credentials: EnvItem[] = credVars.map(([envVar, label]) => ({
    name: label,
    status: process.env[envVar] ? 'ok' : 'warn',
    detail: process.env[envVar] ? 'configured' : 'not set',
  }));

  // MT5
  const mt5Path = (arpaboxConfig as Record<string, Record<string, string>>).mt5?.terminal_path ?? '';
  credentials.push({
    name: 'MT5 Terminal',
    status: mt5Path ? 'ok' : 'warn',
    detail: mt5Path || 'not configured',
  });

  return c.json({
    node: nodeItem,
    packages,
    connections: [],
    credentials,
  });
});

export default config;
