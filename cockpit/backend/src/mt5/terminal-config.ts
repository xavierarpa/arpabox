// MT5 Terminal Config — Generate .ini and .set files from templates

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Mt5Account } from './types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = join(__dirname, '..', '..', '..', '..', 'scripts', 'platforms', 'metatrader5', 'bridge', 'templates');

function replacePlaceholders(template: string, vars: Record<string, string>): string {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    result = result.replaceAll(`{{${key}}}`, value);
  }
  return result;
}

export async function generateIniFile(
  account: Mt5Account,
  outputDir: string,
): Promise<string> {
  const template = await readFile(join(TEMPLATES_DIR, 'bridge.ini.template'), 'utf-8');
  const content = replacePlaceholders(template, {
    LOGIN: String(account.login),
    PASSWORD: account.password,
    SERVER: account.server,
    SYMBOL: account.symbol || 'XAUUSD',
    PERIOD: account.period || 'H1',
  });

  const outPath = join(outputDir, 'config', 'bridge.ini');
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, content, 'utf-8');
  return outPath;
}

export async function generateSetFile(
  port: number,
  authToken: string,
  timerMs: number,
  outputDir: string,
): Promise<string> {
  const template = await readFile(join(TEMPLATES_DIR, 'bridge.set.template'), 'utf-8');
  const content = replacePlaceholders(template, {
    PORT: String(port),
    AUTH_TOKEN: authToken,
    TIMER_MS: String(timerMs),
  });

  const outPath = join(outputDir, 'MQL5', 'Presets', 'bridge.set');
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, content, 'utf-8');
  return outPath;
}
