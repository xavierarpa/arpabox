import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parse as parseToml } from 'smol-toml';

export const SHARED_CONFIG_FILE = 'arpabox.toml';
export const LOCAL_CONFIG_FILE = 'arpabox.local.toml';
export const CREDENTIALS_CONFIG_FILE = 'arpabox.credentials.toml';
export const CONFIG_BACKUP_DIR = '.config-backups';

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

export function hasWorkspaceConfig(root: string): boolean {
  return existsSync(resolve(root, SHARED_CONFIG_FILE)) || existsSync(resolve(root, LOCAL_CONFIG_FILE));
}

export function findWorkspaceRoot(startDir: string): string {
  let current = startDir;
  for (let i = 0; i < 10; i++) {
    if (hasWorkspaceConfig(current)) return current;
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error('Could not find workspace config in parent directories');
}

export function sharedConfigPath(root: string): string {
  return resolve(root, SHARED_CONFIG_FILE);
}

export function localConfigPath(root: string): string {
  return resolve(root, LOCAL_CONFIG_FILE);
}

export function credentialsConfigPath(root: string): string {
  return resolve(root, CREDENTIALS_CONFIG_FILE);
}

export function configBackupDir(root: string): string {
  return resolve(root, CONFIG_BACKUP_DIR);
}

export function loadMergedWorkspaceConfig(root: string): Record<string, unknown> {
  const shared = readTomlFile(sharedConfigPath(root));
  const local = readTomlFile(localConfigPath(root));
  return mergeConfig(shared, local);
}

export function readEditableConfigText(root: string): { path: string; content: string } {
  const localPath = localConfigPath(root);
  if (existsSync(localPath)) {
    return { path: localPath, content: readFileSync(localPath, 'utf-8') };
  }

  const sharedPath = sharedConfigPath(root);
  if (existsSync(sharedPath)) {
    return { path: sharedPath, content: readFileSync(sharedPath, 'utf-8') };
  }

  throw new Error('No workspace config file found');
}