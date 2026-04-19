/** Cockpit backend configuration — reads arpabox.toml */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseToml } from 'smol-toml';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export interface Settings {
  workspaceRoot: string;
  corsOrigins: string[];
  host: string;
  port: number;
  arpaboxConfig: Record<string, unknown>;
}

function findWorkspaceRoot(): string {
  let current = resolve(__dirname);
  for (let i = 0; i < 10; i++) {
    if (existsSync(resolve(current, 'arpabox.toml'))) return current;
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error('Could not find arpabox.toml in parent directories');
}

let _settings: Settings | null = null;

export function getSettings(): Settings {
  if (_settings) return _settings;
  const root = findWorkspaceRoot();
  const tomlPath = resolve(root, 'arpabox.toml');
  const tomlData = existsSync(tomlPath)
    ? parseToml(readFileSync(tomlPath, 'utf-8'))
    : {};
  _settings = {
    workspaceRoot: root,
    corsOrigins: ['http://localhost:4200'],
    host: '0.0.0.0',
    port: 8000,
    arpaboxConfig: tomlData as Record<string, unknown>,
  };
  return _settings;
}

/** Clear cached settings (for tests or hot reload). */
export function resetSettings(): void { _settings = null; }
