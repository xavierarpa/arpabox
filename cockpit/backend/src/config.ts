/** Cockpit backend configuration — reads the merged workspace config. */

import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findWorkspaceRoot as findWorkspaceRootFromDir, loadMergedWorkspaceConfig } from './config-files.js';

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
  return findWorkspaceRootFromDir(resolve(__dirname));
}

let _settings: Settings | null = null;

export function getSettings(): Settings {
  if (_settings) return _settings;
  const root = findWorkspaceRoot();
  _settings = {
    workspaceRoot: root,
    corsOrigins: ['http://localhost:4200'],
    host: '0.0.0.0',
    port: 8000,
    arpaboxConfig: loadMergedWorkspaceConfig(root),
  };
  return _settings;
}

/** Clear cached settings (for tests or hot reload). */
export function resetSettings(): void { _settings = null; }
