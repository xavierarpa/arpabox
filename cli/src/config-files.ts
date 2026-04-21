import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parse as parseToml } from 'smol-toml';

const SHARED_CONFIG_FILE = 'arpabox.toml';
const LOCAL_CONFIG_FILE = 'arpabox.local.toml';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function mergeConfig(
  base: Record<string, unknown>,
  override: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = merged[key];
    merged[key] = isPlainObject(current) && isPlainObject(value)
      ? mergeConfig(current, value)
      : value;
  }
  return merged;
}

function readTomlFile(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {};
  return parseToml(readFileSync(path, 'utf-8')) as Record<string, unknown>;
}

function hasWorkspaceConfig(root: string): boolean {
  return existsSync(resolve(root, SHARED_CONFIG_FILE)) || existsSync(resolve(root, LOCAL_CONFIG_FILE));
}

export function findWorkspaceRoot(startDir: string): string {
  let current = startDir;
  for (let i = 0; i < 15; i++) {
    if (hasWorkspaceConfig(current)) return current;
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return startDir;
}

export function loadWorkspaceConfig(root: string): Record<string, unknown> {
  const shared = readTomlFile(resolve(root, SHARED_CONFIG_FILE));
  const local = readTomlFile(resolve(root, LOCAL_CONFIG_FILE));
  return mergeConfig(shared, local);
}