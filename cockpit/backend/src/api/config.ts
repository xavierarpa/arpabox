/** Configuration API — read merged config, write local overrides, env-check. */

import { Hono } from 'hono';
import { writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { parse as parseToml } from 'smol-toml';
import { getSettings, resetSettings } from '../config.js';
import { configBackupDir, loadMergedWorkspaceConfig, localConfigPath, readEditableConfigText } from '../config-files.js';

const config = new Hono();

// ── GET / — full config as JSON ─────────────────────────────────────────────

config.get('/', (c) => {
  const { workspaceRoot } = getSettings();
  return c.json(loadMergedWorkspaceConfig(workspaceRoot));
});

// ── GET /raw — raw TOML text ────────────────────────────────────────────────

config.get('/raw', (c) => {
  const { workspaceRoot } = getSettings();
  try {
    const editable = readEditableConfigText(workspaceRoot);
    return c.json({
      content: editable.content,
      path: editable.path.endsWith('arpabox.local.toml') ? 'arpabox.local.toml' : 'arpabox.toml',
    });
  } catch {
    return c.json({ error: 'No workspace config file found' }, 404);
  }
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
  const tomlPath = localConfigPath(workspaceRoot);

  // Backup before overwrite
  if (existsSync(tomlPath)) {
    const backupDir = configBackupDir(workspaceRoot);
    mkdirSync(backupDir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15);
    copyFileSync(tomlPath, `${backupDir}/arpabox_${ts}.toml`);
  }

  writeFileSync(tomlPath, `${content}\n`, 'utf-8');
  resetSettings();
  return c.json({ status: 'saved', path: 'arpabox.local.toml' });
});

// ── GET /env-check ──────────────────────────────────────────────────────────

interface EnvItem { name: string; status: string; detail: string }

config.get('/env-check', (c) => {
  const { workspaceRoot, arpaboxConfig } = getSettings();

  // Node.js version
  const [major] = process.versions.node.split('.').map(Number);
  const nodeOk = major >= 20;
  const nodeItem: EnvItem = {
    name: 'Node.js',
    status: nodeOk ? 'ok' : 'warn',
    detail: process.versions.node,
  };

  // Accounts (from [accounts] in arpabox.toml)
  const cfg = arpaboxConfig as Record<string, unknown>;
  const accountsSection = (cfg.accounts ?? {}) as Record<string, Record<string, unknown>>;
  const accountEntries = Object.entries(accountsSection);

  const accounts: EnvItem[] = [];
  for (const [id, raw] of accountEntries) {
    const platform = (raw.platform as string) ?? 'unknown';
    const label = (raw.label as string) || id;
    const enabled = (raw.enabled as boolean) ?? false;
    const creds = (raw.credentials as Record<string, string>) ?? {};
    const hasCreds = Object.values(creds).some(v => !!v);

    accounts.push({
      name: `${label} (${platform})`,
      status: enabled && hasCreds ? 'ok' : enabled ? 'warn' : 'error',
      detail: !enabled ? 'disabled' : hasCreds ? 'configured' : 'missing credentials',
    });
  }

  if (accountEntries.length === 0) {
    accounts.push({
      name: 'Accounts',
      status: 'warn',
      detail: 'no accounts configured',
    });
  }

  // MT5
  const mt5Path = (cfg.mt5 as Record<string, string> | undefined)?.terminal_path ?? '';
  accounts.push({
    name: 'MT5 Terminal',
    status: mt5Path ? 'ok' : 'warn',
    detail: mt5Path || 'not configured',
  });

  return c.json({
    node: nodeItem,
    accounts,
  });
});

export default config;
